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

import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";

import type { RouterByModule } from "~@modules-server/trpc-types";

/**
 * Nevada's resident records, as the Time Calculation module's usNv router
 * serves them. Dates are YYYY-MM-DD strings.
 */
type TimeCalculationRouter = RouterByModule["TimeCalculation"];
type UsNvOutputs = inferRouterOutputs<TimeCalculationRouter>["usNv"];

export type UsNvResidentSearchRequest =
  inferRouterInputs<TimeCalculationRouter>["usNv"]["searchResidents"];
export type UsNvResidentSortKey = UsNvResidentSearchRequest["sortKey"];
export type UsNvResidentSearchResponse = UsNvOutputs["searchResidents"];
export type UsNvResidentSummary =
  UsNvResidentSearchResponse["residents"][number];
export type UsNvResidentDetailResponse = UsNvOutputs["getResident"];
export type UsNvResidentDetail = UsNvResidentDetailResponse["resident"];

export type UsNvSentence = UsNvResidentDetail["sentences"][number];
export type UsNvAggregate = UsNvResidentDetail["aggregates"][number];
export type UsNvEnhancement = UsNvSentence["enhancements"][number];
export type UsNvSentenceStatus = UsNvSentence["status"];
export type UsNvTerm = UsNvSentence["minTerm"];
export type UsNvSentenceType = NonNullable<UsNvSentence["sentenceType"]>;
