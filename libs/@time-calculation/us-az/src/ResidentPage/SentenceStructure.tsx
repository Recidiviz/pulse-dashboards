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

import { Fragment } from "react";

import { UsAzSentenceStructure } from "../types";
import { structureLine, structureNote } from "./countDerivations";
import {
  ConcurrentSeparator,
  CountBox,
  Stage,
  StageArrow,
  StageCounts,
  Stages,
  StructureLine,
  StructureStrip,
  StructureText,
} from "./currentSentencesStyles";

/**
 * The sentence structure: a box per count, stages joined by arrows, the
 * counts of a stage stacked in a dashed box, and the controlling count
 * filled, then the structure in one line with a note on which count controls.
 *
 * @param structure The sentence structure.
 */
export function SentenceStructure({
  structure,
}: {
  structure: UsAzSentenceStructure;
}) {
  return (
    <StructureStrip>
      <Stages role="group" aria-label="Sentence structure">
        {structure.stages.map((stage, index) => (
          <Stage key={stage.join("-")}>
            {index > 0 && <StageArrow aria-hidden>→</StageArrow>}
            <StageCounts $isConcurrent={stage.length > 1}>
              {stage.map((count, position) => (
                <Fragment key={count}>
                  {position > 0 && (
                    <ConcurrentSeparator>∥ concurrent</ConcurrentSeparator>
                  )}
                  <CountBox
                    $isControlling={count === structure.controllingCount}
                  >
                    Count {count}
                  </CountBox>
                </Fragment>
              ))}
            </StageCounts>
          </Stage>
        ))}
      </Stages>
      <StructureText>
        <StructureLine>{structureLine(structure.stages)}</StructureLine>
        <span>{structureNote(structure)}</span>
      </StructureText>
    </StructureStrip>
  );
}
