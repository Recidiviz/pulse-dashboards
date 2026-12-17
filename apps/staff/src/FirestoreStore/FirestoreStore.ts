// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2024 Recidiviz, Inc.
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.
// =============================================================================

import { startOfToday } from "date-fns";
import {
  and,
  arrayUnion,
  collection,
  collectionGroup,
  connectFirestoreEmulator,
  deleteField,
  doc,
  DocumentData,
  documentId,
  DocumentReference,
  FieldPath,
  Firestore,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  or,
  PartialWithFieldValue,
  Query,
  query,
  QueryDocumentSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  waitForPendingWrites,
  where,
  writeBatch,
} from "firebase/firestore";
import { chunk, mapValues, pickBy } from "lodash";
import { makeAutoObservable } from "mobx";
import { ZodError } from "zod";

import { isOfflineMode } from "~client-env-utils";
import {
  ClientRecord,
  clientRecordSchema,
  LocationRecord,
  locationRecordSchema,
  OpportunityType,
  PAROLE_BOARD_REPORT_SNAPSHOT_MANIFEST_ID,
  ParoleBoardClientProfileRecord,
  paroleBoardClientProfileRecordSchema,
  ParoleBoardReport,
  paroleBoardReportSchema,
  ParoleBoardReportSectionKey,
  ParoleBoardReportsForResident,
  paroleBoardReportsForResidentSchema,
  WorkflowsResidentRecord,
  workflowsResidentRecordSchema,
} from "~datatypes";
import {
  FIRESTORE_GENERAL_COLLECTION_MAP,
  FirestoreCollectionKey,
} from "~firestore-config";

import { fetchFirebaseToken } from "../api/fetchFirebaseToken";
import type { ParoleBoardReportSnapshots } from "../ParoleStore/report/reportSnapshots";
import type RootStore from "../RootStore";
import { UserAppMetadata } from "../RootStore/types";
import {
  Opportunity,
  OpportunityTab,
  OpportunityTabGroup,
  UsTnExpirationOpportunity,
} from "../WorkflowsStore";
import {
  UsIaEarlyDischargeChargeEntry,
  UsIaEarlyDischargeOfficerDetails,
  UsIaEarlyDischargeOpportunityUpdate,
} from "../WorkflowsStore/Opportunity/UsIa/UsIaEarlyDischargeOpportunity/types";
import {
  CollectionDocumentSubscription,
  DocumentsByIdSubscription,
} from "../WorkflowsStore/subscriptions";
import { getMonthYearFromDate } from "../WorkflowsStore/utils";
import { collectionNameForCurrentEnv } from "./collectionNames";
import {
  AdjudicationStatusValue,
  AtLeastOneTrue,
  AutoSnoozeUpdate,
  ClientAddressUpdate,
  ClientOpportunityUpdateRecord,
  clientOpportunityUpdatesSchema,
  ContactMethodType,
  CustomTaskCreateInput,
  customTaskCreatePayloadSchema,
  CustomTaskUpdateInput,
  ExternalSystemRequestStatus,
  FormUpdate,
  ManualSnoozeUpdate,
  MilestonesMessage,
  OfficerRequest,
  OpportunityUpdateWithForm,
  ParoleBoardReportFieldName,
  ParoleBoardReportFieldValue,
  ParoleBoardReportRef,
  ParoleBoardReportRow,
  ParoleBoardReportRowEntry,
  ParoleBoardReportRowFieldName,
  ParoleBoardReportRowFieldValue,
  ParoleBoardReportRowValues,
  PersonUpdateType,
  SupervisionTaskUpdate,
  UserUpdateRecord,
  UsTnExpirationOpportunityUpdate,
} from "./types";

// Firestore's "in" operator supports at most 10 comparison values per query
const FIRESTORE_IN_QUERY_BATCH_SIZE = 10;

/** Server-side inequality range for a `getResidentsForState` query: matches
 * documents whose `field` falls between `startDateInclusive` and
 * `endDateInclusive`, compared as plain strings. */
export type FirestoreDateRangeFilter = {
  field: string;
  startDateInclusive: string;
  endDateInclusive: string;
};

/**
 * The field paths a profile failed to parse at. A ZodError's own message can
 * include the values it received, which may be PII, so profile parse errors
 * report only these paths. No document id either, since profile document ids
 * carry the resident's DOC id.
 *
 * @param error - The error from parsing a profile document.
 */
function profileParseErrorPaths(error: ZodError): string {
  return error.issues.map((issue) => issue.path.join(".")).join(", ");
}

/**
 * Returns the staff details to merge into a charge's earlier ones. A missing
 * field is deleted rather than left out, so it can't keep a stale value.
 * Firestore drops a map of only deletes, so no details at all is an empty map.
 */
function staffDetailsUpdate({
  externalId,
  name,
  title,
}: UsIaEarlyDischargeOfficerDetails) {
  if ([externalId, name, title].every((value) => value === undefined)) {
    return {};
  }
  return {
    externalId: externalId ?? deleteField(),
    name: name ?? deleteField(),
    title: title ?? deleteField(),
  };
}

/**
 * Parses each resident document, skipping and logging a malformed one so it
 * can't take down the whole result set.
 */
function parseResidentRecords(
  docs: Array<QueryDocumentSnapshot>,
): WorkflowsResidentRecord[] {
  return docs.flatMap((result) => {
    const parsed = workflowsResidentRecordSchema.safeParse({
      ...result.data(),
      recordId: result.id,
    });
    if (!parsed.success) {
      console.error(
        `Failed to parse resident record [${result.id}]: ${parsed.error}`,
      );
      return [];
    }
    return [parsed.data];
  });
}

/**
 * Parses each profile document, skipping and logging a malformed one so it
 * can't take down a whole docket.
 */
function parseParoleBoardClientProfiles(
  docs: Array<QueryDocumentSnapshot>,
): ParoleBoardClientProfileRecord[] {
  return docs.flatMap((result) => {
    const parsed = paroleBoardClientProfileRecordSchema.safeParse(
      result.data(),
    );
    if (!parsed.success) {
      console.error(
        `Failed to parse a Parole Board client profile at fields [${profileParseErrorPaths(parsed.error)}]`,
      );
      return [];
    }
    return [parsed.data];
  });
}

export default class FirestoreStore {
  rootStore;

  private db: Firestore;

  constructor({ rootStore }: { rootStore: typeof RootStore }) {
    makeAutoObservable(this, {
      useOfflineFirestore: false,
      rootStore: false,
      currentUserUid: false,
    });

    this.rootStore = rootStore;

    this.db = getFirestore(this.rootStore.firebaseAuthClient.app);

    if (this.useOfflineFirestore) {
      connectFirestoreEmulator(this.db, "localhost", 8080);
    }
  }

  get useOfflineFirestore() {
    // demo- is a Firebase-reserved prefix that will only work with local emulators
    return this.rootStore.firebaseAuthClient.projectId.startsWith("demo-");
  }

  /**
   * The signed-in Firebase user's uid (for staff, their email address), or
   * undefined before sign-in.
   */
  get currentUserUid(): string | undefined {
    return this.rootStore.firebaseAuthClient.auth.currentUser?.uid;
  }

  /* Authenticate with Firebase for users with based on metadata */
  async authenticate(
    auth0Token: string,
    appMetadata: UserAppMetadata,
    impersonatedEmail?: string,
  ): Promise<void> {
    const shouldGenerateToken =
      appMetadata.stateCode === "recidiviz" ||
      isOfflineMode() ||
      appMetadata.routes?.workflowsSupervision ||
      appMetadata.routes?.workflowsFacilities ||
      appMetadata.routes?.tasks ||
      appMetadata.routes?.parole;

    if (shouldGenerateToken) {
      const impersonationParams = impersonatedEmail
        ? {
            impersonatedEmail,
            impersonatedStateCode: appMetadata.stateCode,
          }
        : undefined;

      let firebaseToken;
      try {
        firebaseToken = await fetchFirebaseToken(
          auth0Token,
          impersonationParams,
        );
      } catch (e) {
        throw new Error(
          `Error in fetchFirebaseToken for ${appMetadata.userHash}: ${e}`,
        );
      }

      await this.rootStore.firebaseAuthClient.authenticate(
        firebaseToken,
        this.useOfflineFirestore ? "http://localhost:9099" : undefined,
      );
    }
  }

