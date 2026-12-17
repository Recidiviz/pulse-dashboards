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

/* eslint-disable no-console */

import { BulkWriter, Firestore, Timestamp } from "@google-cloud/firestore";
import { subDays } from "date-fns";
import { mapValues } from "lodash";

import {
  FixtureMapping,
  incarcerationStaffFixtures,
  ParsedRecord,
  supervisionStaffFixtures,
  usMiAddInPersonSecurityClassificationCommitteeReviewV2Fixtures,
  usMiAnnualClassificationReview2026PolicyFixtures,
  usMiCustodyLevelDowngrade2026PolicyFixtures,
  usMiCustodyLevelDowngradeFixtures,
  usMiSecurityClassificationCommitteeReviewV2Fixtures,
  usMiSpecialCustodyLevelUpgrade2026PolicyFixtures,
  usMiWardenInPersonSecurityClassificationCommitteeReviewV2Fixtures,
  usNcCreditReductionReviewFixtures,
  usNeGoodTimeRestorationFixtures,
  usPaSpecialCircumstancesSupervisionFixtures,
} from "~datatypes";
import {
  FIRESTORE_GENERAL_COLLECTION_MAP,
  FirestoreCollectionKey,
} from "~firestore-config";

import { mockOpportunityConfigs } from "../src/core/__tests__/testUtils";
import { MilestonesMessage } from "../src/FirestoreStore/types";
import { PartialRecord } from "../src/utils/typeUtils";
import {
  UsIaEarlyDischargeChargeEntry,
  UsIaEarlyDischargeOfficerDetails,
} from "../src/WorkflowsStore/Opportunity/UsIa/UsIaEarlyDischargeOpportunity/types";
import { getMonthYearFromDate } from "../src/WorkflowsStore/utils";
import { deleteCollection } from "./firestoreUtils";
import { clientsData } from "./fixtures/clients";
import { clientUpdatesV2Data } from "./fixtures/clientUpdatesV2";
import { earnedDischargeReferralsFixture } from "./fixtures/earnedDischargeReferrals";
import { locationsData } from "./fixtures/locations";
import { LSUReferralsFixture } from "./fixtures/LSUReferrals";
import { FixtureOpportunityType } from "./fixtures/opportunities";
import { paroleBoardReportsFixture } from "./fixtures/paroleBoardReports";
import { residentsData } from "./fixtures/residents";
import { usTnSupervisionLevelDowngradeReferrals } from "./fixtures/supervisionLevelDowngradeReferrals";
import { usArInstitutionalWorkerStatusReferrals } from "./fixtures/usArInstitutionalWorkerStatusReferrals";
import { usAzReleaseToDTPReferrals } from "./fixtures/usAzReleaseToDTPReferrals";
import { usAzReleaseToTPRReferrals } from "./fixtures/usAzReleaseToTPRReferrals";
import { usCaSupervisionLevelDowngradeReferrals } from "./fixtures/usCaSupervisionLevelDowngradeReferrals";
import { userUpdatesData } from "./fixtures/userUpdates";
import { usIaEarlyDischargeReferralsFixture } from "./fixtures/usIaEarlyDischargeReferrals";
import { usIaSupervisionLevelDowngradeReferralsFixture } from "./fixtures/usIaSupervisionLevelDowngradeReferrals";
import { usIdCRCResidentWorkerReferrals } from "./fixtures/UsIdCRCResidentWorkerReferrals";
import { usIdCRCWorkReleaseReferrals } from "./fixtures/UsIdCRCWorkReleaseReferrals";
import { usIdCustodyLevelDowngradeReferrals } from "./fixtures/usIdCustodyLevelDowngradeReferrals";
import { usIdExpandedCRCReferrals } from "./fixtures/UsIdExpandedCRCReferrals";
import { usIdOverdueFaceToFaceContactReferralsFixture } from "./fixtures/usIdOverdueFaceToFaceContactReferrals";
import { usIdPastFtrdFixture } from "./fixtures/UsIdPastFtrdReferrals";
import { usIdSupervisionLevelDowngradeReferrals } from "./fixtures/usIdSupervisionLevelDowngradeReferrals";
import { usIdSupervisionTasksV2Data } from "./fixtures/usIdSupervisionTasksV2";
import { UsMiClassificationReviewReferralsFixture } from "./fixtures/usMiClassificationReviewReferrals";
import { usMiEarlyDischargeReferralsFixture } from "./fixtures/usMiEarlyDischargeReferrals";
import { usMiMinimumTelephoneReportingReferralsFixture } from "./fixtures/usMiMinimumTelephoneReportingReferrals";
import { usMiPastFTRDReferralsFixture } from "./fixtures/usMiPastFTRDReferrals";
import { usMiSupervisionLevelDowngradeReferrals } from "./fixtures/usMiSupervisionLevelDowngradeReferrals";
import { usMoOutsideClearanceReferrals } from "./fixtures/usMoOutsideClearanceReferrals";
import { usMoOverdueRestrictiveHousingInitialHearingReferrals } from "./fixtures/usMoOverdueRestrictiveHousingInitialHearingReferrals";
import { usMoOverdueRestrictiveHousingReleaseReferrals } from "./fixtures/usMoOverdueRestrictiveHousingReleaseReferrals";
import { usMoOverdueRestrictiveHousingReviewHearingReferrals } from "./fixtures/usMoOverdueRestrictiveHousingReviewHearingReferrals";
import { usMoWorkReleaseReferrals } from "./fixtures/usMoWorkReleaseReferrals";
import { usNdEarlyTerminationFixture } from "./fixtures/usNdEarlyTerminationReferrals";
import { usNdTransferToMinFacilityReferrals } from "./fixtures/usNdTransferToMinFacilityReferrals";
import { usNeConditionalLowRiskOverrideReferrals } from "./fixtures/usNeConditionalLowRiskOverrideReferrals";
import { usNeOverrideModerateToLowReferrals } from "./fixtures/usNeOverrideModerateToLowReferrals";
import { usNeSupervisionTasksData } from "./fixtures/usNeSupervisionTasks";
import { usOrEarnedDischargeSentenceReferrals } from "./fixtures/usOrEarnedDischargeSentenceReferrals";
import { usPaAdminSupervisionReferrals } from "./fixtures/usPaAdminSupervisionReferrals";
import { usPaSpecialCircumstancesSupervisionReferrals } from "./fixtures/usPaSpecialCircumstancesReferrals";
import { usTnCompliantReporting2025PolicyReferrals } from "./fixtures/usTnCompliantReporting2025PolicyReferrals";
import { usTnExpirationFixture } from "./fixtures/usTnExpirationReferrals";
import { usTnSuspensionOfDirectSupervisionFixture } from "./fixtures/UsTnSuspensionOfDirectSupervisionReferrals";
import { usTxAnnualReportStatusReferralsFixture } from "./fixtures/UsTxAnnualReportStatusReferrals";
import { usTxAnnualReportStatusV2ReferralsFixture } from "./fixtures/UsTxAnnualReportStatusV2Referrals";
import { usTxEarlyReleaseFromSupervisionReferralsFixture } from "./fixtures/UsTxEarlyReleaseFromSupervisionReferrals";
import { usTxEarlyReleaseFromSupervisionV2ReferralsFixture } from "./fixtures/UsTxEarlyReleaseFromSupervisionV2Referrals";
import { usTxRemovalFromElectronicMonitoringReferralsFixture } from "./fixtures/UsTxRemovalFromElectronicMonitoringReferrals";
import { usTxSupervisionTasksData } from "./fixtures/usTxSupervisionTasks";
import { usUtEarlyTerminationReferrals } from "./fixtures/usUtEarlyTerminationReferrals";
import { FirestoreFixture, fixtureFromParsedRecords } from "./fixtures/utils";

