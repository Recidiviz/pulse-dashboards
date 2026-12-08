// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2026 Recidiviz, Inc.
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

import { captureException } from "@sentry/react";
import { makeAutoObservable, onBecomeUnobserved, runInAction } from "mobx";

import {
  PAROLE_BOARD_REPORT_SNAPSHOT_MANIFEST_ID,
  PAROLE_UNKNOWN_TEXT,
  ParoleBoardReport,
  ParoleBoardReportSectionKey,
  ParoleBoardReportsForResident,
  ParoleCase,
} from "~datatypes";
import {
  awaitHydration,
  castToError,
  Hydratable,
  hydrationFailure,
  HydrationState,
  isHydrated,
  isHydrationInProgress,
} from "~hydration-utils";

import FirestoreStore, {
  ParoleBoardReportFieldName,
  ParoleBoardReportFieldValue,
  ParoleBoardReportRef,
  ParoleBoardReportRow,
  ParoleBoardReportRowEntry,
  ParoleBoardReportRowFieldName,
  ParoleBoardReportRowValues,
} from "../../FirestoreStore";
import UserStore from "../../RootStore/UserStore";
import {
  CollectionDocumentSubscription,
  DocumentsByIdSubscription,
} from "../../WorkflowsStore/subscriptions";
import {
  ReportAtlasData,
  ResolvedReportSections,
  resolveReportSections,
} from "../report/reportSections";
import {
  reportSnapshots,
  sectionsFromSnapshots,
} from "../report/reportSnapshots";
import {
  MissingRequiredField,
  missingRequiredFields,
} from "../report/requiredFields";
import { ResolvedRow } from "../report/resolveSection";

/**
 * How the case profile shows the resident's PHI report. EDIT shows the report
 * in progress, or an empty one that the PHI's first edit creates. READ shows
 * the submitted report, read-only, rendered from its snapshots.
 */
export type ParoleBoardReportMode = "EDIT" | "READ";

/**
 * Returns how the report's writers identify a resolved row: its id, where it
 * came from, and for a row from Atlas its label. The writers save the label
 * as atlasLabel, which names the row after it drops out of Atlas, so every
 * edit to a row from Atlas should pass the row through here.
 *
 * @param row - The row as resolveSection returned it.
 */
export function reportRowFor(
  row: Pick<ResolvedRow<unknown>, "id" | "status" | "label">,
): ParoleBoardReportRow {
  if (row.status === "ADDED_BY_PHI") return { id: row.id, source: "PHI" };
  return {
    id: row.id,
    source: "ATLAS",
    ...(row.label !== null && { atlasLabel: row.label }),
  };
}

/**
 * Starts the subscription if it hasn't started, and throws its error if it
 * fails to load.
 */
async function loadSubscription(subscription: Hydratable): Promise<void> {
  await awaitHydration(subscription);
  const error = hydrationFailure(subscription);
  if (error) throw error;
}

/**
 * Connects Idaho's case profile to the resident's PHI report. It decides
 * whether the profile shows the report and in which mode, reads the report in
 * progress, and gives sections one way to write to it. Sections take their
 * mode and data from here and never check permissions or report status
 * themselves.
 *
 * Only a PHI with usIdParoleBoardReports on reads reports. Everyone else,
 * commissioners and Recidiviz users included, sees today's read-only profile,
 * and nothing reads or writes paroleBoardReports for them.
 */
export class ParoleBoardReportPresenter implements Hydratable {
  // Covers only the report the profile opens on. A report that the PHI's
  // first edit creates loads later, without putting the page back into its
  // loading state.
  private loadState: HydrationState = { status: "needs hydration" };

  private readonly reportsForResidentSubscription?: CollectionDocumentSubscription<ParoleBoardReportsForResident>;

  // Keeps one subscription per report, so reading the active report doesn't
  // start a new listener each time.
  private reportSubscriptionsById = new Map<
    string,
    CollectionDocumentSubscription<ParoleBoardReport>
  >();

  // Keeps one subscription per submitted report to its snapshot documents.
  private snapshotSubscriptionsById = new Map<
    string,
    DocumentsByIdSubscription
  >();

