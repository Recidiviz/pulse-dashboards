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

import {
  UsAzCurrentSentences,
  UsAzResidentDetail,
  UsAzSentenceCount,
  UsAzSentenceStructure,
} from "../types";
import { Card, SectionTitle } from "./calculationStyles";
import {
  CaseNumber,
  ConcurrentSeparator,
  ControllingBanner,
  CountBox,
  CountChip,
  CountChips,
  CountGroup,
  CountGroupHeading,
  CountGroupTally,
  CountNumber,
  CountOffense,
  CountRelationship,
  CountRow,
  CountStatute,
  CountSummary,
  CountTitle,
  Stage,
  StageArrow,
  StageCounts,
  Stages,
  StructureLine,
  StructureStrip,
  StructureText,
} from "./currentSentencesStyles";

/** Where a count stands on the as-of date. */
type CountState = "ACTIVE" | "PENDING" | "COMPLETED";

const COUNT_STATE_LABELS: Record<CountState, string> = {
  ACTIVE: "Active",
  PENDING: "Pending",
  COMPLETED: "Completed",
};

/**
 * The count's state on asOfDate: pending before it begins, completed once its
 * earned release credit date has passed, otherwise active. A violator's counts
 * stay active, since the resident serves to the sentence's expiration.
 *
 * @param count The count.
 * @param asOfDate The ISO date the calculation stands at.
 * @param isViolator Whether the resident is a community supervision violator.
 */
function countState(
  count: UsAzSentenceCount,
  asOfDate: string,
  isViolator: boolean,
): CountState {
  if (count.beginDate > asOfDate) return "PENDING";
  if (!isViolator && count.earnedReleaseCreditDate < asOfDate) {
    return "COMPLETED";
  }
  return "ACTIVE";
}

/**
 * The structure in one line, such as "Count 1 → (Count 2 ∥ Count 3)".
 *
 * @param stages The counts served together at each stage.
 */
function structureLine(stages: number[][]): string {
  return stages
    .map((stage) =>
      stage.length > 1
        ? `(${stage.map((n) => `Count ${n}`).join(" ∥ ")})`
        : `Count ${stage[0]}`,
    )
    .join(" → ");
}

/**
 * Which count controls and, for a chain, how the later counts start.
 *
 * @param structure The sentence structure.
 */
function structureNote({ stages, controllingCount }: UsAzSentenceStructure) {
  return stages.length > 1
    ? `Count ${controllingCount} is the controlling sentence. Each later count begins on the ERCD of the count before it.`
    : `Single count · Count ${controllingCount} is the controlling sentence.`;
}

/**
 * The chips on a count's row: its sentencing era, 85% when the violent
 * offense rule applies, DPR when that track applies, and Pending while the
 * count has not started.
 *
 * @param count The count.
 * @param state The count's state.
 */
function countChips(count: UsAzSentenceCount, state: CountState): string[] {
  return [
    count.sentencingEra,
    count.isEightyFivePercent ? "85%" : null,
    count.isDpr ? "DPR" : null,
    state === "PENDING" ? "Pending" : null,
  ].filter((chip): chip is string => chip !== null);
}

/**
 * The sentence structure: a box per count, stages joined by arrows, the
 * counts of a stage boxed together, and the controlling count filled.
 *
 * @param structure The sentence structure.
 */
function SentenceStructure({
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

/**
 * One count's row: its number, offense, statute and class, how it relates to
 * the other counts, its chips, and its case number, under a banner when it
 * is the controlling sentence.
 *
 * @param count The count.
 * @param state The count's state.
 * @param isControlling Whether this is the controlling sentence.
 */
function CountSummaryRow({
  count,
  state,
  isControlling,
}: {
  count: UsAzSentenceCount;
  state: CountState;
  isControlling: boolean;
}) {
  return (
    <CountRow aria-label={`Count ${count.number}`}>
      {isControlling && (
        <ControllingBanner>▸ Controlling sentence</ControllingBanner>
      )}
      <CountSummary>
        <CountNumber>{count.number}</CountNumber>
        <CountTitle>
          <span>
            <CountOffense>{count.offense}</CountOffense>{" "}
            <CountStatute>
              A.R.S. {count.statute} · {count.felonyClass}
            </CountStatute>
          </span>
          <CountRelationship>{count.relationship}</CountRelationship>
          <CountChips>
            {countChips(count, state).map((chip) => (
              <CountChip key={chip}>{chip}</CountChip>
            ))}
          </CountChips>
        </CountTitle>
        <CaseNumber>Case # {count.caseNumber}</CaseNumber>
      </CountSummary>
    </CountRow>
  );
}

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
  const { structure, counts }: UsAzCurrentSentences = resident.sentences;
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
            <CountSummaryRow
              key={count.number}
              count={count}
              state={group.state}
              isControlling={count.number === structure.controllingCount}
            />
          ))}
        </CountGroup>
      ))}
    </Card>
  );
}
