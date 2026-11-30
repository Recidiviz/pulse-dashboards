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
  providerMarkThreadReadSchema,
  SEEN_AT_CLOCK_SKEW_MS,
} from "../messages.schema";

describe("markThreadRead seenAt", () => {
  const applicationId = "00000000-0000-4000-8000-000000000000";

  it("rejects a future seenAt", () => {
    const seenAt = new Date("2099-01-01T00:00:00Z");
    expect(
      providerMarkThreadReadSchema.safeParse({ applicationId, seenAt }).success,
    ).toBe(false);
  });

  it("accepts a seenAt slightly ahead of server time (clock skew)", () => {
    const seenAt = new Date(Date.now() + SEEN_AT_CLOCK_SKEW_MS / 2);
    expect(
      providerMarkThreadReadSchema.safeParse({ applicationId, seenAt }).success,
    ).toBe(true);
  });

  it("rejects a key the schema does not declare", () => {
    const seenAt = new Date();
    expect(
      providerMarkThreadReadSchema.safeParse({
        applicationId,
        seenAt,
        providerId: applicationId,
      }).success,
    ).toBe(false);
  });
});