  /**
   * @param firestoreStore - Reads and writes the resident's reports.
   * @param userStore - The signed-in user, for their feature variants and
   *   whether they can edit reports.
   * @param caseDetail - The case the profile shows.
   * @param reportAtlas - The Atlas data the report's sections resolve from,
   *   narrowed to what the profile shows.
   */
  constructor(
    private firestoreStore: FirestoreStore,
    private userStore: UserStore,
    private caseDetail: ParoleCase,
    private reportAtlas: ReportAtlasData,
  ) {
    // Building a subscription reads nothing. It starts listening once the
    // presenter hydrates or a section reads the report.
    if (caseDetail.recordId) {
      this.reportsForResidentSubscription =
        firestoreStore.buildParoleBoardReportsForResidentSubscription(
          caseDetail.recordId,
        );
    }

    makeAutoObservable<
      this,
      | "firestoreStore"
      | "userStore"
      | "caseDetail"
      | "reportAtlas"
      | "reportsForResidentSubscription"
      | "reportSubscriptionsById"
      | "snapshotSubscriptionsById"
      | "reportSubscription"
    >(this, {
      firestoreStore: false,
      userStore: false,
      caseDetail: false,
      reportAtlas: false,
      reportsForResidentSubscription: false,
      reportSubscriptionsById: false,
      snapshotSubscriptionsById: false,
      reportSubscription: false,
    });

    // Hydrating starts the listeners directly, so they stop when the page
    // stops watching this presenter, not only when a section stops reading
    // the report.
    onBecomeUnobserved(this, "hydrationState", () => this.stopListening());
  }

  get hydrationState(): HydrationState {
    return this.readsReports ? this.loadState : { status: "hydrated" };
  }

  /**
   * Loads the resident's parent report document, then the active report if
   * there is one, then the snapshots of the submitted report the profile
   * shows, if any. It never reads report data inside a MobX reaction, so the
   * listeners don't stop while they load. Once loaded, it moves a report in
   * progress to the docket's current hearing if the docket has moved it.
   */
  async hydrate(): Promise<void> {
    if (!this.readsReports || !this.reportsForResidentSubscription) return;
    if (isHydrated(this) || isHydrationInProgress(this)) return;

    this.loadState = { status: "loading" };
    try {
      await loadSubscription(this.reportsForResidentSubscription);
      const report = this.activeReportSubscription;
      if (report) await loadSubscription(report);
      const snapshots = this.submittedReportSnapshotsSubscription;
      if (snapshots) {
        await loadSubscription(snapshots);
        const error = this.submittedReportSnapshots?.error;
        if (error) throw error;
      }
      // A submitted report's own document has the date the banner shows. If
      // the document fails to load, the failure goes to Sentry and the report
      // still shows, without the date.
      const { submittedReportId } = this;
      if (submittedReportId && submittedReportId !== this.activeReportId) {
        const submittedReport = this.reportSubscription(submittedReportId);
        if (submittedReport) {
          await loadSubscription(submittedReport).catch((error) =>
            captureException(error),
          );
        }
      }
      runInAction(() => {
        this.loadState = { status: "hydrated" };
      });
      // Publishing writes the docket's current hearing too, so a failed sync
      // goes to Sentry without failing the page, and only leaves the report
      // in progress on the old date until then.
      this.syncReportHearing().catch((error) => captureException(error));
    } catch (e) {
      runInAction(() => {
        this.loadState = { status: "failed", error: castToError(e) };
      });
    }
  }

  /**
   * How the profile shows the report, or undefined when it shows no report,
   * only today's read-only profile. See "Who sees what" in the design doc.
   * A PHI whose report fails to load also gets today's profile, so nothing
   * edits a report the page couldn't read.
   */
  get mode(): ParoleBoardReportMode | undefined {
    if (!this.readsReports || this.reportFailedToLoad) return undefined;
    if (this.submittedReportId) return "READ";
    if (this.activeReportId) return "EDIT";
    // Nothing creates a report until the PHI's first edit, and a report
    // needs a docket hearing to belong to.
    return this.hearing ? "EDIT" : undefined;
  }

