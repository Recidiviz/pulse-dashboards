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

// =============================================================================
// Milestones
// =============================================================================

export * from "./milestones/schema";
export * from "./milestones/types";

// =============================================================================
// Opportunities
// =============================================================================

export * from "./opportunities/OpportunityType";

// UsAr Exports: Includes fixtures and schema related to US-AR opportunities
// -----------------------------------------------------------------------------
export * from "./opportunities/UsAr/UsArInstitutionalWorkerStatus/fixtures";
export * from "./opportunities/UsAr/UsArInstitutionalWorkerStatus/schema";

// UsAz Exports: Includes fixtures and schema related to US-AZ opportunities
// -----------------------------------------------------------------------------
export * from "./opportunities/UsAz/UsAzReleaseToDTP/fixtures";
export * from "./opportunities/UsAz/UsAzReleaseToDTP/schema";
export * from "./opportunities/UsAz/UsAzReleaseToTPR/fixtures";
export * from "./opportunities/UsAz/UsAzReleaseToTPR/schema";
export * from "./opportunities/UsAz/UsAzTransferToAdministrativeSupervisionV2/schema";

// UsId Exports: Includes fixtures and schema related to US-ID opportunities
// -----------------------------------------------------------------------------
export * from "./opportunities/UsId/UsIdCRCResidentWorker/fixtures";
export * from "./opportunities/UsId/UsIdCRCResidentWorker/schema";
export * from "./opportunities/UsId/UsIdCRCWorkRelease/fixtures";
export * from "./opportunities/UsId/UsIdCRCWorkRelease/schema";
export * from "./opportunities/UsId/UsIdCustodyLevelDowngrade/fixtures";
export * from "./opportunities/UsId/UsIdCustodyLevelDowngrade/schema";
export * from "./opportunities/UsId/UsIdEarnedDischarge/fixtures";
export * from "./opportunities/UsId/UsIdEarnedDischarge/schema";
export * from "./opportunities/UsId/UsIdExpandedCRC/fixtures";
export * from "./opportunities/UsId/UsIdExpandedCRC/schema";
export * from "./opportunities/UsId/UsIdLSU/fixtures";
export * from "./opportunities/UsId/UsIdLSU/schema";
export * from "./opportunities/UsId/UsIdOverdueFaceToFaceContact/fixtures";
export * from "./opportunities/UsId/UsIdOverdueFaceToFaceContact/schema";
export * from "./opportunities/UsId/UsIdPastFTRD/fixtures";
export * from "./opportunities/UsId/UsIdPastFTRD/schema";
export * from "./opportunities/UsId/UsIdTransferToCRCLikeBed/fixtures";
export * from "./opportunities/UsId/UsIdTransferToCRCLikeBed/schema";

// UsCa Exports: Includes fixtures and schema related to US-CA opportunities
// -----------------------------------------------------------------------------
export * from "./opportunities/UsCa/UsCaSupervisionLevelDowngrade/fixtures";
export * from "./opportunities/UsCa/UsCaSupervisionLevelDowngrade/schema";