  collectionName(collectionKey: FirestoreCollectionKey) {
    const userStore = this.rootStore.userStore;
    return collectionNameForCurrentEnv(
      collectionKey,
      userStore.getShouldMaskPII?.() ?? false,
      userStore.userAppMetadata,
    );
  }

  collection(collectionKey: FirestoreCollectionKey) {
    return collection(this.db, this.collectionName(collectionKey));
  }

  doc(collectionKey: FirestoreCollectionKey, ...paths: string[]) {
    return doc(this.db, this.collectionName(collectionKey), ...paths);
  }

  async getClient(
    clientId: string,
    stateCode: string,
  ): Promise<ClientRecord | undefined> {
    // TODO(#1763) index clients by pseudo ID and go back to a simple getDoc lookup
    const results = await getDocs(
      query(
        this.collection({ key: "clients" }),
        where("pseudonymizedId", "==", clientId),
        where("stateCode", "==", stateCode),
        limit(1),
      ),
    );

    const result = results.docs[0];
    if (result?.exists())
      return clientRecordSchema.parse({
        ...result.data(),
        recordId: result.id,
      });
  }

  async getClientsForOfficerId(
    stateCode: string,
    officerExternalId: string,
  ): Promise<ClientRecord[]> {
    const results = await getDocs(
      query(
        this.collection({ key: "clients" }),
        where("stateCode", "==", stateCode),
        where("officerId", "==", officerExternalId),
      ),
    );

    return results.docs.map((result) =>
      clientRecordSchema.parse({
        ...result.data(),
        recordId: result.id,
      }),
    );
  }

  async getOpportunityUpdatesForReviewerId(
    stateCode: string,
    reviewerId: string,
  ): Promise<ClientOpportunityUpdateRecord[]> {
    const results = await getDocs(
      query(
        collectionGroup(
          this.db,
          FIRESTORE_GENERAL_COLLECTION_MAP.clientOpportunityUpdates,
        ),
        where("stateCode", "==", stateCode),
        where("currentReviewerId", "==", reviewerId),
      ),
    );

    return results.docs.map((result) =>
      clientOpportunityUpdatesSchema.parse({
        ...result.data(),
        clientRecordId: result.ref.parent.parent?.id,
      }),
    );
  }

  /**
   * Returns a query for the update documents of the people in a state who have
   * a submitted update for the given opportunity type, whatever their
   * eligibility. Each document's grandparent is the person's clientUpdatesV2
   * document, whose id is the person's record id. Updates last written before
   * update documents recorded opportunityType are not found.
   */
  submittedOpportunityUpdatesQuery(
    stateCode: string,
    opportunityType: OpportunityType,
  ): Query {
    return query(
      collectionGroup(
        this.db,
        FIRESTORE_GENERAL_COLLECTION_MAP.clientOpportunityUpdates,
      ),
      where("stateCode", "==", stateCode),
      where("opportunityType", "==", opportunityType),
      // Matches every document that has a submitted date.
      where("submitted.date", ">", Timestamp.fromMillis(0)),
    );
  }

  async getOpportunityUpdatesByAllUniqueReviewerIds(
    stateCode: string,
    reviewerId: string,
  ): Promise<ClientOpportunityUpdateRecord[]> {
    const results = await getDocs(
      query(
        collectionGroup(
          this.db,
          FIRESTORE_GENERAL_COLLECTION_MAP.clientOpportunityUpdates,
        ),
        where("stateCode", "==", stateCode),
        where("allUniqueReviewerIds", "array-contains", reviewerId),
      ),
    );

    return results.docs.map((result) =>
      clientOpportunityUpdatesSchema.parse({
        ...result.data(),
        clientRecordId: result.ref.parent.parent?.id,
      }),
    );
  }

  async getClientsForRecordIds(
    recordIds: string[],
    stateCode: string,
  ): Promise<ClientRecord[]> {
    if (recordIds.length === 0) return [];
    const batches = await Promise.all(
      chunk(recordIds, FIRESTORE_IN_QUERY_BATCH_SIZE).map((batch) =>
        getDocs(
          query(
            this.collection({ key: "clients" }),
            where("stateCode", "==", stateCode),
            where(documentId(), "in", batch),
          ),
        ),
      ),
    );
    return batches.flatMap((results) =>
      results.docs.map((result) =>
        clientRecordSchema.parse({
          ...result.data(),
          recordId: result.id,
        }),
      ),
    );
  }

  async getResident(
    residentId: string,
    stateCode: string,
  ): Promise<WorkflowsResidentRecord | undefined> {
    // TODO(#1763) index clients by pseudo ID and go back to a simple getDoc lookup
    const results = await getDocs(
      query(
        this.collection({ key: "residents" }),
        where("pseudonymizedId", "==", residentId),
        where("stateCode", "==", stateCode),
        limit(1),
      ),
    );

    const result = results.docs[0];
    if (result?.exists())
      return workflowsResidentRecordSchema.parse({
        ...result.data(),
        recordId: result.id,
      });
  }

  async getResidentByPersonExternalId(
    stateCode: string,
    personExternalId: string,
  ): Promise<WorkflowsResidentRecord | undefined> {
    const results = await getDocs(
      query(
        this.collection({ key: "residents" }),
        where("personExternalId", "==", personExternalId),
        where("stateCode", "==", stateCode),
        limit(1),
      ),
    );

    // Unlike getClient/getResident above, most people queried this way have no
    // matching Resident doc at all (most clients are not currently incarcerated),
    // so the no-match case must resolve to undefined rather than throw.
    const result = results.docs[0];
    if (result?.exists()) {
      return workflowsResidentRecordSchema.parse({
        ...result.data(),
        recordId: result.id,
      });
    }
  }

  /** Returns every resident for a state, so a single malformed doc shouldn't
   * take down the whole result set -- skip and log it instead of letting
   * parse() throw. When `dateRange` is given, the query itself is scoped to
   * residents whose `dateRange.field` falls within `startDateInclusive`/
   * `endDateInclusive` (both compared as plain strings, per that field's own
   * schema); omit it to return every resident in the state, unfiltered.
   **/
  async getResidentsForState(
    stateCode: string,
    dateRange?: FirestoreDateRangeFilter,
  ): Promise<WorkflowsResidentRecord[]> {
    const constraints = [where("stateCode", "==", stateCode)];
    if (dateRange) {
      constraints.push(
        where(dateRange.field, ">=", dateRange.startDateInclusive),
        where(dateRange.field, "<=", dateRange.endDateInclusive),
      );
    }

    const results = await getDocs(
      query(this.collection({ key: "residents" }), and(...constraints)),
    );

    return parseResidentRecords(results.docs);
  }

  /**
   * Returns every resident in these facilities. A malformed doc is skipped
   * and logged, as in getResidentsForState.
   *
   * @param facilityIds - Facility ids, matched against each resident's
   *   facilityId.
   * @param stateCode - The residents' state code.
   */
  async getResidentsForFacilities(
    facilityIds: string[],
    stateCode: string,
  ): Promise<WorkflowsResidentRecord[]> {
    if (facilityIds.length === 0) return [];
    const batches = await Promise.all(
      chunk(facilityIds, FIRESTORE_IN_QUERY_BATCH_SIZE).map((batch) =>
        getDocs(
          query(
            this.collection({ key: "residents" }),
            where("stateCode", "==", stateCode),
            where("facilityId", "in", batch),
          ),
        ),
      ),
    );
    return batches.flatMap((results) => parseResidentRecords(results.docs));
  }