const { FIREBASE_PROJECT, FIREBASE_CREDENTIAL_JSON } = process.env;

const fsSettings: FirebaseFirestore.Settings = FIREBASE_CREDENTIAL_JSON
  ? {
      projectId: FIREBASE_PROJECT,
      credentials: JSON.parse(FIREBASE_CREDENTIAL_JSON),
      ignoreUndefinedProperties: true,
    }
  : {
      projectId: "demo-dev",
      host: "localhost:8080",
      credentials: {},
      ssl: false,
      keyFilename: "",
      ignoreUndefinedProperties: true,
    };

console.log(
  FIREBASE_CREDENTIAL_JSON
    ? `Connecting to Firestore project: ${FIREBASE_PROJECT}`
    : `Connecting to local Firestore emulator at localhost:8080`,
);

const db = new Firestore(fsSettings);

const OPPORTUNITIES_MAP = Object.fromEntries(
  Object.entries(mockOpportunityConfigs).map(([k, { firestoreCollection }]) => [
    `${k}Referrals`,
    firestoreCollection,
  ]),
) as Record<`${FixtureOpportunityType}Referrals`, string>;

type Logger = {
  (...data: any[]): void;
};

const GENERAL_FIXTURES_TO_LOAD: Partial<
  Record<FirestoreCollectionKey["key"] & string, FirestoreFixture<any>>