// UsMi Exports: Includes fixtures and schema related to US-MI opportunities
// -----------------------------------------------------------------------------
export { usMiOfficersAndDocketsMetadataSchema } from "./opportunities/UsMi/common";
export * from "./opportunities/UsMi/UsMiAddInPersonSecurityClassificationCommitteeReview/fixtures";
export * from "./opportunities/UsMi/UsMiAddInPersonSecurityClassificationCommitteeReview/schema";
export * from "./opportunities/UsMi/UsMiAddInPersonSecurityClassificationCommitteeReviewV2/fixtures";
export * from "./opportunities/UsMi/UsMiAddInPersonSecurityClassificationCommitteeReviewV2/schema";
export * from "./opportunities/UsMi/UsMiClassificationReview/fixtures";
export * from "./opportunities/UsMi/UsMiClassificationReview/schema";
export * from "./opportunities/UsMi/UsMiCustodyLevelDowngrade/fixtures";
export * from "./opportunities/UsMi/UsMiCustodyLevelDowngrade/schema";
export * from "./opportunities/UsMi/UsMiEarlyDischarge/fixtures";
export * from "./opportunities/UsMi/UsMiEarlyDischarge/schema";
export * from "./opportunities/UsMi/UsMiInitialClassification2026Policy/fixtures";
export * from "./opportunities/UsMi/UsMiInitialClassification2026Policy/InitialQuestionSchema";
export * from "./opportunities/UsMi/UsMiInitialClassification2026Policy/schema";
export * from "./opportunities/UsMi/UsMiInitialClassification2026Policy/utils";
export * from "./opportunities/UsMi/UsMiMinimumTelephoneReporting/fixtures";
export * from "./opportunities/UsMi/UsMiMinimumTelephoneReporting/schema";
export * from "./opportunities/UsMi/UsMiPastFTRD/fixtures";
export * from "./opportunities/UsMi/UsMiPastFTRD/schema";
export * from "./opportunities/UsMi/UsMiReclassificationRequest/fixtures";
export * from "./opportunities/UsMi/UsMiReclassificationRequest/schema";
export * from "./opportunities/UsMi/UsMiReviewClassification2026Policy/fixtures";
export * from "./opportunities/UsMi/UsMiReviewClassification2026Policy/ReviewQuestionsSchema";
export * from "./opportunities/UsMi/UsMiReviewClassification2026Policy/schema";
export * from "./opportunities/UsMi/UsMiSecurityClassificationCommitteeReview/fixtures";
export * from "./opportunities/UsMi/UsMiSecurityClassificationCommitteeReview/schema";
export * from "./opportunities/UsMi/UsMiSecurityClassificationCommitteeReviewV2/fixtures";
export * from "./opportunities/UsMi/UsMiSecurityClassificationCommitteeReviewV2/schema";
export * from "./opportunities/UsMi/UsMiSupervisionLevelDowngrade/fixtures";
export * from "./opportunities/UsMi/UsMiSupervisionLevelDowngrade/schema";
export * from "./opportunities/UsMi/UsMiWardenInPersonSecurityClassificationCommitteeReview/fixtures";
export * from "./opportunities/UsMi/UsMiWardenInPersonSecurityClassificationCommitteeReview/schema";
export * from "./opportunities/UsMi/UsMiWardenInPersonSecurityClassificationCommitteeReviewV2/fixtures";
export * from "./opportunities/UsMi/UsMiWardenInPersonSecurityClassificationCommitteeReviewV2/schema";

// UsMo Exports: Includes fixtures and schema related to US-MO opportunities
// -----------------------------------------------------------------------------
export * from "./opportunities/UsMo/common";
export * from "./opportunities/UsMo/UsMoOverdueRestrictiveHousingBase/fixtures";
export * from "./opportunities/UsMo/UsMoOverdueRestrictiveHousingBase/schema";
export * from "./opportunities/UsMo/UsMoOverdueRestrictiveHousingInitialHearing/fixtures";
export * from "./opportunities/UsMo/UsMoOverdueRestrictiveHousingInitialHearing/schema";
export * from "./opportunities/UsMo/UsMoOverdueRestrictiveHousingRelease/fixtures";
export * from "./opportunities/UsMo/UsMoOverdueRestrictiveHousingRelease/schema";
export * from "./opportunities/UsMo/UsMoOverdueRestrictiveHousingReviewHearing/fixtures";
export * from "./opportunities/UsMo/UsMoOverdueRestrictiveHousingReviewHearing/schema";
export * from "./opportunities/UsMo/UsMoWorkRelease/fixtures";
export * from "./opportunities/UsMo/UsMoWorkRelease/schema";

// UsNc Exports: Includes fixtures and schema related to US-NC opportunities
// -----------------------------------------------------------------------------
export * from "./opportunities/UsNc/UsNcCreditReductionReview/fixtures";
export * from "./opportunities/UsNc/UsNcCreditReductionReview/schema";

// UsIa Exports: Includes fixtures and schema related to US-IA opportunities
// -----------------------------------------------------------------------------
export * from "./opportunities/UsIa/UsIaEarlyDischarge/fixtures";
export * from "./opportunities/UsIa/UsIaEarlyDischarge/schema";
export * from "./opportunities/UsIa/UsIaSupervisionLevelDowngrade/fixtures";
export * from "./opportunities/UsIa/UsIaSupervisionLevelDowngrade/schema";

// UsNd Exports: Includes fixtures and schema related to US-ND opportunities
// -----------------------------------------------------------------------------
export * from "./opportunities/UsNd/UsNdEarlyTermination/fixtures";
export * from "./opportunities/UsNd/UsNdEarlyTermination/schema";
export * from "./opportunities/UsNd/UsNdTransferToMinFacility/fixtures";
export * from "./opportunities/UsNd/UsNdTransferToMinFacility/schema";

// UsNe Exports: Includes fixtures and schema related to US-NE opportunities
// -----------------------------------------------------------------------------
export * from "./opportunities/UsNe/UsNeGoodTimeRestoration/fixtures";
export * from "./opportunities/UsNe/UsNeGoodTimeRestoration/schema";
export * from "./opportunities/UsNe/UsNeSupervisionDowngrade/fixtures";
export * from "./opportunities/UsNe/UsNeSupervisionDowngrade/schema";