  /**
   * Returns the incarceration facilities in a state, from the locations
   * collection. A malformed doc is skipped and logged, as in
   * getResidentsForState, so it can't empty the whole facility list.
   *
   * @param stateCode - The state whose facilities to return.
   */
  async getIncarcerationFacilities(
    stateCode: string,
  ): Promise<LocationRecord[]> {
    const results = await getDocs(
      query(
        this.collection({ key: "locations" }),
        where("stateCode", "==", stateCode),
        where("idType", "==", "facilityId"),
      ),
    );
    return results.docs.flatMap((result) => {
      const parsed = locationRecordSchema.safeParse(result.data());
      if (!parsed.success) {
        console.error(
          `Failed to parse location record [${result.id}]: ${parsed.error}`,
        );
        return [];
      }
      return [parsed.data];
    });
  }

  /**
   * Returns the resident's Parole Board client profile, or undefined when
   * they have none. Firestore rules deny the read to users without Parole
   * Board access, so this throws for them rather than returning undefined.
   *
   * @param pseudonymizedId - The resident's pseudonymizedId.
   * @param stateCode - The resident's state code.
   */
  async getParoleBoardClientProfile(
    pseudonymizedId: string,
    stateCode: string,
  ): Promise<ParoleBoardClientProfileRecord | undefined> {
    const results = await getDocs(
      query(
        this.collection({ key: "paroleBoardClientProfiles" }),
        where("pseudonymizedId", "==", pseudonymizedId),
        where("stateCode", "==", stateCode),
        limit(1),
      ),
    );

    const [result] = results.docs;
    if (!result) return undefined;

    // Unlike the docket, which skips a malformed profile, this fails the case
    // page: a profile missing the fields that failed could mislead the Board.
    const parsed = paroleBoardClientProfileRecordSchema.safeParse(
      result.data(),
    );
    if (!parsed.success) {
      throw new Error(
        `Failed to parse the Parole Board client profile at fields [${profileParseErrorPaths(parsed.error)}]`,
      );
    }
    return parsed.data;
  }

  /**
   * Returns every Parole Board client profile in a state. Throws for users
   * without Parole Board access, as getParoleBoardClientProfile does.
   *
   * @param stateCode - The state whose profiles to return.
   */
  async getParoleBoardClientProfilesForState(
    stateCode: string,
  ): Promise<ParoleBoardClientProfileRecord[]> {
    const results = await getDocs(
      query(
        this.collection({ key: "paroleBoardClientProfiles" }),
        where("stateCode", "==", stateCode),
      ),
    );
    return parseParoleBoardClientProfiles(results.docs);
  }

  /**
   * Returns the Parole Board client profiles stored under these document ids,
   * which match the residents collection's. An id with no profile is
   * skipped. Throws for users without Parole Board access, as
   * getParoleBoardClientProfile does.
   *
   * @param recordIds - Resident record ids (WorkflowsResidentRecord.recordId).
   * @param stateCode - The residents' state code.
   */
  async getParoleBoardClientProfilesByRecordIds(
    recordIds: string[],
    stateCode: string,
  ): Promise<ParoleBoardClientProfileRecord[]> {
    if (recordIds.length === 0) return [];
    const batches = await Promise.all(
      chunk(recordIds, FIRESTORE_IN_QUERY_BATCH_SIZE).map((batch) =>
        getDocs(
          query(
            this.collection({ key: "paroleBoardClientProfiles" }),
            where("stateCode", "==", stateCode),
            where(documentId(), "in", batch),
          ),
        ),
      ),
    );
    return batches.flatMap((results) =>
      parseParoleBoardClientProfiles(results.docs),
    );
  }

  /** The resident's parent PHI report document, paroleBoardReports/{recordId}. */
  private paroleBoardReportsDoc(recordId: string) {
    return this.doc({ key: "paroleBoardReports" }, recordId);
  }

  /**
   * One of a submitted report's snapshot documents: its manifest, or a
   * section's snapshot keyed by the section's key.
   */
  private paroleBoardReportSnapshotDoc(
    { recordId, reportId }: ParoleBoardReportRef,
    snapshotId: string,
  ) {
    return this.doc(
      { key: "paroleBoardReports" },
      recordId,
      FIRESTORE_GENERAL_COLLECTION_MAP.paroleBoardResidentReports,
      reportId,
      FIRESTORE_GENERAL_COLLECTION_MAP.paroleBoardReportSnapshots,
      snapshotId,
    );
  }

  private paroleBoardReportDoc({ recordId, reportId }: ParoleBoardReportRef) {
    return this.doc(
      { key: "paroleBoardReports" },
      recordId,
      FIRESTORE_GENERAL_COLLECTION_MAP.paroleBoardResidentReports,
      reportId,
    );
  }

  /**
   * Subscribes to the resident's parent PHI report document, whose
   * activeReportId points at their report in progress. Only PHIs and Recidiviz
   * users can read it.
   *
   * @param recordId - The resident's record id (WorkflowsResidentRecord.recordId).
   */
  buildParoleBoardReportsForResidentSubscription(recordId: string) {
    return new CollectionDocumentSubscription<ParoleBoardReportsForResident>(
      this,
      { key: "paroleBoardReports" },
      recordId,
      (record) => {
        const parsed = paroleBoardReportsForResidentSchema.safeParse(record);
        if (!parsed.success) {
          throw new Error(
            `Failed to parse the PHI reports document at fields [${profileParseErrorPaths(parsed.error)}]`,
          );
        }
        return parsed.data;
      },
    );
  }

  /**
   * Returns these residents' parent PHI report documents, keyed by record id,
   * for the PHI docket's Status column. A resident with no parent document
   * has no entry, and neither does one whose document doesn't parse. Only
   * PHIs and Recidiviz users can read them, and the rules check each id's
   * state, so every id must be in the user's state.
   *
   * @param recordIds - Resident record ids (WorkflowsResidentRecord.recordId).
   */
  async getParoleBoardReportsForResidents(
    recordIds: string[],
  ): Promise<Map<string, ParoleBoardReportsForResident>> {
    const batches = await Promise.all(
      chunk(recordIds, FIRESTORE_IN_QUERY_BATCH_SIZE).map((batch) =>
        getDocs(
          query(
            this.collection({ key: "paroleBoardReports" }),
            where(documentId(), "in", batch),
          ),
        ),
      ),
    );
    return new Map(
      batches.flatMap((results) =>
        results.docs.flatMap((result) => {
          const parsed = paroleBoardReportsForResidentSchema.safeParse(
            result.data(),
          );
          if (!parsed.success) {
            console.error(
              `Failed to parse a PHI reports document at fields [${profileParseErrorPaths(parsed.error)}]`,
            );
            return [];
          }
          return [[result.id, parsed.data] as const];
        }),
      ),
    );
  }

  /** Subscribes to one PHI report. */
  buildParoleBoardReportSubscription(report: ParoleBoardReportRef) {
    return new CollectionDocumentSubscription<ParoleBoardReport>(
      this,
      { key: "paroleBoardReports" },
      `${report.recordId}/${FIRESTORE_GENERAL_COLLECTION_MAP.paroleBoardResidentReports}/${report.reportId}`,
      (record) => {
        const parsed = paroleBoardReportSchema.safeParse(record);
        if (!parsed.success) {
          throw new Error(
            `Failed to parse the PHI report at fields [${profileParseErrorPaths(parsed.error)}]`,
          );
        }
        return parsed.data;
      },
    );
  }

