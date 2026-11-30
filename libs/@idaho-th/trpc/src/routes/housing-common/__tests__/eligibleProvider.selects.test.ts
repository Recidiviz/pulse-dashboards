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

import { describe, expect, it } from "vitest";

import { AcceptedGenders } from "~@idaho-th/prisma/client";

import { toEligibleProviderWithContact } from "../eligibleProvider.selects";

describe("toEligibleProviderWithContact contact phone", () => {
  const baseRow = {
    id: "eligible-provider-1",
    applicationId: "app-1",
    providerId: "provider-1",
    providerLocationId: "location-1",
    isSelected: false,
    provider: {
      id: "provider-1",
      name: "Hope Housing",
      userAssignments: [
        {
          user: {
            name: "Jane Doe",
            email: "jane.doe@example.com",
            contactPhone: "1234567890",
          },
        },
      ],
    },
    providerLocation: {
      id: "location-1",
      contactPhone: null as string | null,
      district: "District 1",
      acceptedGenders: [AcceptedGenders.ALL],
      acceptsRiders: true,
      acceptsSexOffenders: false,
      acceptsViolentCriminals: false,
      faithBased: false,
    },
  };

  it("prefers the location's own phone over the org contact's", () => {
    const result = toEligibleProviderWithContact({
      ...baseRow,
      providerLocation: {
        ...baseRow.providerLocation,
        contactPhone: "9999999999",
      },
    });

    expect(result.provider.contact).toEqual({
      contactName: "Jane Doe",
      email: "jane.doe@example.com",
      contactPhone: "9999999999",
    });
  });

  it("falls back to the org contact's phone when the location has none", () => {
    const result = toEligibleProviderWithContact(baseRow);

    expect(result.provider.contact).toEqual({
      contactName: "Jane Doe",
      email: "jane.doe@example.com",
      contactPhone: "1234567890",
    });
  });
});
