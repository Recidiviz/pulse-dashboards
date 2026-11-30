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

import {
  ApplicationStage,
  ApplicationStatus,
  ApplicationSubStage,
} from "~@idaho-th/prisma/client";

import { mapProviderApplicationRow } from "../applicationProviders.mapper";
import type { ProviderApplicationRow } from "../applicationProviders.types";

describe("mapProviderApplicationRow contact phone", () => {
  const baseRow: ProviderApplicationRow = {
    id: "provider-application-1",
    providerId: "provider-1",
    stage: ApplicationStage.APPLICATION,
    subStage: ApplicationSubStage.PROVIDER_REVIEW,
    status: ApplicationStatus.ACTION_NEEDED,
    createdAt: new Date("2026-06-12T00:00:00.000Z"),
    provider: {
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
      providerId: "provider-1",
      housingType: null,
      populationsServed: null,
      addressUsedForPPInvestigation: false,
      contactPhone: null,
      district: "District 1",
      acceptedGenders: ["ALL"],
      acceptsRiders: true,
      acceptsSexOffenders: false,
      acceptsViolentCriminals: false,
      faithBased: false,
    },
    threads: [],
  };

  it("prefers the location's own phone over the org contact's", () => {
    const result = mapProviderApplicationRow(
      {
        ...baseRow,
        providerLocation: {
          ...baseRow.providerLocation,
          contactPhone: "9999999999",
        },
      },
      ApplicationStage.APPLICATION,
    );

    expect(result.contact).toEqual({
      contactName: "Jane Doe",
      email: "jane.doe@example.com",
      contactPhone: "9999999999",
    });
  });

  it("falls back to the org contact's phone when the location has none", () => {
    const result = mapProviderApplicationRow(
      baseRow,
      ApplicationStage.APPLICATION,
    );

    expect(result.contact).toEqual({
      contactName: "Jane Doe",
      email: "jane.doe@example.com",
      contactPhone: "1234567890",
    });
  });
});
