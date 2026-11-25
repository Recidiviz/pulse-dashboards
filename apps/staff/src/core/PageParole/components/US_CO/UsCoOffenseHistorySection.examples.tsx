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

import { useEffect, useRef } from "react";

import { createFakeHost } from "~@parole-board/common/testing";
import {
  ParoleCase,
  paroleCasesFixtureByState,
  ParoleOffense,
} from "~datatypes";

import { UsCoOffenseHistorySection } from "./UsCoOffenseHistorySection";

// Required by the custom CSF indexer. Title auto-derives from the file path.
export default {};

const FIXTURE_CASE = paroleCasesFixtureByState.US_CO["45821"];

const PRIOR_CONVICTIONS = [
  "Theft",
  "Second Degree Burglary",
  "Criminal Mischief",
  "Possession of a Controlled Substance",
  "Third Degree Assault",
  "Forgery",
];

/**
 * Synthetic prior convictions, newest first, one year apart. Every other one
 * has a description, so both card shapes show.
 */
function buildPriors(count: number): Array<ParoleOffense> {
  return Array.from({ length: count }, (_, i) => ({
    county: "Sample County",
    docket: `SAMPLE-${String(i + 1).padStart(4, "0")}`,
    conviction: PRIOR_CONVICTIONS[i % PRIOR_CONVICTIONS.length],
    classFelony: `Felony Class ${(i % 3) + 4}`,
    sentence: `${(i % 4) + 1}y 0m 0d`,
    dateOfOffense: `${2019 - i}-03-14`,
    convictionDate: `${2019 - i}-09-02`,
    offenseNarrative:
      i % 2 === 0
        ? "Sample description of the prior offense, written for this example."
        : undefined,
  }));
}

function caseWithPriors(count: number): ParoleCase {
  return {
    ...FIXTURE_CASE,
    offenseHistory: {
      ...FIXTURE_CASE.offenseHistory,
      priorOffenses: buildPriors(count),
    },
  };
}

function OffenseHistory({ priorCount }: { priorCount: number }) {
  return (
    <div style={{ width: 1000, padding: 24 }}>
      <UsCoOffenseHistorySection
        caseDetail={caseWithPriors(priorCount)}
        analytics={createFakeHost().analyticsStore}
      />
    </div>
  );
}

export const FiveOrFewerPriors = () => <OffenseHistory priorCount={5} />;

export const MoreThanTenPriors = () => <OffenseHistory priorCount={12} />;

/**
 * Opens the prior convictions toggle as the example loads. The ref keeps a
 * second effect run, as in StrictMode, from closing it again.
 */
export const MoreThanTenPriorsExpanded = () => {
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    document
      .querySelector<HTMLButtonElement>("button[aria-expanded='false']")
      ?.click();
  }, []);
  return <OffenseHistory priorCount={12} />;
};