> = {
  ...mapValues<Record<string, ParsedRecord[]>, FirestoreFixture<ParsedRecord>>(
    {
      incarcerationStaff: incarcerationStaffFixtures,
      supervisionStaff: supervisionStaffFixtures,
    },
    (fixtures) =>
      fixtureFromParsedRecords<ParsedRecord>("staffExternalId", fixtures),
  ),
  clients: clientsData,
  residents: {
    idFunc: residentsData.idFunc,
    data: [...residentsData.data],
  },
  locations: locationsData,
  userUpdates: userUpdatesData,
  usIdSupervisionTasksV2: usIdSupervisionTasksV2Data,
  usTxSupervisionTasks: usTxSupervisionTasksData,
  usNeSupervisionTasks: usNeSupervisionTasksData,
} as const;

const OPPORTUNITY_FIXTURES_TO_LOAD: PartialRecord<
  keyof typeof OPPORTUNITIES_MAP,
  FirestoreFixture<any>
> = {
  ...mapValues<Record<string, FixtureMapping>, FirestoreFixture<ParsedRecord>>(
    {
      usMiCustodyLevelDowngradeReferrals: usMiCustodyLevelDowngradeFixtures,
      usMiCustodyLevelDowngrade2026PolicyReferrals:
        usMiCustodyLevelDowngrade2026PolicyFixtures,
      usMiSpecialCustodyLevelUpgrade2026PolicyReferrals:
        usMiSpecialCustodyLevelUpgrade2026PolicyFixtures,
      usMiAnnualClassificationReview2026PolicyReferrals:
        usMiAnnualClassificationReview2026PolicyFixtures,
      usMiSecurityClassificationCommitteeReviewV2Referrals:
        usMiSecurityClassificationCommitteeReviewV2Fixtures,
      usMiWardenInPersonSecurityClassificationCommitteeReviewV2Referrals:
        usMiWardenInPersonSecurityClassificationCommitteeReviewV2Fixtures,
      usMiAddInPersonSecurityClassificationCommitteeReviewV2Referrals:
        usMiAddInPersonSecurityClassificationCommitteeReviewV2Fixtures,
      usPaSpecialCircumstancesSupervisionReferrals:
        usPaSpecialCircumstancesSupervisionFixtures,
      usNeGoodTimeRestorationReferrals: usNeGoodTimeRestorationFixtures,
      usNcCreditReductionReviewReferrals: usNcCreditReductionReviewFixtures,
    },
    (fixtures) => fixtureFromParsedRecords("externalId", fixtures),
  ),
  earlyTerminationReferrals: usNdEarlyTerminationFixture,
  pastFTRDReferrals: usIdPastFtrdFixture,
  earnedDischargeReferrals: earnedDischargeReferralsFixture,
  LSUReferrals: LSUReferralsFixture,
  supervisionLevelDowngradeReferrals: usTnSupervisionLevelDowngradeReferrals,
  usArInstitutionalWorkerStatusReferrals,
  usAzReleaseToTPRReferrals,
  usAzReleaseToDTPReferrals,
  usCaSupervisionLevelDowngradeReferrals,
  usMoOverdueRestrictiveHousingReleaseReferrals,
  usIdSupervisionLevelDowngradeReferrals,
  usIdCRCResidentWorkerReferrals,
  usIdCRCWorkReleaseReferrals,
  usIdExpandedCRCReferrals,
  usIdCustodyLevelDowngradeReferrals,
  usIdOverdueFaceToFaceContactReferrals:
    usIdOverdueFaceToFaceContactReferralsFixture,
  usMiEarlyDischargeReferrals: usMiEarlyDischargeReferralsFixture,
  usMiClassificationReviewReferrals: UsMiClassificationReviewReferralsFixture,
  usMiMinimumTelephoneReportingReferrals:
    usMiMinimumTelephoneReportingReferralsFixture,
  usMiSupervisionLevelDowngradeReferrals,
  usMiPastFTRDReferrals: usMiPastFTRDReferralsFixture,
  usOrEarnedDischargeSentenceReferrals,
  usPaAdminSupervisionReferrals,
  usPaSpecialCircumstancesSupervisionReferrals,
  usTnCompliantReporting2025PolicyReferrals:
    usTnCompliantReporting2025PolicyReferrals,
  usTnExpirationReferrals: usTnExpirationFixture,
  usTnSuspensionOfDirectSupervisionReferrals:
    usTnSuspensionOfDirectSupervisionFixture,
  usMoOverdueRestrictiveHousingInitialHearingReferrals,
  usMoOverdueRestrictiveHousingReviewHearingReferrals,
  usUtEarlyTerminationReferrals,
  usIaEarlyDischargeReferrals: usIaEarlyDischargeReferralsFixture,
  usIaCompleteSupervisionLevelDowngradeReferrals:
    usIaSupervisionLevelDowngradeReferralsFixture,
  usNdTransferToMinFacilityReferrals,
  usMoOutsideClearanceReferrals,
  usMoWorkReleaseReferrals,
  usNeConditionalLowRiskOverrideReferrals,
  usNeOverrideModerateToLowReferrals,
  usTxAnnualReportStatusV2Referrals: usTxAnnualReportStatusV2ReferralsFixture,
  usTxEarlyReleaseFromSupervisionV2Referrals:
    usTxEarlyReleaseFromSupervisionV2ReferralsFixture,
  usTxAnnualReportStatusReferrals: usTxAnnualReportStatusReferralsFixture,
  usTxEarlyReleaseFromSupervisionReferrals:
    usTxEarlyReleaseFromSupervisionReferralsFixture,
  usTxRemovalFromElectronicMonitoringReferrals:
    usTxRemovalFromElectronicMonitoringReferralsFixture,
} as const;