  /**
   * Subscribes to a submitted PHI report's snapshot documents, its manifest
   * and one snapshot per section, each keyed by its document id. Parse them
   * with sectionsFromSnapshots.
   */
  buildParoleBoardReportSnapshotsSubscription(report: ParoleBoardReportRef) {
    return new DocumentsByIdSubscription(
      collection(
        this.paroleBoardReportDoc(report),
        FIRESTORE_GENERAL_COLLECTION_MAP.paroleBoardReportSnapshots,
      ),
    );
  }

  /**
   * Whether to skip a PHI report write. As in updateClientUpdatesV2Document,
   * impersonators and Recidiviz users don't write in production. The log
   * leaves out the document path, which carries the resident's DOC id.
   */
  private skipParoleBoardReportWrite(): boolean {
    if (import.meta.env.VITE_DEPLOY_ENV !== "production") return false;
    if (
      !this.rootStore.isImpersonating &&
      !this.rootStore.userStore.isRecidivizUser
    ) {
      return false;
    }
    // eslint-disable-next-line no-console
    console.log(
      "Impersonator or Recidiviz user in production; skipping a PHI report write",
    );
    return true;
  }

  /**
   * Returns the signed-in user's Firebase uid, which every report write stamps
   * as updatedBy. Firestore rules require it to match the writer's uid, which
   * the staff token endpoint sets to the user's email.
   */
  private get paroleBoardReportEditor(): string {
    const uid = this.currentUserUid;
    if (!uid) {
      throw new Error("Trying to edit a PHI report while signed out");
    }
    return uid;
  }

  /**
   * Returns the id of the resident's report in progress, creating one for the
   * hearing if they have none. The PHI's first edit calls this. It runs as a
   * transaction on the resident's parent document, so two tabs that make a
   * first edit at once share one report rather than starting two.
   *
   * @param recordId - The resident's record id. It keys the documents and is
   *   never written as a field, since it carries the resident's DOC id.
   * @param pseudonymizedId - The resident's pseudonymized id, which the report
   *   stores to link it to them.
   * @param hearing - The docket hearing the report is for.
   * @returns The report's id, or undefined when the write is skipped (see
   *   skipParoleBoardReportWrite).
   */
  async getOrCreateActiveParoleBoardReport(
    recordId: string,
    pseudonymizedId: string,
    hearing: ParoleBoardReport["hearing"],
  ): Promise<string | undefined> {
    // Rejects a malformed hearing date before anything is written.
    const { atlasHearingId, hearingDate, hearingType } =
      paroleBoardReportSchema.shape.hearing.parse(hearing);
    if (this.skipParoleBoardReportWrite()) return undefined;

    // Firestore rejects undefined values, so optional fields are left out.
    const reportHearing = {
      hearingDate,
      ...(atlasHearingId !== undefined && { atlasHearingId }),
      ...(hearingType !== undefined && { hearingType }),
    };
    const stateCode = recordId.slice(0, 5).toUpperCase();
    const editor = this.paroleBoardReportEditor;
    const parentRef = this.paroleBoardReportsDoc(recordId);
    const reportRef = doc(
      collection(
        this.db,
        this.collectionName({ key: "paroleBoardReports" }),
        recordId,
        FIRESTORE_GENERAL_COLLECTION_MAP.paroleBoardResidentReports,
      ),
    );

    return runTransaction(this.db, async (transaction) => {
      const parent = await transaction.get(parentRef);
      const activeReportId: unknown = parent.data()?.activeReportId;
      if (typeof activeReportId === "string") return activeReportId;

      transaction.set(reportRef, {
        stateCode,
        pseudonymizedId,
        hearing: reportHearing,
        status: "IN_PROGRESS",
        createdBy: editor,
        createdAt: serverTimestamp(),
        updatedBy: editor,
        updatedAt: serverTimestamp(),
        sections: {},
      });
      transaction.set(
        parentRef,
        {
          stateCode,
          activeReportId: reportRef.id,
          latestReport: {
            reportId: reportRef.id,
            status: "IN_PROGRESS",
            hearingDate,
          },
        },
        { merge: true },
      );
      return reportRef.id;
    });
  }

  /**
   * Updates a PHI report one field path at a time, stamping who edited it and
   * when. Never write a parsed report back whole, because Zod drops keys it
   * doesn't know, which would delete sections added since the report loaded.
   */
  private async updateParoleBoardReport(
    report: ParoleBoardReportRef,
    updates: Array<[FieldPath, unknown]>,
  ): Promise<void> {
    if (this.skipParoleBoardReportWrite()) return;
    const [[firstPath, firstValue], ...rest] = [
      ...updates,
      [new FieldPath("updatedBy"), this.paroleBoardReportEditor],
      [new FieldPath("updatedAt"), serverTimestamp()],
    ] as Array<[FieldPath, unknown]>;
    await updateDoc(
      this.paroleBoardReportDoc(report),
      firstPath,
      firstValue,
      ...rest.flat(),
    );
  }

  private phiValue(value: unknown) {
    return {
      value,
      updatedBy: this.paroleBoardReportEditor,
      updatedAt: serverTimestamp(),
    };
  }

  /**
   * Saves the PHI's value for a field that belongs to a section as a whole,
   * such as Victim. A null value records that the PHI cleared the field.
   */
  async setParoleBoardReportFieldValue<
    Section extends ParoleBoardReportSectionKey,
    Field extends ParoleBoardReportFieldName<Section>,
  >(
    report: ParoleBoardReportRef,
    section: Section,
    field: Field,
    value: ParoleBoardReportFieldValue<Section, Field>,
  ): Promise<void> {
    return this.updateParoleBoardReport(report, [
      [
        new FieldPath("sections", section, "fields", field),
        this.phiValue(value),
      ],
    ]);
  }

  /**
   * Saves the PHI's value for a field on one row, such as an instant offense's
   * sentencing date, along with the row's source and label. A null value
   * records that the PHI cleared the field.
   */
  async setParoleBoardReportRowValue<
    Section extends ParoleBoardReportSectionKey,
    Field extends ParoleBoardReportRowFieldName<Section>,
  >(
    report: ParoleBoardReportRef,
    section: Section,
    row: ParoleBoardReportRow,
    field: Field,
    value: ParoleBoardReportRowFieldValue<Section, Field>,
  ): Promise<void> {
    return this.updateParoleBoardReport(report, [
      ...this.paroleBoardReportRowUpdates(section, row),
      [
        new FieldPath("sections", section, "rows", row.id, "fields", field),
        this.phiValue(value),
      ],
    ]);
  }

  /**
   * Saves the PHI's values for several fields on one row in one write, such
   * as a row the PHI just added, along with the row's source and label. A
   * null value records that the PHI cleared the field.
   */
  async setParoleBoardReportRowValues<
    Section extends ParoleBoardReportSectionKey,
  >(
    report: ParoleBoardReportRef,
    section: Section,
    row: ParoleBoardReportRow,
    values: ParoleBoardReportRowValues<Section>,
  ): Promise<void> {
    const fieldUpdates = Object.entries(values)
      // Firestore rejects undefined, and a field without a value has nothing
      // to save.
      .filter(([, value]) => value !== undefined)
      .map(([field, value]): [FieldPath, unknown] => [
        new FieldPath("sections", section, "rows", row.id, "fields", field),
        this.phiValue(value),
      ]);
    return this.updateParoleBoardReport(report, [
      ...this.paroleBoardReportRowUpdates(section, row),
      ...fieldUpdates,
    ]);
  }

  // Every edit to a row also writes its source and label, so the row can
  // still be named after it drops out of Atlas, and its copy of its Atlas
  // data when the section keeps one, so it can still be shown in full.
  private paroleBoardReportRowUpdates(
    section: ParoleBoardReportSectionKey,
    row: ParoleBoardReportRow,
  ): Array<[FieldPath, unknown]> {
    const rowPath = ["sections", section, "rows", row.id];
    const updates: Array<[FieldPath, unknown]> = [
      [new FieldPath(...rowPath, "source"), row.source],
    ];
    if (row.atlasLabel !== undefined) {
      updates.push([new FieldPath(...rowPath, "atlasLabel"), row.atlasLabel]);
    }
    if (row.atlasCopy !== undefined) {
      updates.push([new FieldPath(...rowPath, "atlasCopy"), row.atlasCopy]);
    }
    return updates;
  }

