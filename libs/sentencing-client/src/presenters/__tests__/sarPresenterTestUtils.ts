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

import { TRPCClientError } from "@trpc/client";
import { vi } from "vitest";

import { Staff } from "../../api";
import { SARDetailsFixture, StaffInfoFixture } from "../../api/offlineFixtures";
import { SentencingStore } from "../../datastores/SentencingStore";
import { createMockSentencingStore } from "../../utils/test";
import { SARDetailsPresenter } from "../SARDetailsPresenter";

export const sarId = "default";

/**
 * Returns a SARDetailsPresenter for the default SAR fixture, with its store
 * stubbed to load the SAR and staff fixtures.
 */
export function createSARDetailsPresenter() {
  const sentencingStore = createMockSentencingStore();
  const presenter = new SARDetailsPresenter(sentencingStore, sarId);

  vi.spyOn(sentencingStore.staffStore, "loadStaffInfo");
  vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue(
    SARDetailsFixture[sarId],
  );
  vi.spyOn(sentencingStore.apiClient, "getStaffInfo").mockResolvedValue(
    StaffInfoFixture,
  );

  return { sentencingStore, presenter };
}

/**
 * Loads the staff fixture as the signed-in user, as the SAR fixture's assignee
 * unless overrides say otherwise. Call before the presenter hydrates.
 */
export function signInAs(
  sentencingStore: SentencingStore,
  overrides: Partial<Staff> = {},
) {
  vi.mocked(sentencingStore.apiClient.getStaffInfo).mockResolvedValue({
    ...StaffInfoFixture,
    pseudonymizedId: SARDetailsFixture[sarId].staff?.pseudonymizedId ?? "",
    ...overrides,
  });
}

/** Returns the error the tRPC client throws when the server rejects a call with code. */
export function trpcError(code: string) {
  return TRPCClientError.from({
    error: { code: -32000, message: "Rejected", data: { code } },
  });
}

/**
 * Makes the SAR load unlocked and come back locked on every later fetch, as
 * when it's downloaded in another tab after the page loaded.
 */
export function mockSARLocksAfterLoad(
  sentencingStore: SentencingStore,
  lockDate: Date,
) {
  vi.mocked(sentencingStore.apiClient.getSARDetails)
    .mockResolvedValueOnce({
      ...SARDetailsFixture[sarId],
      completionDate: null,
      lockedAt: null,
    })
    .mockResolvedValue({
      ...SARDetailsFixture[sarId],
      completionDate: lockDate,
      lockedAt: lockDate,
    });
}