const FIXTURES_TO_LOAD = [
  ...Object.entries(GENERAL_FIXTURES_TO_LOAD).map(
    ([k, v]) =>
      [{ key: k }, v, undefined] as [
        FirestoreCollectionKey,
        FirestoreFixture<any>,
        string | undefined,
      ],
  ),
  ...Object.entries(OPPORTUNITY_FIXTURES_TO_LOAD).map(
    ([k, v]) =>
      [
        {
          raw: OPPORTUNITIES_MAP[
            k as keyof typeof OPPORTUNITY_FIXTURES_TO_LOAD
          ],
        },
        v,
        // In production the BQ ETL stamps `opportunity_type` onto every
        // opportunity record, which is what lets many source collections feed
        // one Typesense collection and what makes a document id unique across
        // types. The fixtures predate that, so stamp it here — without it a
        // person's two opportunities compose the SAME id and silently collide.
        k.replace(/Referrals$/, ""),
      ] as [FirestoreCollectionKey, FirestoreFixture<any>, string],
  ),
];

// If we're writing to the real firestore, don't clobber the real data
const collectionPrefix = FIREBASE_CREDENTIAL_JSON ? "DEMO" : null;

function generateCollectionName(c: FirestoreCollectionKey) {
  const collectionName = c.key
    ? FIRESTORE_GENERAL_COLLECTION_MAP[c.key]
    : c.raw;
  return collectionPrefix
    ? `${collectionPrefix}_${collectionName}`
    : collectionName;
}

export async function loadFixtures(logger: Logger): Promise<void> {
  for await (const [coll, fixtureData, opportunityType] of FIXTURES_TO_LOAD) {
    const collName = generateCollectionName(coll);
    logger(`wiping existing ${collName} data ...`);
    await deleteCollection(db, collName);

    logger(`loading new ${collName} data...`);
    const bulkWriter = db.bulkWriter();
    if (!fixtureData) throw new Error(`No fixture data for ${collName}`);
    // Iterate through each record
    fixtureData.data.forEach((record: any) => {
      const docId = fixtureData.docIdFunc
        ? fixtureData.docIdFunc(record)
        : `${record.stateCode.toLowerCase()}_${fixtureData.idFunc(record)}`;
      bulkWriter.create(
        db.collection(collName).doc(docId),
        opportunityType ? { ...record, opportunityType } : record,
      );
    });

    bulkWriter
      .close()
      .then(() => logger(`new ${collName} data loaded successfully`));
  }
}

