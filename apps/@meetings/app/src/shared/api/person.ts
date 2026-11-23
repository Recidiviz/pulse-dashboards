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

import type { inferRouterInputs } from "@trpc/server";

import type { AppRouter } from "~@meetings/trpc-types";

export type RawClient = Awaited<
  ReturnType<AppRouter["v1"]["client"]["list"]>
>["data"][0];

export type Client = RawClient & {
  primaryMetadata: string;
  lastMeeting: string;
  fullName: string;
};

export type RawResident = Awaited<
  ReturnType<AppRouter["v1"]["resident"]["list"]>
>["data"][0];

export type Resident = RawResident & {
  primaryMetadata: string;
  lastMeeting: string;
  fullName: string;
};

export type Person = Client | Resident;

export type ResidentFacility = Awaited<
  ReturnType<AppRouter["v1"]["resident"]["facilities"]>
>[number];

export type PersonType = "client" | "resident";

type ClientListInput = Exclude<
  inferRouterInputs<AppRouter>["v1"]["client"]["list"],
  void | undefined
>;
export type CaseloadScope = NonNullable<
  NonNullable<ClientListInput["filters"]>["caseload"]
>;
