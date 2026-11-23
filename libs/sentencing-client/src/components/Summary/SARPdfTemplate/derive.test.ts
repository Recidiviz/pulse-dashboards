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

import { insightDescriptionContext, sortedCharges } from "./derive";
import type { SAR } from "./SARPdfTemplate.types";

const charge = (
  offense: string,
  classificationType: string | null,
  classificationSubtype: string | null,
) => ({ offense, classificationType, classificationSubtype });

// Listed least severe first, so a sort that does nothing fails the tests.
const sar = {
  client: { gender: "MALE" },
  assessmentRiskLevel: "LOW",
  charges: [
    charge("Trespassing", null, null),
    charge("Petty Theft", "MISDEMEANOR", "A"),
    charge("Burglary", "FELONY", "C"),
    charge("Robbery", "FELONY", "A"),
  ],
} as unknown as SAR;

describe("sortedCharges", () => {
  it("lists felonies before misdemeanors, by subtype, and unclassified last", () => {
    expect(sortedCharges(sar).map((c) => c.offense)).toEqual([
      "Robbery",
      "Burglary",
      "Petty Theft",
      "Trespassing",
    ]);
  });

  it("leaves the SAR's own charge list unsorted", () => {
    sortedCharges(sar);
    expect(sar.charges[0].offense).toBe("Trespassing");
  });
});

describe("insightDescriptionContext", () => {
  it("falls back to the most severe charge when there's no insight", () => {
    expect(insightDescriptionContext(sar, null)).toEqual({
      gender: "MALE",
      riskLevel: "LOW",
      offense: "Robbery",
    });
  });
});