async function loadClientUpdatesV2(logger: Logger): Promise<void> {
  logger(`wiping existing clientUpdatesV2 data ...`);
  await deleteCollection(
    db,
    generateCollectionName({ key: "clientUpdatesV2" }),
  );

  const { milestonesMessages } = clientUpdatesV2Data;

  logger(`loading new milestonesMessages update data...`);
  const bulkWriter = db.bulkWriter();

  milestonesMessages.forEach(
    (record: MilestonesMessage & { externalId: string }) => {
      const { externalId } = record;
      bulkWriter.set(
        db
          .collection(generateCollectionName({ key: "clientUpdatesV2" }))
          .doc(externalId)
          .collection(FIRESTORE_GENERAL_COLLECTION_MAP.milestonesMessages)
          .doc(getMonthYearFromDate(new Date())),
        record,
      );
    },
  );
  bulkWriter
    .close()
    .then(() => logger(`new milestonesMessages data loaded successfully`));
}

function opportunityUpdateDocRef({
  recordId,
  opportunityType,
}: {
  recordId: string;
  opportunityType: string;
}) {
  return db
    .collection(generateCollectionName({ key: "clientUpdatesV2" }))
    .doc(recordId)
    .collection(FIRESTORE_GENERAL_COLLECTION_MAP.clientOpportunityUpdates)
    .doc(opportunityType);
}

function writeUsNeGoodTimeRestorationUpdates(bulkWriter: BulkWriter): void {
  const submittedUpdates: Array<{
    recordId: string;
    opportunityType: string;
    stateCode: string;
    submittedDaysAgo: number;
  }> = [
    {
      recordId: "us_ne_RES001",
      opportunityType: "usNeGoodTimeRestoration",
      stateCode: "US_NE",
      submittedDaysAgo: 30,
    },
    {
      recordId: "us_ne_RES003",
      opportunityType: "usNeGoodTimeRestoration",
      stateCode: "US_NE",
      submittedDaysAgo: 21,
    },
    {
      recordId: "us_ne_RES002",
      opportunityType: "usNeGoodTimeRestoration",
      stateCode: "US_NE",
      submittedDaysAgo: 3,
    },
  ];

  const staleLastViewedUpdates: Array<{
    recordId: string;
    opportunityType: string;
    stateCode: string;
    lastViewedDaysAgo: number;
  }> = [
    {
      recordId: "us_ne_RES004",
      opportunityType: "usNeGoodTimeRestoration",
      stateCode: "US_NE",
      lastViewedDaysAgo: 40,
    },
  ];

  for (const update of submittedUpdates) {
    const docRef = opportunityUpdateDocRef(update);
    bulkWriter.set(docRef, {
      submitted: {
        date: Timestamp.fromDate(subDays(new Date(), update.submittedDaysAgo)),
        by: "staff@recidiviz.org",
      },
      stateCode: update.stateCode,
    });
  }

  for (const update of staleLastViewedUpdates) {
    const docRef = opportunityUpdateDocRef(update);
    bulkWriter.set(docRef, {
      lastViewed: {
        date: Timestamp.fromDate(subDays(new Date(), update.lastViewedDaysAgo)),
        by: "staff@recidiviz.org",
      },
      stateCode: update.stateCode,
    });
  }
}