// UsOr Exports: Includes fixtures and schema related to US-OR opportunities
// -----------------------------------------------------------------------------
export * from "./opportunities/UsOr/UsOrEarnedDischargeSentence/fixtures";
export * from "./opportunities/UsOr/UsOrEarnedDischargeSentence/schema";

// UsPa Exports: Includes fixtures and schema related to US-PA opportunities
// -----------------------------------------------------------------------------
export * from "./opportunities/UsPa/UsPaAdminSupervision/fixtures";
export * from "./opportunities/UsPa/UsPaAdminSupervision/schema";
export * from "./opportunities/UsPa/UsPaSpecialCircumstancesSupervision/fixtures";
export * from "./opportunities/UsPa/UsPaSpecialCircumstancesSupervision/schema";

// UsTn Exports: Includes fixtures and schema related to US-TN opportunities
// -----------------------------------------------------------------------------
export * from "./opportunities/UsTn";

// UsUt Exports: Includes fixtures and schema related to US-UT opportunities
// -----------------------------------------------------------------------------
export * from "./opportunities/UsUt/UsUtEarlyTermination/fixtures";
export * from "./opportunities/UsUt/UsUtEarlyTermination/schema";

// UsTx Exports: Includes fixtures and schema related to US-TX opportunities
// -----------------------------------------------------------------------------
export * from "./opportunities/UsTx/common";
export * from "./opportunities/UsTx/UsTxAnnualReportStatus/fixtures";
export * from "./opportunities/UsTx/UsTxAnnualReportStatus/schema";
export * from "./opportunities/UsTx/UsTxAnnualReportStatusV2/fixtures";
export * from "./opportunities/UsTx/UsTxAnnualReportStatusV2/schema";
export * from "./opportunities/UsTx/UsTxEarlyReleaseFromSupervision/fixtures";
export * from "./opportunities/UsTx/UsTxEarlyReleaseFromSupervision/schema";
export * from "./opportunities/UsTx/UsTxEarlyReleaseFromSupervisionV2/fixtures";
export * from "./opportunities/UsTx/UsTxEarlyReleaseFromSupervisionV2/schema";
export * from "./opportunities/UsTx/UsTxRemovalFromElectronicMonitoring/fixtures";
export * from "./opportunities/UsTx/UsTxRemovalFromElectronicMonitoring/schema";

// Utilities Exports: Common utilities for opportunities
// -----------------------------------------------------------------------------
export * from "./opportunities/utils/caseNotesSchema";
export * from "./opportunities/utils/opportunitySchemaBase";
export * from "./opportunities/utils/types";

// =============================================================================
// People
// =============================================================================

export type * from "./people/JusticeInvolvedPerson/schema";

// Client Exports: Includes utils and schema related to Clients
// -----------------------------------------------------------------------------
export * from "./people/Client/fixture";
export * from "./people/Client/schema";
export * from "./people/Client/US_MO/metadata/fixture";
export * from "./people/Client/US_MO/metadata/schema";
export * from "./people/Client/utils";

// Resident Exports: Includes fixtures and schema related to Residents
// -----------------------------------------------------------------------------
export * from "./people/Resident/fixtures";
export * from "./people/Resident/paroleBoardClientProfileSchema";
export * from "./people/Resident/residentCommonSchema";
export * from "./people/Resident/residentCommonSchemaFixtures";
export * from "./people/Resident/US_AR/fixtures";
export * from "./people/Resident/US_AR/metadata/fixtures";
export * from "./people/Resident/US_AR/metadata/schema";
export * from "./people/Resident/US_AZ/fixtures";
export * from "./people/Resident/US_AZ/metadata/fixtures";
export * from "./people/Resident/US_AZ/metadata/schema";
export * from "./people/Resident/US_CO/fixtures";
export * from "./people/Resident/US_CO/metadata/fixtures";
export * from "./people/Resident/US_CO/metadata/schema";
export * from "./people/Resident/US_ID/fixtures";
export type * from "./people/Resident/US_ID/metadata/schema";
export type * from "./people/Resident/US_MI/metadata/schema";
export * from "./people/Resident/US_MO/metadata/schema";
export * from "./people/Resident/US_NC/fixtures";
export * from "./people/Resident/US_NC/metadata/fixtures";
export * from "./people/Resident/US_NC/metadata/schema";
export * from "./people/Resident/US_ND/fixtures";
export * from "./people/Resident/US_ND/metadata/fixtures";
export * from "./people/Resident/US_ND/metadata/schema";
export * from "./people/Resident/US_NE/fixtures";
export * from "./people/Resident/US_NE/metadata/fixtures";
export * from "./people/Resident/US_NE/metadata/schema";
export * from "./people/Resident/US_TN/fixtures";
export * from "./people/Resident/US_TN/metadata/fixtures";
export * from "./people/Resident/US_TN/metadata/schema";
export * from "./people/Resident/workflowsResidentRecordSchema";