  /**
   * The report in progress, in edit mode. Undefined before the PHI's first
   * edit creates it, and in every other mode.
   */
  get report(): ParoleBoardReport | undefined {
    return this.mode === "EDIT"
      ? this.activeReportSubscription?.data
      : undefined;
  }

  /**
   * Every report section the profile shows, or undefined when it shows no
   * report.
   *
   * - In edit mode, each section is resolved from the Atlas data and the
   *   report in progress, so every section is there.
   * - In read mode, the sections are the submitted report's snapshots, as the
   *   PHI saw them when they submitted it. A section added to the app after
   *   the report was submitted is missing. The sections are undefined while
   *   the snapshots load.
   */
  get sections(): Partial<ResolvedReportSections> | undefined {
    if (this.mode === "EDIT") return this.liveSections;
    if (this.mode === "READ") return this.submittedReportSnapshots?.sections;
    return undefined;
  }

  /**
   * The required fields the report in progress is missing, in the order the
   * report shows them, or none outside edit mode. The review page marks each
   * one Missing, and Publish Report stays disabled until the list is empty.
   */
  get missingRequiredFields(): MissingRequiredField[] {
    if (this.mode !== "EDIT") return [];
    return missingRequiredFields(
      this.liveSections,
      this.report?.signature,
      this.reportAtlas.hasTaggableCaseNotes,
    );
  }

  /**
   * Whether the PHI can publish the report: it's in progress, their first
   * edit has created it, and it's signed with every required field filled
   * in.
   */
  get canPublish(): boolean {
    return (
      this.mode === "EDIT" &&
      this.report !== undefined &&
      this.missingRequiredFields.length === 0
    );
  }

  /**
   * Publishes the report in progress to commissioners, with a snapshot of
   * every section as the profile shows it, for the docket's current hearing.
   * The profile then shows the report read-only, from those snapshots, and
   * the report can't be edited again.
   *
   * @throws If there is no report in progress, or it isn't signed and
   *   complete.
   */
  async publish(): Promise<void> {
    const { recordId } = this.caseDetail;
    const reportId = this.activeReportId;
    const { report } = this;
    if (!this.canPublish || !recordId || !reportId || !report) {
      throw new Error("Trying to publish a PHI report that isn't ready");
    }
    await this.firestoreStore.publishParoleBoardReport(
      { recordId, reportId },
      // A resident whose docket hearing has gone keeps the report's own.
      this.hearing ?? report.hearing,
      reportSnapshots(this.liveSections),
    );
  }

  /**
   * Moves the report in progress to the docket's current hearing when the
   * docket has moved it, such as when a scheduled date replaces a hearing
   * due date, along with the parent document's latestReport. Otherwise both
   * keep the date the report was created with until it's published. It writes
   * only when the two differ, so opening a profile doesn't write on every
   * visit.
   */
  private async syncReportHearing(): Promise<void> {
    const { recordId } = this.caseDetail;
    const reportId = this.activeReportId;
    const { report, hearing } = this;
    if (!recordId || !reportId || !report || !hearing) return;
    if (
      report.hearing.hearingDate === hearing.hearingDate &&
      report.hearing.hearingType === hearing.hearingType
    ) {
      return;
    }
    await this.firestoreStore.updateParoleBoardReportHearing(
      { recordId, reportId },
      hearing,
    );
  }

  /**
   * When the PHI published the report the profile shows read-only, or
   * undefined in other modes and until the report's document loads.
   */
  get publishedAt(): Date | undefined {
    const reportId = this.mode === "READ" ? this.submittedReportId : undefined;
    const submittedAt = reportId
      ? this.reportSubscription(reportId)?.data?.submittedAt
      : undefined;
    if (!submittedAt) return undefined;
    // Firestore sends a Timestamp, and tests and offline fixtures a Date.
    return submittedAt instanceof Date ? submittedAt : submittedAt.toDate();
  }

  /**
   * The name the PHI signed the report with, for the report the profile shows
   * in either mode, or undefined until they sign it and while its document
   * loads.
   */
  get reportAuthor(): string | undefined {
    if (this.mode === "EDIT") return this.report?.signature?.name;
    const reportId = this.mode === "READ" ? this.submittedReportId : undefined;
    return reportId
      ? this.reportSubscription(reportId)?.data?.signature?.name
      : undefined;
  }