function writeUsTxArsErsReviewUpdates(bulkWriter: BulkWriter): void {
  /**
   * TX records sitting in the supervisor approval flow.
   */
  const approvalFlowUpdates: Array<{
    recordId: string;
    opportunityType: string;
    stateCode: string;
    requestedDaysAgo: number;
    supervisorApprovedDaysAgo?: number;
  }> = [
    {
      recordId: "us_tx_013",
      opportunityType: "usTxEarlyReleaseFromSupervisionV2",
      stateCode: "US_TX",
      requestedDaysAgo: 5,
    },
    {
      recordId: "us_tx_014",
      opportunityType: "usTxEarlyReleaseFromSupervisionV2",
      stateCode: "US_TX",
      requestedDaysAgo: 10,
      supervisorApprovedDaysAgo: 2,
    },
  ];

  /**
   * TX records that supervisors reviewed and sent up the approval chain, so
   * they appear in each of those supervisors' Submitted for Review tabs.
   * approvalChain starts with the officer's request; each later entry approved
   * the previous one, and the last entry sent the record to currentReviewerId.
   */
  const pastReviewUpdates: Array<{
    recordId: string;
    opportunityType: string;
    stateCode: string;
    approvalChain: Array<{
      stableStaffExternalId: string;
      name: string;
      daysAgo: number;
    }>;
    currentReviewerId: string;
  }> = [
    {
      recordId: "us_tx_015",
      opportunityType: "usTxAnnualReportStatusV2",
      stateCode: "US_TX",
      approvalChain: [
        {
          stableStaffExternalId: "STABLE_OFFICER1",
          name: "Link Linkus",
          daysAgo: 12,
        },
        {
          stableStaffExternalId: "STABLE_agonzalez123",
          name: "Alejandro Gonzalez",
          daysAgo: 9,
        },
      ],
      currentReviewerId: "STABLE_dlee456",
    },
    {
      recordId: "us_tx_016",
      opportunityType: "usTxAnnualReportStatusV2",
      stateCode: "US_TX",
      approvalChain: [
        {
          stableStaffExternalId: "STABLE_OFFICER2",
          name: "Arthur Jones",
          daysAgo: 7,
        },
        {
          stableStaffExternalId: "STABLE_agonzalez123",
          name: "Alejandro Gonzalez",
          daysAgo: 4,
        },
      ],
      currentReviewerId: "STABLE_rsmith789",
    },
    {
      recordId: "us_tx_009",
      opportunityType: "usTxEarlyReleaseFromSupervisionV2",
      stateCode: "US_TX",
      approvalChain: [
        {
          stableStaffExternalId: "STABLE_OFFICER4",
          name: "Stephanie Smith",
          daysAgo: 20,
        },
        {
          stableStaffExternalId: "STABLE_agonzalez123",
          name: "Alejandro Gonzalez",
          daysAgo: 16,
        },
        {
          stableStaffExternalId: "STABLE_dlee456",
          name: "David Lee",
          daysAgo: 11,
        },
      ],
      currentReviewerId: "STABLE_rsmith789",
    },
  ];

  for (const update of approvalFlowUpdates) {
    const docRef = opportunityUpdateDocRef(update);
    bulkWriter.set(docRef, {
      actionHistory: [
        {
          type: "APPROVAL",
          date: Timestamp.fromDate(
            subDays(new Date(), update.requestedDaysAgo),
          ),
          by: "officer@recidiviz.org",
          isStale: false,
          ...(update.supervisorApprovedDaysAgo !== undefined && {
            supervisorResponse: {
              type: "APPROVAL",
              date: Timestamp.fromDate(
                subDays(new Date(), update.supervisorApprovedDaysAgo),
              ),
              by: "supervisor@recidiviz.org",
            },
          }),
        },
      ],
      stateCode: update.stateCode,
    });
  }

  for (const update of pastReviewUpdates) {
    const docRef = opportunityUpdateDocRef(update);
    const actionHistory = update.approvalChain.map((approval, i) => {
      const nextApproval = update.approvalChain[i + 1];
      return {
        type: "APPROVAL",
        date: Timestamp.fromDate(subDays(new Date(), approval.daysAgo)),
        by: approval.name,
        updateById: approval.stableStaffExternalId,
        reviewerId:
          nextApproval?.stableStaffExternalId ?? update.currentReviewerId,
        isStale: false,
        ...(nextApproval && {
          supervisorResponse: {
            type: "APPROVAL",
            date: Timestamp.fromDate(subDays(new Date(), nextApproval.daysAgo)),
            by: nextApproval.name,
            updateById: nextApproval.stableStaffExternalId,
          },
        }),
      };
    });
    bulkWriter.set(docRef, {
      actionHistory,
      currentReviewerId: update.currentReviewerId,
      allUniqueReviewerIds: update.approvalChain.map(
        (approval) => approval.stableStaffExternalId,
      ),
      stateCode: update.stateCode,
    });
  }
}

// The app's charge entry with admin SDK timestamps, which the fixture writer uses.
type UsIaEarlyDischargeFixtureCharge = Omit<
  UsIaEarlyDischargeChargeEntry,
  "submittedForApproval" | "revisionsRequested" | "approved" | "__loadedAt"
