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

import { useState } from "react";

import { formatIsoDate } from "~@time-calculation/common";
import { Button } from "~design-system";

import {
  UsAzConditionOutcome,
  UsAzEligibilityChecklist,
  UsAzEligibilityCondition,
  UsAzReleaseStatus,
  UsAzViolatorStatus,
} from "../types";
import { RELEASE_STATUS_LABELS } from "../utils/formatting";
import { StatusPill } from "./calculationStyles";
import {
  ChecklistHeader,
  ChecklistMeta,
  ChecklistPanel,
  ChecklistSummary,
  ChecklistTally,
  ChecklistTitle,
  ConditionMark,
  ConditionResult,
  ConditionRow,
  ConditionSource,
  EligibilityNote,
} from "./eligibilityStyles";

const OUTCOME_MARKS: Record<UsAzConditionOutcome, string> = {
  MET: "✓",
  PENDING: "!",
  NOT_MET: "✕",
};

const OUTCOME_LABELS: Record<UsAzConditionOutcome, string> = {
  MET: "Met",
  PENDING: "Pending",
  NOT_MET: "Not met",
};

/**
 * The summary names the condition, not its met form: "Transition agreement",
 * not "Transition agreement signed".
 */
const MET_FORM_SUFFIX = / (signed|approved|medium or lower)$/;

/**
 * The checklist's status: not eligible when any condition is not met,
 * tentative when any is pending, otherwise eligible.
 *
 * @param conditions The checklist's conditions.
 */
function checklistStatus(
  conditions: UsAzEligibilityCondition[],
): UsAzReleaseStatus {
  if (conditions.some((c) => c.outcome === "NOT_MET")) return "NOT_ELIGIBLE";
  if (conditions.some((c) => c.outcome === "PENDING")) return "TENTATIVE";
  return "ELIGIBLE";
}

/**
 * The counts by outcome, such as "7 met · 1 pending". The not-met count
 * appears only when there is one.
 *
 * @param conditions The checklist's conditions.
 */
function checklistTally(conditions: UsAzEligibilityCondition[]): string {
  const count = (outcome: UsAzConditionOutcome) =>
    conditions.filter((c) => c.outcome === outcome).length;
  const parts = [`${count("MET")} met`, `${count("PENDING")} pending`];
  const notMet = count("NOT_MET");
  if (notMet > 0) parts.push(`${notMet} not met`);
  return parts.join(" · ");
}

/**
 * The not-met and pending conditions and their owner, such as "Not met: No
 * active detainers — ICE detainer lodged · Pending: Transition agreement —
 * Not yet signed · Owner: CO III". Null when every condition is met.
 *
 * @param checklist The checklist.
 */
function checklistSummary(checklist: UsAzEligibilityChecklist): string | null {
  const group = (outcome: UsAzConditionOutcome, heading: string) => {
    const items = checklist.conditions
      .filter((c) => c.outcome === outcome)
      .map((c) => `${c.label.replace(MET_FORM_SUFFIX, "")} — ${c.result}`);
    return items.length > 0 ? `${heading}: ${items.join("; ")}` : null;
  };
  const groups = [group("NOT_MET", "Not met"), group("PENDING", "Pending")];
  if (groups.every((g) => g === null)) return null;
  return [
    ...groups.filter((g) => g !== null),
    `Owner: ${checklist.owner}`,
  ].join(" · ");
}

/**
 * One checklist: its title, tally, and status in the header, a row per
 * condition, and the open conditions summarized at the foot.
 *
 * @param checklist The checklist.
 */
function Checklist({ checklist }: { checklist: UsAzEligibilityChecklist }) {
  const status = checklistStatus(checklist.conditions);
  const summary = checklistSummary(checklist);
  return (
    <ChecklistPanel aria-label={checklist.title}>
      <ChecklistHeader>
        <ChecklistTitle>{checklist.title}</ChecklistTitle>
        <ChecklistMeta>
          <ChecklistTally>
            {checklistTally(checklist.conditions)}
          </ChecklistTally>
          <StatusPill $status={status}>
            {RELEASE_STATUS_LABELS[status]}
          </StatusPill>
        </ChecklistMeta>
      </ChecklistHeader>
      {checklist.conditions.map((condition) => (
        <ConditionRow key={condition.label}>
          <ConditionMark
            $outcome={condition.outcome}
            role="img"
            aria-label={OUTCOME_LABELS[condition.outcome]}
          >
            {OUTCOME_MARKS[condition.outcome]}
          </ConditionMark>
          <span>{condition.label}</span>
          <ConditionResult $isMet={condition.outcome === "MET"}>
            {condition.result}
          </ConditionResult>
          <ConditionSource>{condition.source}</ConditionSource>
        </ConditionRow>
      ))}
      {summary && <ChecklistSummary>{summary}</ChecklistSummary>}
    </ChecklistPanel>
  );
}

/**
 * The "Show eligibility" toggle under the dates and what it reveals: the
 * eligibility checklists, a note that early release does not apply for a
 * violator, or a note that no checklists exist yet. Closed until clicked.
 *
 * @param checklists The resident's checklists, in order.
 * @param violator The resident's violator status, or null.
 */
export function EligibilityChecklists({
  checklists,
  violator,
}: {
  checklists: UsAzEligibilityChecklist[];
  violator: UsAzViolatorStatus | null;
}) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <div>
        <Button
          kind="link"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
        >
          {isOpen ? "Hide eligibility" : "Show eligibility"}
        </Button>
      </div>
      {isOpen && violator && (
        <EligibilityNote>
          Early release eligibility (STP, CSBD) does not apply: community
          supervision revoked {formatIsoDate(violator.revokedOn)}. Resident
          serves to sentence expiration.
        </EligibilityNote>
      )}
      {isOpen && !violator && checklists.length === 0 && (
        <EligibilityNote>No eligibility checklists yet.</EligibilityNote>
      )}
      {isOpen &&
        !violator &&
        checklists.map((checklist) => (
          <Checklist key={checklist.title} checklist={checklist} />
        ))}
    </>
  );
}