  /** Reverts a section-level field to its Atlas value by deleting the PHI's. */
  async revertParoleBoardReportFieldValue<
    Section extends ParoleBoardReportSectionKey,
  >(
    report: ParoleBoardReportRef,
    section: Section,
    field: ParoleBoardReportFieldName<Section>,
  ): Promise<void> {
    return this.updateParoleBoardReport(report, [
      [new FieldPath("sections", section, "fields", field), deleteField()],
    ]);
  }

  /**
   * Reverts fields on one row to their Atlas values by deleting the PHI's, in
   * one write.
   */
  async revertParoleBoardReportRowValue<
    Section extends ParoleBoardReportSectionKey,
  >(
    report: ParoleBoardReportRef,
    section: Section,
    rowId: string,
    ...fields: Array<ParoleBoardReportRowFieldName<Section>>
  ): Promise<void> {
    return this.updateParoleBoardReport(
      report,
      fields.map((field): [FieldPath, unknown] => [
        new FieldPath("sections", section, "rows", rowId, "fields", field),
        deleteField(),
      ]),
    );
  }

  /**
   * Deletes all of the PHI's input for one row. This backs the Remove action
   * on a row the PHI added and on a row that is no longer in Atlas.
   */
  async deleteParoleBoardReportRow(
    report: ParoleBoardReportRef,
    section: ParoleBoardReportSectionKey,
    rowId: string,
  ): Promise<void> {
    return this.updateParoleBoardReport(report, [
      [new FieldPath("sections", section, "rows", rowId), deleteField()],
    ]);
  }

  /**
   * Writes a row's input back exactly as it was before
   * deleteParoleBoardReportRow deleted it, which undoes a Remove. Each field
   * keeps the editor and time it had.
   *
   * @param entry - The row's input as the report held it, which must have no
   *   undefined values, since Firestore rejects them.
   */
  async restoreParoleBoardReportRow<
    Section extends ParoleBoardReportSectionKey,
  >(
    report: ParoleBoardReportRef,
    section: Section,
    rowId: string,
    entry: ParoleBoardReportRowEntry<Section>,
  ): Promise<void> {
    return this.updateParoleBoardReport(report, [
      [new FieldPath("sections", section, "rows", rowId), entry],
    ]);
  }

  /**
   * Marks a row that is still in Atlas as removed from the report, or clears
   * the mark, which undoes a Remove. Marking also writes the row's source and
   * label, because the row may have no input yet. The PHI's other input on
   * the row stays, so undoing brings the row back as it was.
   */
  async setParoleBoardReportRowRemoved(
    report: ParoleBoardReportRef,
    section: ParoleBoardReportSectionKey,
    row: ParoleBoardReportRow,
    removed: boolean,
  ): Promise<void> {
    const rowPath = ["sections", section, "rows", row.id];
    const removedPath = new FieldPath(...rowPath, "removed");
    if (!removed) {
      return this.updateParoleBoardReport(report, [
        [removedPath, deleteField()],
      ]);
    }
    return this.updateParoleBoardReport(report, [
      [new FieldPath(...rowPath, "source"), row.source],
      ...(row.atlasLabel === undefined
        ? []
        : [
            [new FieldPath(...rowPath, "atlasLabel"), row.atlasLabel] as [
              FieldPath,
              unknown,
            ],
          ]),
      [
        removedPath,
        { by: this.paroleBoardReportEditor, at: serverTimestamp() },
      ],
    ]);
  }

  /**
   * Saves the signature, signedBy, and signedAt values to the report
   *
   * @param name - The name to sign the report with
   * @param title - The title to sign the report with
   */
  async setParoleBoardReportSignature(
    report: ParoleBoardReportRef,
    name: string,
    title: string,
  ): Promise<void> {
    return this.updateParoleBoardReport(report, [
      [new FieldPath("signature", "name"), name],
      [new FieldPath("signature", "title"), title],
      [new FieldPath("signature", "signedBy"), this.paroleBoardReportEditor],
      [new FieldPath("signature", "signedAt"), serverTimestamp()],
    ]);
  }

  /**
   * Points a report in progress at its hearing's current date, type, and
   * Atlas id, and keeps the parent document's latestReport in step. The app
   * calls this when the docket hearing changes, for example after a
   * reschedule.
   */
  async updateParoleBoardReportHearing(
    report: ParoleBoardReportRef,
    hearing: ParoleBoardReport["hearing"],
  ): Promise<void> {
    const { atlasHearingId, hearingDate, hearingType } =
      paroleBoardReportSchema.shape.hearing.parse(hearing);
    if (this.skipParoleBoardReportWrite()) return;

    const batch = writeBatch(this.db);
    batch.update(
      this.paroleBoardReportDoc(report),
      new FieldPath("hearing"),
      {
        hearingDate,
        ...(atlasHearingId !== undefined && { atlasHearingId }),
        ...(hearingType !== undefined && { hearingType }),
      },
      new FieldPath("updatedBy"),
      this.paroleBoardReportEditor,
      new FieldPath("updatedAt"),
      serverTimestamp(),
    );
    batch.update(
      this.paroleBoardReportsDoc(report.recordId),
      new FieldPath("latestReport", "hearingDate"),
      hearingDate,
    );
    await batch.commit();
  }

  /**
   * Publishes a PHI report in progress to commissioners, in one batch that
   * does the following:
   *
   * - Writes each section's snapshot and the manifest under the report.
   * - Submits the report for the hearing, recording who submitted it and
   *   when.
   * - Clears the resident's activeReportId and points latestReport at the
   *   submitted report.
   *
   * The Firestore rules refuse a submitted report without its manifest, and
   * any later change to a submitted report or its snapshots.
   *
   * @param report - The report in progress.
   * @param hearing - The docket hearing the report is published for.
   * @param snapshots - The manifest and section snapshots, from
   *   reportSnapshots.
   */
  async publishParoleBoardReport(
    report: ParoleBoardReportRef,
    hearing: ParoleBoardReport["hearing"],
    snapshots: ParoleBoardReportSnapshots,
  ): Promise<void> {
    const { atlasHearingId, hearingDate, hearingType } =
      paroleBoardReportSchema.shape.hearing.parse(hearing);
    if (this.skipParoleBoardReportWrite()) return;

    const editor = this.paroleBoardReportEditor;
    const batch = writeBatch(this.db);
    Object.entries(snapshots.sections).forEach(([sectionKey, section]) => {
      batch.set(this.paroleBoardReportSnapshotDoc(report, sectionKey), section);
    });
    batch.set(
      this.paroleBoardReportSnapshotDoc(
        report,
        PAROLE_BOARD_REPORT_SNAPSHOT_MANIFEST_ID,
      ),
      snapshots.manifest,
    );
    batch.update(
      this.paroleBoardReportDoc(report),
      new FieldPath("status"),
      "SUBMITTED",
      new FieldPath("submittedBy"),
      editor,
      new FieldPath("submittedAt"),
      serverTimestamp(),
      new FieldPath("hearing"),
      {
        hearingDate,
        ...(atlasHearingId !== undefined && { atlasHearingId }),
        ...(hearingType !== undefined && { hearingType }),
      },
      new FieldPath("updatedBy"),
      editor,
      new FieldPath("updatedAt"),
      serverTimestamp(),
    );
    batch.update(
      this.paroleBoardReportsDoc(report.recordId),
      new FieldPath("activeReportId"),
      null,
      new FieldPath("latestReport"),
      { reportId: report.reportId, status: "SUBMITTED", hearingDate },
    );
    await batch.commit();
  }