  /**
   * Whether the resident's PHI report failed to load, including the snapshots
   * of a submitted report. The profile then shows today's read-only sections
   * under a banner saying so.
   */
  get reportFailedToLoad(): boolean {
    return (
      hydrationFailure(this) !== undefined ||
      this.submittedReportSnapshots?.error !== undefined
    );
  }

  /**
   * Writes one section edit to the report in progress. The PHI's first edit
   * creates the report for the docket hearing, so every section writes
   * through here rather than calling FirestoreStore directly.
   *
   * @param write - Writes the edit to the report through a FirestoreStore
   *   writer, such as setParoleBoardReportFieldValue.
   */
  async editReport(
    write: (report: ParoleBoardReportRef) => Promise<void>,
  ): Promise<void> {
    const { recordId } = this.caseDetail;
    if (this.mode !== "EDIT" || !recordId) {
      throw new Error(
        "Trying to edit a PHI report the profile shows read-only",
      );
    }

    const reportId = this.activeReportId ?? (await this.createReport(recordId));
    // FirestoreStore skips report writes from impersonators and Recidiviz
    // users in production, and then creates no report.
    if (reportId === undefined) return;
    await write({ recordId, reportId });
  }

  /**
   * Removes a row from the report in progress. It starts the write right
   * away, so the removal holds even if the PHI reloads before the undo toast
   * closes, and returns at once with the write and a function that undoes it.
   *
   * - A row the PHI added, or one no longer in Atlas, loses its input, and
   *   undoing writes the input back as it was.
   * - A row still in Atlas gets the removed marker, which keeps any input the
   *   PHI entered on it, and undoing clears the marker.
   *
   * Firestore applies one client's writes in order, so an undo started
   * before the removal finishes still lands after it.
   *
   * @param section - The section's key in the report, such as "pastActions".
   * @param row - The resolved row to remove.
   * @returns done, which settles when the removal is saved, and undo.
   */
  removeRow<Section extends ParoleBoardReportSectionKey>(
    section: Section,
    row: Pick<ResolvedRow<unknown>, "id" | "status" | "label">,
  ): { done: Promise<void>; undo: () => Promise<void> } {
    if (row.status === "IN_ATLAS") {
      const reportRow = reportRowFor(row);
      const setRemoved = (removed: boolean) =>
        this.editReport((report) =>
          this.firestoreStore.setParoleBoardReportRowRemoved(
            report,
            section,
            reportRow,
            removed,
          ),
        );
      return { done: setRemoved(true), undo: () => setRemoved(false) };
    }

    const entry = this.report?.sections[section]?.rows?.[row.id] as
      | ParoleBoardReportRowEntry<Section>
      | undefined;
    // Another tab already removed the row, so there is nothing to remove or
    // to bring back.
    if (!entry) {
      return { done: Promise.resolve(), undo: () => Promise.resolve() };
    }
    return {
      done: this.editReport((report) =>
        this.firestoreStore.deleteParoleBoardReportRow(report, section, row.id),
      ),
      undo: () =>
        this.editReport((report) =>
          this.firestoreStore.restoreParoleBoardReportRow(
            report,
            section,
            row.id,
            entry,
          ),
        ),
    };
  }

  /**
   * Deletes a row and the PHI's input on it, with no undo, such as when the
   * PHI untags a case note. Unlike removeRow, it deletes a row still in Atlas
   * too, rather than marking it removed, for a section whose rows exist only
   * while the PHI has input on them.
   *
   * @param section - The section's key in the report, such as "caseNotes".
   * @param rowId - The row's id.
   */
  deleteRow<Section extends ParoleBoardReportSectionKey>(
    section: Section,
    rowId: string,
  ): Promise<void> {
    return this.editReport((report) =>
      this.firestoreStore.deleteParoleBoardReportRow(report, section, rowId),
    );
  }

