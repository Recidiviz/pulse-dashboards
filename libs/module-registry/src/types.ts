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

// TODO: hoist FV types out of staff app
type FeatureVariant = string;
// TODO: hoist TenantIds out of staff app
export type TenantId =
  | "RECIDIVIZ"
  | "CSG"
  | "US_AR"
  | "US_AZ"
  | "US_CA"
  | "US_CO"
  | "US_IA"
  | "US_ID"
  | "US_MI"
  | "US_MO"
  | "US_NC"
  | "US_ND"
  | "US_NE"
  | "US_NV"
  | "US_NY"
  | "US_OR"
  | "US_PA"
  | "US_TN"
  | "US_TX"
  | "US_UT";

export type ModuleUserInfo = {
  stateCode: Uppercase<TenantId>;
  isRecidivizUser: boolean;
  allowedTenants: TenantId[];
  featureVariants: Partial<Record<string, unknown>>;
  email: string;
  routes: Record<string, boolean>;
};

export type ModuleRegistryRecord = {
  moduleName: string;
  description: string;
  // Recidiviz-specific modules cannot support external tenants
  enabledTenants: ["RECIDIVIZ"] | Exclude<TenantId, "RECIDIVIZ">[];
  // If set, only users with this FV enabled can access this tenant
  gatingFeatureVariant?: FeatureVariant;
  // Only FVs listed here are passed on to the module
  featureVariants: FeatureVariant[];
};