  private get userUpdatesKey() {
    const email = this.rootStore.userStore.user?.email?.toLowerCase();
    if (!email) {
      throw new Error("Trying to access user updates without a user email");
    }
    return email;
  }

  buildUserUpdatesSubscription() {
    return new CollectionDocumentSubscription<UserUpdateRecord>(
      this,
      { key: "userUpdates" },
      this.userUpdatesKey,
    );
  }

  /**
   * All updates to userUpdates in Firestore should utilitize this method, which first
   * sets the user email to all lowercase.
   */
  updateUserUpdatesDocument(update: PartialWithFieldValue<UserUpdateRecord>) {
    const doc = this.doc({ key: "userUpdates" }, this.userUpdatesKey);
    return this.updateDocument(doc, update);
  }

  /**
   * All updates to Firestore should utilitize this method, which first checks that the user is an impersonator.
   * Do not use the Firestore setDoc directly.
   */
  updateDocument(docRef: DocumentReference<DocumentData>, update: any) {
    if (
      this.rootStore.isImpersonating &&
      import.meta.env.VITE_DEPLOY_ENV === "production"
    ) {
      // eslint-disable-next-line
      console.log(
        `[IMPERSONATOR IN PROD] Skipping update for: ${docRef.path} with updates ${JSON.stringify(
          update,
        )}`,
      );
      return;
    }

    // eslint-disable-next-line no-restricted-syntax
    return setDoc(docRef, { ...update }, { merge: true });
  }

  /**
   * All updates to the `clientUpdatesV2` collection should utilitize this method, which first adds the `stateCode` to the person document,
   * then updates the update document.
   */
  async updateClientUpdatesV2Document(
    recordId: string,
    docRef: DocumentReference<DocumentData>,
    update: any,
  ) {
    if (
      this.rootStore.isImpersonating &&
      import.meta.env.VITE_DEPLOY_ENV === "production"
    ) {
      // eslint-disable-next-line no-console
      console.log(
        `[IMPERSONATOR IN PROD] Skipping update for: ${docRef.path} with updates ${JSON.stringify(
          update,
        )}`,
      );
      return;
    }

    if (
      this.rootStore.userStore.isRecidivizUser &&
      import.meta.env.VITE_DEPLOY_ENV === "production"
    ) {
      // eslint-disable-next-line no-console
      console.log(
        `Recidiviz user in prod; Skipping update for: ${docRef.path} with updates ${JSON.stringify(
          update,
        )}`,
      );
      return;
    }

    // Batching might speed things up by one round trip, but it also lets us waitForPendingUpdates without
    // possibly missing the second update.
    const batch = writeBatch(this.db);
    // Adding the stateCode ensures that the person document actually exists. See #3845
    const personDocRef = this.doc({ key: "clientUpdatesV2" }, `${recordId}`);
    batch.set(
      personDocRef,
      { stateCode: recordId.slice(0, 5) },
      { merge: true },
    );
    batch.set(docRef, { ...update }, { merge: true });
    await batch.commit();
  }

  // Function to add an update in `clientUpdatesV2`. All JusticeInvolvedPerson updates (both Clients and Residents)
  // are being stored in `clientUpdatesv2`, so the name of the collection is misleading, all person updates are stored here.
  async updatePerson(
    recordId: string,
    update:
      | Record<PersonUpdateType, string | ContactMethodType>
      | Record<"stateCode", string>,
  ) {
    const docRef = this.doc({ key: "clientUpdatesV2" }, `${recordId}`);

    // This is the only place an update should be made to `clientUpdatesV2` without using
    // the `updateClientUpdatesV2Document` method. Because the update is written directly to
    // the person document, include the `stateCode` so the document is properly populated,
    // matching the behavior of `updateClientUpdatesV2Document`. See #3845.
    return this.updateDocument(docRef, {
      stateCode: recordId.slice(0, 5),
      ...update,
    });
  }

  /**
   * Returns a CollectionReference for the per-person `custom_tasks` subcollection
   * at `clientUpdatesV2/{recordId}/custom_tasks`, honoring the current env prefix
   * (DEMO_/DEMO2_).
   */
  customTasksCollection(recordId: string) {
    return collection(
      this.db,
      this.collectionName({ key: "clientUpdatesV2" }),
      recordId,
      FIRESTORE_GENERAL_COLLECTION_MAP.customTasks,
    );
  }

  /**
   * Creates a new custom task under `clientUpdatesV2/{recordId}/custom_tasks/{taskId}`.
   * `taskId` is a client-generated UUID v4. `createdOn` is stamped with
   * `serverTimestamp()`. Returns the new task id.
   */
  async createCustomTask(
    recordId: string,
    input: CustomTaskCreateInput,
  ): Promise<string> {
    const taskId = crypto.randomUUID();
    const taskDocRef = this.doc(
      { key: "clientUpdatesV2" },
      `${recordId}/${FIRESTORE_GENERAL_COLLECTION_MAP.customTasks}/${taskId}`,
    );

    // Run the create payload through the Zod schema so every defaulted
    // field on `customTaskSchema` (e.g. `deletedOn: null`) automatically
    // lands in the Firestore write — without the create site having to
    // know which fields are defaulted. `customTaskCreatePayloadSchema`
    // omits the server-stamped timestamps so the FieldValue sentinel for
    // `createdOn` doesn't have to pass the Timestamp validator; we layer
    // it on after the parse.
    const payload = customTaskCreatePayloadSchema.parse({
      id: taskId,
      title: input.title,
      dueDate: input.dueDate,
      // Pass `recurrence` through explicitly so a one-off task (caller
      // passes `null`) lands as `recurrence: null` and a recurring task
      // lands with the RRULE string. The schema's `.default(null)` also
      // covers the case where caller omits the field entirely.
      recurrence: input.recurrence ?? null,
      stateCode: recordId.slice(0, 5),
    });

    await this.updateClientUpdatesV2Document(recordId, taskDocRef, {
      ...payload,
      createdOn: serverTimestamp(),
    });

    return taskId;
  }

  /**
   * Partial-merge update for a custom task. Always stamps `updatedOn`.
   * Callers are responsible for stamping `completedOn` on a completion
   * transition, or passing it as `null` when reopening a completed task.
   */
  async updateCustomTask(
    recordId: string,
    taskId: string,
    patch: CustomTaskUpdateInput,
  ): Promise<void> {
    const taskDocRef = this.doc(
      { key: "clientUpdatesV2" },
      `${recordId}/${FIRESTORE_GENERAL_COLLECTION_MAP.customTasks}/${taskId}`,
    );

    return this.updateClientUpdatesV2Document(recordId, taskDocRef, {
      ...patch,
      updatedOn: serverTimestamp(),
    });
  }

  /**
   * Soft-deletes a custom task by stamping `deletedOn`.
   */
  async softDeleteCustomTask(recordId: string, taskId: string): Promise<void> {
    const taskDocRef = this.doc(
      { key: "clientUpdatesV2" },
      `${recordId}/${FIRESTORE_GENERAL_COLLECTION_MAP.customTasks}/${taskId}`,
    );

    return this.updateClientUpdatesV2Document(recordId, taskDocRef, {
      deletedOn: serverTimestamp(),
    });
  }

  async updateSupervisionTask(recordId: string, update: SupervisionTaskUpdate) {
    const taskDocRef = this.doc(
      { key: "clientUpdatesV2" },
      `${recordId}/${FIRESTORE_GENERAL_COLLECTION_MAP.taskUpdates}/supervision`,
    );

    return this.updateClientUpdatesV2Document(recordId, taskDocRef, {
      ...update,
    });
  }