> & {
  submittedForApproval?: {
    by: string;
    date: Timestamp;
    officerDetails: UsIaEarlyDischargeOfficerDetails;
  };
  approved?: {
    by: string;
    date: Timestamp;
    supervisorDetails: UsIaEarlyDischargeOfficerDetails;
  };
  revisionsRequested?: {
    by: string;
    date: Timestamp;
    supervisorDetails: UsIaEarlyDischargeOfficerDetails;
    note: string;
  };
  __loadedAt?: Timestamp;
};

/**
 * Puts Iowa early discharge clients at each submission status. Jennifer Dough
 * has SCOTT with an older failed charge, a later accepted one and an eligible
 * one, and LINN failed; Harry Ford is sent back; Molly Henderson is with the
 * supervisor; Dana Whitfield has WOODBURY in ICON, POLK accepted, and LINN
 * with two failed charges beside a new eligible one. Each sent jurisdiction
 * gets the narrative it was sent with.
 */
function writeUsIaEarlyDischargeUpdates(bulkWriter: BulkWriter): void {
  // One "now" so charges sent in the same report get the same time, as the
  // backend writes them.
  const now = new Date();
  const daysAgo = (days: number) => Timestamp.fromDate(subDays(now, days));
  const officerLog = (days: number) => ({
    by: "officer@recidiviz.org",
    date: daysAgo(days),
    officerDetails: {
      externalId: "OFFICER-001",
      name: "Sam Officer",
      title: "Probation Officer",
    },
  });
  const supervisorLog = (days: number) => ({
    by: "supervisor@recidiviz.org",
    date: daysAgo(days),
    supervisorDetails: {
      externalId: "SUPERVISOR-001",
      name: "Jo Supervisor",
      title: "District Supervisor",
    },
  });
  // An approval shares its charge's __loadedAt day, since the backend writes
  // the status as soon as the approval reaches it.
  const approvalLog = supervisorLog;
  const revisionsLog = (days: number, note: string) => ({
    ...supervisorLog(days),
    note,
  });
  const sentBackNote =
    "Please add the restitution balance and the date treatment was completed.";

  const clients: Array<{
    recordId: string;
    charges: Record<string, UsIaEarlyDischargeFixtureCharge>;
    narratives: Record<string, string>;
  }> = [
    {
      recordId: "us_ia_002",
      charges: {
        "CHARGE-003": {
          iconSubmissionStatus: "SUCCESS",
          submittedForApproval: officerLog(10),
          approved: approvalLog(8),
          __loadedAt: daysAgo(8),
        },
        "CHARGE-008": {
          iconSubmissionStatus: "FAILURE",
          submittedForApproval: officerLog(20),
          errorMessage: "ATG: charge not found",
          approved: approvalLog(19),
          __loadedAt: daysAgo(19),
        },
        "CHARGE-006": {
          iconSubmissionStatus: "FAILURE",
          submittedForApproval: officerLog(10),
          errorMessage: "ATG: offender record locked",
          approved: approvalLog(9),
          __loadedAt: daysAgo(9),
        },
      },
      narratives: {
        "narrative-SCOTT":
          "Completed all court-ordered programming and has no outstanding obligations in Scott County. Recommend discharge.",
        "narrative-LINN":
          "Restitution paid in full. No violations during the supervision period. Recommend discharge.",
      },
    },
    {
      recordId: "us_ia_003",
      charges: {
        "CHARGE-004": {
          iconSubmissionStatus: "REVISIONS_REQUESTED",
          submittedForApproval: officerLog(6),
          revisionsRequested: revisionsLog(4, sentBackNote),
        },
        "CHARGE-007": {
          iconSubmissionStatus: "REVISIONS_REQUESTED",
          submittedForApproval: officerLog(6),
          revisionsRequested: revisionsLog(4, sentBackNote),
        },
      },
      narratives: {
        "narrative-BLACK HAWK":
          "Has complied with all reporting requirements and completed treatment. Restitution is being paid.",
      },
    },
    {
      recordId: "us_ia_004",
      charges: {
        "CHARGE-001": {
          iconSubmissionStatus: "SUPERVISOR_REVIEW",
          submittedForApproval: officerLog(2),
        },
      },
      narratives: {
        "narrative-DALLAS":
          "Has complied with all conditions and completed the required interventions in Dallas County. Recommend discharge.",
      },
    },
    {
      recordId: "us_ia_006",
      charges: {
        "CHARGE-001": {
          iconSubmissionStatus: "IN_PROGRESS",
          submittedForApproval: officerLog(3),
          approved: approvalLog(1),
          __loadedAt: daysAgo(1),
        },
        "CHARGE-002": {
          iconSubmissionStatus: "SUCCESS",
          submittedForApproval: officerLog(3),
          approved: approvalLog(2),
          __loadedAt: daysAgo(2),
        },
        "CHARGE-003": {
          iconSubmissionStatus: "FAILURE",
          submittedForApproval: officerLog(3),
          errorMessage: "ATG: charge not found",
          approved: approvalLog(2),
          __loadedAt: daysAgo(2),
        },
        "CHARGE-005": {
          iconSubmissionStatus: "FAILURE",
          submittedForApproval: officerLog(3),
          errorMessage: "ATG: charge not found",
          approved: approvalLog(2),
          __loadedAt: daysAgo(2),
        },
      },
      narratives: {
        "narrative-WOODBURY":
          "Fees paid and no violations in the past year. Recommend discharge.",
        "narrative-POLK":
          "Restitution on the Polk County case was paid in full. Recommend discharge.",
        "narrative-LINN":
          "Completed treatment and has no new arrests. Recommend discharge.",
      },
    },
    {
      recordId: "us_ia_007",
      charges: {
        "CHARGE-001": {
          iconSubmissionStatus: "SUCCESS",
          submittedForApproval: officerLog(7),
          approved: approvalLog(5),
          __loadedAt: daysAgo(5),
        },
        "CHARGE-002": {
          iconSubmissionStatus: "FAILURE",
          submittedForApproval: officerLog(7),
          errorMessage: "ATG: offender record locked",
          approved: approvalLog(5),
          __loadedAt: daysAgo(5),
        },
      },
      narratives: {
        "narrative-STORY":
          "Completed all programming required in Story County. Recommend discharge.",
        "narrative-JOHNSON":
          "Fees paid in full and no violations during supervision. Recommend discharge.",
      },
    },
  ];

  for (const { recordId, charges, narratives } of clients) {
    bulkWriter.set(
      opportunityUpdateDocRef({
        recordId,
        opportunityType: "usIaEarlyDischarge",
      }),
      { charges, stateCode: "US_IA" },
    );
    // The early discharge form has no formType, so its drafts live under
    // "-usIaEarlyDischarge" (see FormBase.formId).
    bulkWriter.set(
      db
        .collection(generateCollectionName({ key: "clientUpdatesV2" }))
        .doc(recordId)
        .collection(FIRESTORE_GENERAL_COLLECTION_MAP.clientFormUpdates)
        .doc("-usIaEarlyDischarge"),
      { data: narratives, updated: officerLog(10), stateCode: "US_IA" },
    );
  }
}