// Staff Exports: Includes fixtures and schema related to Staff
// -----------------------------------------------------------------------------
// The Insights officer and supervisor factories under factory/ aren't exported
// here. They import faker, and the staff app ships everything this file
// exports to production. This project's ESLint config blocks importing factory
// code anywhere but other factory code and tests.
export * from "./people/Staff/Incarceration/Workflows/fixture";
export * from "./people/Staff/Incarceration/Workflows/schema";
export * from "./people/Staff/Supervision/Insights/SupervisionOfficer/fixture";
export * from "./people/Staff/Supervision/Insights/SupervisionOfficer/schema";
export * from "./people/Staff/Supervision/Insights/SupervisionOfficerName/fixture";
export * from "./people/Staff/Supervision/Insights/SupervisionOfficerName/schema";
export * from "./people/Staff/Supervision/Insights/SupervisionOfficerOutcomes/fixture";
export * from "./people/Staff/Supervision/Insights/SupervisionOfficerOutcomes/schema";
export * from "./people/Staff/Supervision/Insights/SupervisionOfficerSupervisor/fixture";
export * from "./people/Staff/Supervision/Insights/SupervisionOfficerSupervisor/schema";
export * from "./people/Staff/Supervision/Workflows/fixture";
export * from "./people/Staff/Supervision/Workflows/schema";

// Utilities Exports: Common utilities for people
// -----------------------------------------------------------------------------
export * from "./people/utils/addDisplayName";
export * from "./people/utils/fullNameSchema";
export * from "./people/utils/types";

// Workflows JII Exports: Common utilities for people
// -----------------------------------------------------------------------------
export type * from "./people/WorkflowsJusticeInvolvedPerson/schema";
export type * from "./people/WorkflowsJusticeInvolvedPerson/types";

// =============================================================================
// Places
// =============================================================================

export * from "./places/Location/fixtures";
export * from "./places/Location/schema";
export * from "./places/System/SystemId/schema";

// =============================================================================
// Parole
// =============================================================================

export * from "./parole/fixture";
export * from "./parole/reportSchema";
export * from "./parole/schema";

// =============================================================================
// Config
// =============================================================================

// Config Exports: Configuration fixtures and schema
// -----------------------------------------------------------------------------
export * from "./config/ActionStrategy/fixture";
export * from "./config/ActionStrategy/schema";
export * from "./config/ActionStrategyCopy/fixture";
export * from "./config/ActionStrategyCopy/schema";
export * from "./config/InsightsConfig/fixtures/fixture";
export * from "./config/InsightsConfig/schema";

// =============================================================================
// Metrics
// =============================================================================
export * from "./metrics/ClientEvent/fixture";
export * from "./metrics/ClientEvent/schema";
export * from "./metrics/ClientInfo/fixture";
export * from "./metrics/ClientInfo/schema";
export * from "./metrics/MetricBenchmark/fixture";
export * from "./metrics/MetricBenchmark/schema";
export * from "./metrics/MetricConfig/schema";
export * from "./metrics/SupervisionOfficerContacts/fixture";
export * from "./metrics/SupervisionOfficerMetricEvent/fixture";
export * from "./metrics/SupervisionOfficerMetricEvent/schema";
export * from "./metrics/SupervisionOfficerMetricOutlier/fixture";
export * from "./metrics/SupervisionOfficerMetricOutlier/schema";
export * from "./metrics/SupervisionVitalsMetric/fixture";
export * from "./metrics/SupervisionVitalsMetric/schema";

// Metrics Utilities Exports: Common utilities for metrics
// -----------------------------------------------------------------------------
export * from "./metrics/utils/constants";

// =============================================================================
// Modules
// =============================================================================

// Calculation: Types related to the Time Calculation module
// -----------------------------------------------------------------------------
export * from "./modules/calculation/schema";

// =============================================================================
// System
// =============================================================================

// System: Types related to the system, such as the User, metadata, etc.
// -----------------------------------------------------------------------------
export * from "./system/RosterChangeRequest/fixture";
export * from "./system/RosterChangeRequest/schema";
export * from "./system/UserInfo/fixture";
export * from "./system/UserInfo/schema";

// =============================================================================
// Utils
// =============================================================================

// General Utilities Exports: Includes common utilities for date handling, fixtures, and parsing
// -----------------------------------------------------------------------------
export * from "./utils/types";
export * from "./utils/zod";