  async updateMilestonesMessages(
    recordId: string,
    update: PartialWithFieldValue<MilestonesMessage>,
  ) {
    const dateKey = `milestones_${getMonthYearFromDate(startOfToday())}`;
    const taskDocRef = this.doc(
      { key: "clientUpdatesV2" },
      `${recordId}/${FIRESTORE_GENERAL_COLLECTION_MAP.milestonesMessages}/${dateKey}`,
    );

    return this.updateClientUpdatesV2Document(recordId, taskDocRef, update);
  }

  async updateAddressUpdates(
    recordId: string,
    update: PartialWithFieldValue<ClientAddressUpdate>,
  ) {
    const addressDocRef = this.doc({ key: "clientUpdatesV2" }, recordId);

    return this.updateClientUpdatesV2Document(recordId, addressDocRef, {
      addressUpdate: update,
    });
  }

  async updateForm(
    recordId: string,
    update: PartialWithFieldValue<FormUpdate<Record<string, any>>>,
    formId: string,
  ) {
    const taskDocRef = this.doc(
      { key: "clientUpdatesV2" },
      `${recordId}/${FIRESTORE_GENERAL_COLLECTION_MAP.clientFormUpdates}/${formId}`,
    );

    return this.updateClientUpdatesV2Document(recordId, taskDocRef, update);
  }

  async updateOpportunity(
    opportunity: Opportunity,
    update: PartialWithFieldValue<
      OpportunityUpdateWithForm<Record<string, any>>
    >,
  ) {
    const {
      person: { recordId: personRecordId, stateCode },
      firestoreUpdateDocId,
    } = opportunity;

    const opportunityDocRef = this.doc(
      { key: "clientUpdatesV2" },
      `${personRecordId}/${FIRESTORE_GENERAL_COLLECTION_MAP.clientOpportunityUpdates}/${firestoreUpdateDocId}`,
    );

    return this.updateClientUpdatesV2Document(
      personRecordId,
      opportunityDocRef,
      {
        stateCode,
        opportunityType: opportunity.type,
        ...update,
      },
    );
  }

  async updateOpportunitySubmitted(
    userEmail: string,
    opportunity: Opportunity,
    stateCode: string,
    subcategory?: string,
  ) {
    // firestore rejects undefined values, so filter them out
    const update = pickBy({
      by: userEmail,
      date: serverTimestamp(),
      subcategory: subcategory,
    });
    return this.updateOpportunity(opportunity, {
      submitted: update,
      stateCode: stateCode,
    });
  }

  async updateOpportunityAutoSnooze(
    opportunity: Opportunity,
    snoozeUpdate: AutoSnoozeUpdate,
    deleteSnoozeField: boolean,
  ): Promise<void> {
    const changes = deleteSnoozeField
      ? { autoSnooze: deleteField(), stateCode: opportunity.person.stateCode }
      : {
          autoSnooze: { ...snoozeUpdate },
          stateCode: opportunity.person.stateCode,
        };

    await this.updateSnoozeCompanions(opportunity, changes);
    return this.updateOpportunity(opportunity, changes);
  }

  async deleteOpportunityActionHistory(opportunity: Opportunity) {
    return this.updateOpportunity(opportunity, {
      actionHistory: deleteField(),
      allUniqueReviewerIds: deleteField(),
      currentReviewerId: deleteField(),
      stateCode: opportunity.person.stateCode,
    });
  }

  async updateOpportunityActionHistory({
    opportunity,
    actionHistory,
    currentReviewerId,
    currentUserId,
    stateCode,
  }: {
    opportunity: Opportunity;
    actionHistory: OfficerRequest[];
    currentReviewerId?: string;
    currentUserId?: string;
    stateCode?: string;
  }): Promise<void> {
    const update = {
      actionHistory,
      currentReviewerId: currentReviewerId ?? deleteField(),
      stateCode: stateCode ?? opportunity.person.stateCode,
      ...(currentUserId && {
        allUniqueReviewerIds: arrayUnion(currentUserId),
      }),
    };
    return this.updateOpportunity(opportunity, update);
  }

  async updateOpportunityManualSnooze(
    opportunity: Opportunity,
    snoozeUpdate: ManualSnoozeUpdate,
    deleteSnoozeField: boolean,
  ): Promise<void> {
    const changes = deleteSnoozeField
      ? { manualSnooze: deleteField(), stateCode: opportunity.person.stateCode }
      : {
          manualSnooze: { ...snoozeUpdate },
          stateCode: opportunity.person.stateCode,
        };

    await this.updateSnoozeCompanions(opportunity, changes);
    return this.updateOpportunity(opportunity, changes);
  }

  async updateSnoozeCompanions(
    opportunity: Opportunity,
    changes: Record<string, unknown>,
  ): Promise<void[] | undefined> {
    if (!opportunity.snoozeCompanionOpportunities?.length) {
      return;
    }

    return Promise.all(
      opportunity.snoozeCompanionOpportunities.map((opp: Opportunity) =>
        this.updateOpportunity(opp, changes),
      ),
    );
  }

  async updateOpportunityDenial(
    userEmail: string,
    opportunity: Opportunity,
    stateCode: string,
    fieldUpdates: {
      reasons?: string[];
      otherReason?: string;
      userInput?: Record<string, string>;
    },
    deleteFields?: {
      otherReason: boolean;
      userInput: boolean;
    },
  ): Promise<void> {
    // Firestore will reject any undefined values so filter them out
    const filteredUpdates = pickBy(fieldUpdates);

    const fieldsToDelete = mapValues(pickBy(deleteFields), () => deleteField());

    const changes = {
      denial: {
        ...filteredUpdates,
        ...fieldsToDelete,
        updated: {
          by: userEmail,
          date: serverTimestamp(),
        },
      },
      stateCode: stateCode,
    };

    await this.updateSnoozeCompanions(opportunity, changes);
    return this.updateOpportunity(opportunity, changes);
  }

  async updateOpportunityCompleted(
    userEmail: string,
    opportunity: Opportunity,
    clearCompletion = false,
  ): Promise<void> {
    return this.updateOpportunity(opportunity, {
      completed: clearCompletion
        ? deleteField()
        : {
            update: {
              by: userEmail,
              date: serverTimestamp(),
            },
          },
      stateCode: opportunity.person.stateCode,
    });
  }

  async updateAdjudicationStatus(
    userEmail: string,
    opportunity: Opportunity,
    status: AdjudicationStatusValue,
  ): Promise<void> {
    return this.updateOpportunity(opportunity, {
      adjudicationStatus: {
        adjudicationStatus: status,
        by: userEmail,
        date: serverTimestamp(),
      },
    });
  }

  /**
   * Marks the given charges as sent to the supervisor by the given officer,
   * clearing any earlier send-back and leaving other charges' statuses alone.
   * An empty list indicates no updates to be made and returns without writing.
   */
  async updateUsIaEarlyDischargeChargesSentToSupervisor(
    userEmail: string,
    opportunity: Opportunity,
    chargeExternalIds: string[],
    officerDetails: UsIaEarlyDischargeOfficerDetails,
  ): Promise<void> {
    return this.updateUsIaEarlyDischargeCharges(
      opportunity,
      chargeExternalIds,
      {
        iconSubmissionStatus: "SUPERVISOR_REVIEW" as const,
        submittedForApproval: {
          by: userEmail,
          date: serverTimestamp(),
          officerDetails: staffDetailsUpdate(officerDetails),
        },
        revisionsRequested: deleteField(),
      },
    );
  }

  async updateUsIaEarlyDischargeChargesApproved(
    userEmail: string,
    opportunity: Opportunity,
    chargeExternalIds: string[],
    supervisorDetails: UsIaEarlyDischargeOfficerDetails,
  ): Promise<void> {
    return this.updateUsIaEarlyDischargeCharges(
      opportunity,
      chargeExternalIds,
      {
        approved: {
          by: userEmail,
          date: serverTimestamp(),
          supervisorDetails: staffDetailsUpdate(supervisorDetails),
        },
      },
    );
  }

