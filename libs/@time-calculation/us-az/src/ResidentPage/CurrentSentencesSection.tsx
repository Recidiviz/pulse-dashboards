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

import { UsAzResidentDetail } from "../types";
import { Card, SectionTitle } from "./calculationStyles";
import { COUNT_STATE_LABELS, countState } from "./countDerivations";
import { CountRow } from "./CountRow";
import {
  CountGroup,
  CountGroupHeading,
  CountGroupTally,
} from "./currentSentencesStyles";
import { SentenceStructure } from "./SentenceStructure";

/**
 * The resident's current sentences: the structure strip, then the counts
 * grouped as active, pending, and completed, as the Time Comp prototype lays
 * them out.
 *
 * @param resident The resident whose sentences these are.
 */
export function CurrentSentencesSection({
  resident,
}: {
  resident: UsAzResidentDetail;
}) {
  const { structure, counts } = resident.sentences;
  const asOfDate = resident.calculation.calculatedAsOf;
  const isViolator = resident.violator !== null;
  const statesByCount = new Map(
    counts.map((count) => [count, countState(count, asOfDate, isViolator)]),
  );
  const groups = (["ACTIVE", "PENDING", "COMPLETED"] as const)
    .map((state) => ({
      state,
      counts: counts.filter((count) => statesByCount.get(count) === state),
    }))
    .filter((group) => group.counts.length > 0);

  return (
    <Card>
      <SectionTitle>Current sentences</SectionTitle>
      <SentenceStructure structure={structure} />
      {groups.map((group) => (
        <CountGroup key={group.state}>
          <CountGroupHeading>
            {COUNT_STATE_LABELS[group.state]}{" "}
            <CountGroupTally>
              · {group.counts.length}{" "}
              {group.counts.length === 1 ? "sentence" : "sentences"}
            </CountGroupTally>
          </CountGroupHeading>
          {group.counts.map((count) => (
            <CountRow
              key={count.number}
              count={count}
              stages={structure.stages}
              state={group.state}
              isControlling={count.number === structure.controllingCount}
            />
          ))}
        </CountGroup>
      ))}
    </Card>
  );
}