async function loadOpportunityUpdates(logger: Logger): Promise<void> {
  logger(`loading opportunity update fixtures...`);
  const bulkWriter = db.bulkWriter();

  writeUsNeGoodTimeRestorationUpdates(bulkWriter);
  writeUsTxArsErsReviewUpdates(bulkWriter);
  writeUsIaEarlyDischargeUpdates(bulkWriter);

  bulkWriter
    .close()
    .then(() => logger(`opportunity update fixtures loaded successfully`));
}

async function loadParoleBoardReports(logger: Logger): Promise<void> {
  const collName = generateCollectionName({ key: "paroleBoardReports" });
  logger(`wiping existing ${collName} data ...`);
  await deleteCollection(db, collName);

  logger(`loading new ${collName} data...`);
  const { recordId, reportId, parent, report } = paroleBoardReportsFixture;
  const parentRef = db.collection(collName).doc(recordId);
  await parentRef.set(parent);
  await parentRef
    .collection(FIRESTORE_GENERAL_COLLECTION_MAP.paroleBoardResidentReports)
    .doc(reportId)
    .set(report);
  logger(`new ${collName} data loaded successfully`);
}

export async function loadWorkflowsFixtures({
  quietLogs = false,
} = {}): Promise<void> {
  let logger = console.log;
  if (quietLogs) {
    logger = function () {
      return null;
    };
  }
  await Promise.all([
    loadFixtures(logger),
    loadClientUpdatesV2(logger),
    loadOpportunityUpdates(logger),
    loadParoleBoardReports(logger),
  ]);
}