  /**
   * Sends the given charges back to the officer for revisions, recording the
   * supervisor who sent them and their note. An empty list returns without
   * writing.
   */
  async updateUsIaEarlyDischargeChargesRevisionsRequested(
    userEmail: string,
    opportunity: Opportunity,
    chargeExternalIds: string[],
    supervisorDetails: UsIaEarlyDischargeOfficerDetails,
    note: string,
  ): Promise<void> {
    return this.updateUsIaEarlyDischargeCharges(
      opportunity,
      chargeExternalIds,
      {
        iconSubmissionStatus: "REVISIONS_REQUESTED" as const,
        revisionsRequested: {
          by: userEmail,
          date: serverTimestamp(),
          supervisorDetails: staffDetailsUpdate(supervisorDetails),
          note,
        },
      },
    );
  }

  /** Merges the same update into each of the given charges. */
  private async updateUsIaEarlyDischargeCharges(
    opportunity: Opportunity,
    chargeExternalIds: string[],
    chargeUpdate: PartialWithFieldValue<UsIaEarlyDischargeChargeEntry>,
  ): Promise<void> {
    // Merging an empty charges map would replace every charge's status.
    if (chargeExternalIds.length === 0) return;
    const chargesUpdate: PartialWithFieldValue<UsIaEarlyDischargeOpportunityUpdate> =
      {
        charges: Object.fromEntries(
          chargeExternalIds.map((id) => [id, chargeUpdate]),
        ),
      };
    return this.updateOpportunity(opportunity, {
      ...chargesUpdate,
      stateCode: opportunity.person.stateCode,
    });
  }

  async deleteAdjudicationStatus(opportunity: Opportunity): Promise<void> {
    return this.updateOpportunity(opportunity, {
      adjudicationStatus: deleteField(),
    });
  }

  async updateOpportunityLastViewed(
    userEmail: string,
    opportunity: Opportunity,
  ): Promise<void> {
    return this.updateOpportunity(opportunity, {
      lastViewed: { by: userEmail, date: serverTimestamp() },
    });
  }

  updateSelectedSearchIds(
    selectedSearchIds: string[],
  ): Promise<void> | undefined {
    return this.updateUserUpdatesDocument({
      stateCode: this.rootStore.tenantStore.currentTenantId,
      selectedSearchIds,
      searchAllCaseloads: false,
    });
  }

  // Leaves selectedSearchIds alone so pages without an all-caseloads option
  // can fall back to the user's last individual selection.
  updateSearchAllCaseloads(): Promise<void> | undefined {
    return this.updateUserUpdatesDocument({
      stateCode: this.rootStore.tenantStore.currentTenantId,
      searchAllCaseloads: true,
    });
  }

  updateDismissedOpportunityNotificationIds(
    dismissedOpportunityNotificationIds: string[],
  ) {
    return this.updateUserUpdatesDocument({
      dismissedOpportunityNotificationIds,
    });
  }

  async updateCustomTabOrderings(
    opportunityToUpdate: OpportunityType,
    tabGroupToUpdate: OpportunityTabGroup,
    customTabOrdering: OpportunityTab[],
  ) {
    // Add the new opportunity-ordering pair to the existing record
    const doc = this.doc({ key: "userUpdates" }, this.userUpdatesKey);
    const previousCustomOrderings =
      (await getDoc(doc)).get("customTabOrderings") ?? {};
    const customTabOrderings = {
      ...previousCustomOrderings,
      [opportunityToUpdate]: {
        ...previousCustomOrderings[opportunityToUpdate],
        [tabGroupToUpdate]: customTabOrdering,
      },
    };
    return this.updateUserUpdatesDocument({
      customTabOrderings,
    });
  }

  async updateListViewPreference(showListView: boolean) {
    return this.updateUserUpdatesDocument({
      showListView,
    });
  }

  async updateClientsResidentsViewPreference(showListView: boolean) {
    return this.updateUserUpdatesDocument({
      clientsResidentsShowListView: showListView,
    });
  }

  async updateUsTnExpirationContactNoteStatus(
    opportunity: UsTnExpirationOpportunity,
    currentUserEmail: string,
    contactNote: Record<number, string[]>,
    submittedTimestamp: Timestamp,
    status: ExternalSystemRequestStatus,
    error?: string,
  ) {
    // Ignore recidiviz and non-state users in prod
    if (
      import.meta.env.VITE_DEPLOY_ENV === "production" &&
      opportunity.rootStore.userStore.stateCode !== opportunity.person.stateCode
    )
      return;

    const contactNoteUpdate: UsTnExpirationOpportunityUpdate = {
      contactNote: {
        status,
        submitted: {
          by: currentUserEmail,
          date: submittedTimestamp,
        },
        note: contactNote,
        noteStatus: {},
        ...(error !== undefined && { error }),
      },
    };

    return this.updateOpportunity(opportunity, {
      ...contactNoteUpdate,
      stateCode: opportunity.person.stateCode,
    });
  }

  async updateOmsSnoozeStatus(
    opportunity: Opportunity,
    currentUserEmail: string,
    userStateCode: string,
    recordId: string,
    snoozeUntil: string,
    submittedTimestamp: Timestamp,
    status: ExternalSystemRequestStatus,
    error?: string,
  ) {
    // Ignore recidiviz and non-state users in prod
    if (
      import.meta.env.VITE_DEPLOY_ENV === "production" &&
      userStateCode !== opportunity.person.stateCode
    )
      return;

    return this.updateOpportunity(opportunity, {
      omsSnooze: {
        status,
        submitted: {
          by: currentUserEmail,
          date: submittedTimestamp,
        },
        snoozeUntil,
        ...(error !== undefined && { error }),
      },
      stateCode: opportunity.person.stateCode,
    });
  }

  async deleteOpportunitySubmitted(opportunity: Opportunity) {
    return this.updateOpportunity(opportunity, {
      submitted: deleteField(),
      stateCode: opportunity.person.stateCode,
    });
  }

  async deleteOpportunityDenialAndSnooze(opportunity: Opportunity) {
    const changes = {
      denial: deleteField(),
      autoSnooze: deleteField(),
      manualSnooze: deleteField(),
      stateCode: opportunity.person.stateCode,
    };
    await this.updateSnoozeCompanions(opportunity, changes);
    return this.updateOpportunity(opportunity, changes);
  }

  async getOpportunitiesForJIIAndOpportunityType(
    personExternalId: string,
    opportunityTypeCollection: string,
    stateCode: string,
    byEligibilityStatus: AtLeastOneTrue<{
      includeEligible: boolean;
      includeAlmostEligible: boolean;
      includeIneligible: boolean;
    }>,
  ): Promise<DocumentData[]> {
    const eligibilityConstraints = [];
    if (byEligibilityStatus.includeEligible)
      eligibilityConstraints.push(where("isEligible", "==", true));
    if (byEligibilityStatus.includeAlmostEligible)
      eligibilityConstraints.push(where("isAlmostEligible", "==", true));
    if (byEligibilityStatus.includeIneligible)
      eligibilityConstraints.push(
        and(
          where("isEligible", "==", false),
          where("isAlmostEligible", "==", false),
        ),
      );

    // This should never happen because the AtLeastOneTrue type prevents
    // calling this method without at least one status included
    // as true, but we add this check just to be safe.
    if (!eligibilityConstraints.length) {
      throw new Error(
        "At least one eligibility status must be included to query opportunities",
      );
    }

    const results = await getDocs(
      query(
        this.collection({ raw: opportunityTypeCollection }),
        and(
          where("externalId", "==", personExternalId),
          where("stateCode", "==", stateCode),
          or(...eligibilityConstraints),
        ),
      ),
    );

    return results.docs.map((result) => result.data());
  }

  waitForPendingUpdates(): Promise<void> {
    return waitForPendingWrites(this.db);
  }
}
