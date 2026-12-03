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

import { SortDirection } from "@tanstack/react-table";

import { Case, Client, SAR } from "../api";
import { SignatureRole } from "../components/CaseDetails/types";
import {
  CaseListTableCase,
  RecommendationStatusFilter,
} from "../components/Dashboard/types";
import { StateCode } from "../geoConfigs/types";

export type OnboardingNextOrBack = "next" | "back";

export type OpportunityViewOrigin = "table" | "modal";

export type CreateOrUpdateRecommendation = "create" | "update";

export type UserStateCode = "RECIDIVIZ" | "CSG" | StateCode;

export type PageOrClickTrackingMetadata = {
  viewedBy?: string;
  caseId?: string;
};

export type CreateOrUpdateRecommendationTrackingMetadata = {
  viewedBy?: string;
  type: CreateOrUpdateRecommendation;
  caseId: string;
};

export type IndividualCaseClickedWithStatusMetadata = {
  viewedBy?: string;
  caseId: string;
  status: CaseListTableCase["status"];
};

export type RecommendationStatusFilterMetadata = {
  viewedBy?: string;
  filters: RecommendationStatusFilter[];
};

export type SortOrderTrackingMetadata = {
  viewedBy?: string;
  columnName?: string;
  order: false | SortDirection;
};

export type OnboardingTrackingMetadata = {
  viewedBy?: string;
  caseId: string;
  onboardingTopic: Case["currentOnboardingTopic"];
  buttonClicked: OnboardingNextOrBack;
};

export type RecommendedDispositionTrackingMetadata = {
  viewedBy?: string;
  caseId: string;
  selectedRecommendation: string;
};

export type OpportunityViewedTrackingMetadata = {
  viewedBy?: string;
  caseId: string;
  opportunityNameProviderName: string;
};

export type OpportunityWithOriginTrackingMetadata = {
  viewedBy?: string;
  caseId: string;
  opportunityNameProviderName: string;
  origin: "table" | "modal";
};

export type SARSignatureMetadata = {
  viewedBy?: string; // staffPseudoId (who performed the action)
  caseId: string; // sarId
  investigationExternalId: string; // SAR externalId (MO DOC investigation ID)
  signatureRole: SignatureRole;
};

export type CaseAttributes = Partial<Case> & {
  clientGender?: Client["gender"];
};

export type SARAttributes = Partial<SAR> & {
  clientGender?: Client["gender"];
};

export type Charge = SAR["charges"][number];

/**
 * Form-specific Charge type that allows date fields to be strings
 * (from date inputs) in addition to Date objects
 */
export type FormCharge = Omit<Charge, "pleaDate" | "sentencingDate"> & {
  pleaDate: string | Date | null;
  sentencingDate: string | Date | null;
  [key: string]: string | string[] | Date | null | undefined;
};

// Feature variants exclusive to this app
export type FeatureVariant =
  | "offenseOverrideControls"
  | "protectiveFactors"
  | "editCountyFields"
  | "mandatoryMinimum"
  | "SARBuilder"
  | "SARSignature"
  | "SARManualORAS"
  | "reactPdfSAR"
  | "SARImportEmploymentRecords"
  | "SARSexualHistory"
  | "PSRBuilder"
  | "SARActivityLog";

export type FeatureVariantValue = {
  activeDate?: Date;
  variant?: string;
  activeTenants?: StateCode[];
};

export type ActiveFeatureVariants = Partial<
  Record<FeatureVariant, FeatureVariantValue>
>;

export type RoutePermission = [route: string, permission: boolean];