  /**
   * Saves the PHI's value for a field that belongs to a section as a whole,
   * such as the Summary's text. A null value records that the PHI cleared the
   * field. Like every edit, the first one creates the report.
   *
   * @param section - The section's key in the report, such as "summary".
   * @param field - The field's name within the section.
   * @param value - The PHI's value, or null when they cleared the field.
   */
  setFieldValue<
    Section extends ParoleBoardReportSectionKey,
    Field extends ParoleBoardReportFieldName<Section>,
  >(
    section: Section,
    field: Field,
    value: ParoleBoardReportFieldValue<Section, Field>,
  ): Promise<void> {
    return this.editReport((report) =>
      this.firestoreStore.setParoleBoardReportFieldValue(
        report,
        section,
        field,
        value,
      ),
    );
  }

  /**
   * Saves the PHI's values for some of a row's fields in one write, such as
   * a row they just added or the fields they changed in the edit modal. A
   * null value records that the PHI cleared the field. Like every edit, the
   * first one creates the report.
   *
   * @param section - The section's key in the report, such as
   *   "personalHistory".
   * @param row - The row's id and source, and its Atlas label for a row from
   *   Atlas.
   * @param values - The values to save, keyed by field name.
   */
  setRowValues<Section extends ParoleBoardReportSectionKey>(
    section: Section,
    row: ParoleBoardReportRow,
    values: ParoleBoardReportRowValues<Section>,
  ): Promise<void> {
    return this.editReport((report) =>
      this.firestoreStore.setParoleBoardReportRowValues(
        report,
        section,
        row,
        values,
      ),
    );
  }

  /**
   * Saves the provided signature name & title as well as signedBy and signedAt fields on
   * the report in one write. Like every edit, the first one creates the report.
   *
   * @param name - The name to sign the report with
   * @param title - The title to sign the report with
   */
  setSignature(name: string, title: string): Promise<void> {
    return this.editReport((report) => {
      return this.firestoreStore.setParoleBoardReportSignature(
        report,
        name,
        title,
      );
    });
  }

  /**
   * Reverts correctable fields on one row, such as an instant offense's
   * sentencing date, to their Atlas values by deleting the PHI's, in one
   * write. Unlike saving null, which records that the PHI cleared a field,
   * this shows Atlas's value again.
   *
   * @param section - The section's key in the report, such as
   *   "offenseInformation".
   * @param rowId - The row's Atlas id.
   * @param fields - The fields' names within the row. Most reverts name one,
   *   but reverting a program's date can take the status saved with it too.
   */
  revertRowValue<Section extends ParoleBoardReportSectionKey>(
    section: Section,
    rowId: string,
    ...fields: Array<ParoleBoardReportRowFieldName<Section>>
  ): Promise<void> {
    return this.editReport((report) =>
      this.firestoreStore.revertParoleBoardReportRowValue(
        report,
        section,
        rowId,
        ...fields,
      ),
    );
  }

  /**
   * Whether this user reads the resident's reports: a PHI with the feature
   * variant on, for a case with a record id. Commissioners can't read a report
   * until it's submitted, so they read nothing until submitting exists.
   */
  private get readsReports(): boolean {
    return (
      this.reportsForResidentSubscription !== undefined &&
      !!this.userStore.activeFeatureVariants.usIdParoleBoardReports &&
      this.userStore.canEditParoleBoardReports
    );
  }

  private get reportsForResident(): ParoleBoardReportsForResident | undefined {
    return this.readsReports
      ? this.reportsForResidentSubscription?.data
      : undefined;
  }

  private get activeReportId(): string | undefined {
    return this.reportsForResident?.activeReportId ?? undefined;
  }

  private get activeReportSubscription():
    | CollectionDocumentSubscription<ParoleBoardReport>
    | undefined {
    const reportId = this.activeReportId;
    return reportId ? this.reportSubscription(reportId) : undefined;
  }

  /**
   * Returns the subscription to one of the resident's reports, building it
   * the first time and reusing it after that.
   *
   * @param reportId - The report's id.
   */
  private reportSubscription(
    reportId: string,
  ): CollectionDocumentSubscription<ParoleBoardReport> | undefined {
    const { recordId } = this.caseDetail;
    if (!recordId) return undefined;

    let subscription = this.reportSubscriptionsById.get(reportId);
    if (!subscription) {
      subscription = this.firestoreStore.buildParoleBoardReportSubscription({
        recordId,
        reportId,
      });
      if (subscription)
        this.reportSubscriptionsById.set(reportId, subscription);
    }
    return subscription;
  }

