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

import {
  APPLICATION_SUB_STAGE,
  type ApplicationSubStage,
} from "~@idaho-th/shared";

import {
  type ReleaseDateMessageInput,
  type ReleaseDateMessageTarget,
  resolveReleaseDateMessageTarget,
} from "../releaseDateMessageTarget";

const entry = (id: string, subStage: ApplicationSubStage) => ({
  providerApplicationId: `pa-${id}`,
  providerId: id,
  subStage,
});

const REVIEWING_A = entry("a", APPLICATION_SUB_STAGE.PROVIDER_REVIEW);
const APPROVED_B = entry("b", APPLICATION_SUB_STAGE.CONDITIONALLY_APPROVED);
const DECLINED_C = entry("c", APPLICATION_SUB_STAGE.DECLINED);
const REVOKED_D = entry(
  "d",
  APPLICATION_SUB_STAGE.CONDITIONAL_APPROVAL_REVOKED,
);
const SELECTED_E = entry("e", APPLICATION_SUB_STAGE.SELECTED);
const NOT_SELECTED_F = entry("f", APPLICATION_SUB_STAGE.NOT_SELECTED);

const NONE: ReleaseDateMessageTarget = { type: "none" };
const BROADCAST: ReleaseDateMessageTarget = { type: "broadcast" };
const thread = (providerApplicationId: string): ReleaseDateMessageTarget => ({
  type: "thread",
  providerApplicationId,
});

const cases: [string, ReleaseDateMessageInput, ReleaseDateMessageTarget][] = [
  [
    "not sent to providers",
    {
      isSentToProviders: false,
      homePlanProviderId: null,
      inboxEntries: [REVIEWING_A, APPROVED_B],
    },
    NONE,
  ],
  [
    "home plan selected",
    {
      isSentToProviders: true,
      homePlanProviderId: "e",
      inboxEntries: [SELECTED_E, NOT_SELECTED_F],
    },
    thread("pa-e"),
  ],
  [
    "one active provider",
    {
      isSentToProviders: true,
      homePlanProviderId: null,
      inboxEntries: [REVIEWING_A, DECLINED_C, REVOKED_D],
    },
    thread("pa-a"),
  ],
  [
    "several active providers",
    {
      isSentToProviders: true,
      homePlanProviderId: null,
      inboxEntries: [REVIEWING_A, APPROVED_B, DECLINED_C],
    },
    BROADCAST,
  ],
  [
    "every provider declined or revoked",
    {
      isSentToProviders: true,
      homePlanProviderId: null,
      inboxEntries: [DECLINED_C, REVOKED_D],
    },
    NONE,
  ],
  [
    "a manual-address home plan passed every provider over",
    {
      isSentToProviders: true,
      homePlanProviderId: null,
      inboxEntries: [NOT_SELECTED_F],
    },
    NONE,
  ],
  [
    "no providers at all",
    { isSentToProviders: true, homePlanProviderId: null, inboxEntries: [] },
    NONE,
  ],
];

describe("resolveReleaseDateMessageTarget", () => {
  it.each(cases)("%s", (_, input, expected) => {
    expect(resolveReleaseDateMessageTarget(input)).toEqual(expected);
  });
});
