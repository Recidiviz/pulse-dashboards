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

import { currentSentencesFixture } from "../fixtures";
import { UsAzSentenceCount } from "../types";
import {
  countFields,
  countState,
  structureLine,
  structureNote,
} from "./countDerivations";

const { stages } = currentSentencesFixture.structure;
const [rootCount, consecutiveCount] = currentSentencesFixture.counts;

describe("countState", () => {
  it("is pending before the count begins, then active, then completed", () => {
    expect(countState(rootCount, "2026-08-22", false)).toBe("PENDING");
    expect(countState(rootCount, "2026-08-23", false)).toBe("ACTIVE");
    expect(countState(rootCount, "2032-08-24", false)).toBe("COMPLETED");
  });

  it("keeps a violator's count active past its release date", () => {
    expect(countState(rootCount, "2032-08-24", true)).toBe("ACTIVE");
  });
});

describe("countFields", () => {
  it("names the begin date's source by the count's place in the structure", () => {
    const beginSource = (fields: ReturnType<typeof countFields>) =>
      fields.find((f) => f.label === "Sentence begin (SBD)")?.source;
    expect(beginSource(countFields(rootCount, stages, "ACTIVE"))).toBe(
      "Sentencing date − jail credits",
    );
    expect(beginSource(countFields(consecutiveCount, stages, "PENDING"))).toBe(
      "ERCD of Count 1 · projected",
    );
    expect(beginSource(countFields(consecutiveCount, stages, "ACTIVE"))).toBe(
      "ERCD of Count 1",
    );
    expect(
      beginSource(
        countFields(
          { ...consecutiveCount, number: 4 },
          [[1], [2, 3], [4]],
          "ACTIVE",
        ),
      ),
    ).toBe("Later ERCD of Counts 2 & 3");
  });

  it("drops the term ÷ 7 source when community supervision is not imposed", () => {
    const supervisionSource = (count: UsAzSentenceCount) =>
      countFields(count, stages, "ACTIVE").find(
        (f) => f.label === "Community supervision",
      )?.source;
    expect(supervisionSource(rootCount)).toBe("ACIS · term ÷ 7");
    expect(
      supervisionSource({ ...rootCount, communitySupervisionDays: null }),
    ).toBe("ACIS");
  });

  it("flags only the jail credits ACIS disagrees on", () => {
    const flagged = countFields(rootCount, stages, "ACTIVE").filter(
      (f) => f.isFlagged,
    );
    expect(flagged.map((f) => f.label)).toEqual(["Jail credits"]);
    expect(
      countFields(consecutiveCount, stages, "PENDING").some((f) => f.isFlagged),
    ).toBe(false);
  });
});

describe("structure text", () => {
  it("writes a chain with a concurrent stage and notes the controlling count", () => {
    expect(structureLine(stages)).toBe("Count 1 → (Count 2 ∥ Count 3)");
    expect(structureNote({ stages: [[1]], controllingCount: 1 })).toBe(
      "Single count · Count 1 is the controlling sentence.",
    );
  });
});