  /**
   * Every section resolved from the Atlas data and the report in progress,
   * as edit mode shows them and as publishing snapshots them.
   */
  private get liveSections(): ResolvedReportSections {
    return resolveReportSections(this.reportAtlas, this.report?.sections);
  }

  /**
   * The submitted report the profile shows read-only, if any. That's the
   * active report once it's submitted, before its parent document catches up,
   * and otherwise the latest report when it's submitted for the docket
   * hearing.
   */
  private get submittedReportId(): string | undefined {
    // Submitting a report clears activeReportId in the same batch, but the
    // report and its parent document can load a moment apart.
    const activeStatus = this.activeReportSubscription?.data?.status;
    if (activeStatus !== undefined && activeStatus !== "IN_PROGRESS") {
      return this.activeReportId;
    }
    if (this.activeReportId || !this.hasSubmittedReportForHearing) {
      return undefined;
    }
    return this.reportsForResident?.latestReport?.reportId;
  }

  private get submittedReportSnapshotsSubscription():
    | DocumentsByIdSubscription
    | undefined {
    const { recordId } = this.caseDetail;
    const reportId = this.submittedReportId;
    if (!recordId || !reportId) return undefined;

    let subscription = this.snapshotSubscriptionsById.get(reportId);
    if (!subscription) {
      subscription =
        this.firestoreStore.buildParoleBoardReportSnapshotsSubscription({
          recordId,
          reportId,
        });
      this.snapshotSubscriptionsById.set(reportId, subscription);
    }
    return subscription;
  }

  /**
   * The sections read from the submitted report's snapshots, or the error
   * that kept them from being read. Undefined when the profile shows no
   * submitted report, and while the snapshots load. A submitted report always
   * has a manifest, so a report with no snapshots fails too.
   */
  private get submittedReportSnapshots():
    | { sections: Partial<ResolvedReportSections>; error?: never }
    | { sections?: never; error: Error }
    | undefined {
    const subscription = this.submittedReportSnapshotsSubscription;
    if (!subscription) return undefined;
    const failure = hydrationFailure(subscription);
    if (failure) return { error: failure };
    const documents = subscription.data;
    if (!documents) return undefined;
    try {
      return {
        sections: sectionsFromSnapshots(
          documents[PAROLE_BOARD_REPORT_SNAPSHOT_MANIFEST_ID],
          documents,
        ),
      };
    } catch (e) {
      return { error: castToError(e) };
    }
  }

  /**
   * Whether the resident's latest report is submitted and the docket shows no
   * later hearing. The profile then shows that report, rather than an empty
   * one for the next hearing.
   */
  private get hasSubmittedReportForHearing(): boolean {
    const latestReport = this.reportsForResident?.latestReport;
    if (!latestReport || latestReport.status === "IN_PROGRESS") return false;
    const hearingDate = this.hearing?.hearingDate;
    return hearingDate === undefined || hearingDate <= latestReport.hearingDate;
  }

  /**
   * The docket hearing that a new report belongs to, or undefined when the
   * resident has none. The type is left out when the profile has none to
   * show, which happens when the docket date is a hearing due date.
   */
  private get hearing(): ParoleBoardReport["hearing"] | undefined {
    const { hearingDate, hearingType } = this.caseDetail;
    if (!hearingDate) return undefined;
    return {
      hearingDate,
      ...(hearingType !== PAROLE_UNKNOWN_TEXT && { hearingType }),
    };
  }

  private stopListening(): void {
    this.reportsForResidentSubscription?.unsubscribe();
    this.reportSubscriptionsById.forEach((subscription) =>
      subscription.unsubscribe(),
    );
    this.snapshotSubscriptionsById.forEach((subscription) =>
      subscription.unsubscribe(),
    );
  }

  private createReport(recordId: string): Promise<string | undefined> {
    const { hearing } = this;
    if (!hearing) {
      throw new Error(
        "Trying to start a PHI report for a resident with no docket hearing",
      );
    }
    return this.firestoreStore.getOrCreateActiveParoleBoardReport(
      recordId,
      this.caseDetail.pseudonymizedId,
      hearing,
    );
  }
}
