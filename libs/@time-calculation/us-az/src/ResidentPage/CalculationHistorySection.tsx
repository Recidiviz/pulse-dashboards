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

import { useId, useState } from "react";

import { formatIsoDate } from "~@time-calculation/common";
import { Button, Icon, IconSVG } from "~design-system";
import { pluralize } from "~utils";

import { UsAzHistoryEntry, UsAzHistoryEntryKind } from "../types";
import {
  DateInput,
  FilterChip,
  FilterChips,
  FilterLabel,
  FilterRow,
  HistoryActor,
  HistoryBody,
  HistoryChange,
  HistoryCount,
  HistoryDate,
  HistoryFrame,
  HistoryKind,
  HistoryList,
  HistoryNote,
  HistoryRow,
  HistorySummary,
  HistoryText,
  HistoryToggle,
} from "./calculationHistoryStyles";
import { Card, SectionTitle } from "./calculationStyles";

const KIND_LABELS: Record<UsAzHistoryEntryKind, string> = {
  ELIGIBILITY: "Eligibility",
  CREDITS: "Credits",
  DISCIPLINE: "Discipline",
  SENTENCE: "Sentence",
  COURT_DOCUMENT: "Court document",
  VIOLATOR: "Violator",
  RELEASE: "Release",
};

const ALL = "ALL";
type KindFilter = UsAzHistoryEntryKind | typeof ALL;

const AUTOMATIC = "Automatic";

/**
 * The kinds that appear in history, in the order they first appear, so the
 * chips offer only kinds the resident has.
 *
 * @param history The entries.
 */
function kindsIn(history: UsAzHistoryEntry[]): UsAzHistoryEntryKind[] {
  return history
    .map((entry) => entry.kind)
    .filter((kind, index, kinds) => kinds.indexOf(kind) === index);
}

/**
 * The resident's recalculation history, folded away until opened: every
 * change to their dates, newest first, with what each one moved. A From and
 * To date and a chip per kind narrow the list, as the Time Comp wireframe
 * lays it out, with the chips on their own line under the dates.
 *
 * @param history The entries, newest first.
 */
export function CalculationHistorySection({
  history,
}: {
  history: UsAzHistoryEntry[];
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [kind, setKind] = useState<KindFilter>(ALL);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const fromId = useId();
  const toId = useId();

  const shown = history.filter(
    (entry) =>
      (kind === ALL || entry.kind === kind) &&
      (fromDate === "" || entry.date >= fromDate) &&
      (toDate === "" || entry.date <= toDate),
  );
  const hasFilter = kind !== ALL || fromDate !== "" || toDate !== "";
  const clearFilters = () => {
    setKind(ALL);
    setFromDate("");
    setToDate("");
  };
  const filters: { value: KindFilter; label: string }[] = [
    { value: ALL, label: "All" },
    ...kindsIn(history).map((value) => ({ value, label: KIND_LABELS[value] })),
  ];
  const count = hasFilter
    ? `${shown.length} of ${history.length} events`
    : pluralize(history.length, "event");

  return (
    <Card>
      <SectionTitle>
        <HistoryToggle
          type="button"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
        >
          <span>
            Recalculation history <HistoryCount>{count}</HistoryCount>
          </span>
          <Icon kind={IconSVG["DownChevron"]} size={12} aria-hidden="true" />
        </HistoryToggle>
      </SectionTitle>
      {isOpen && history.length === 0 && (
        <HistoryNote>No recalculation history yet.</HistoryNote>
      )}
      {isOpen && history.length > 0 && (
        <HistoryBody>
          <FilterRow>
            <FilterLabel htmlFor={fromId}>From</FilterLabel>
            <FilterLabel htmlFor={toId}>To</FilterLabel>
            <span />
            <DateInput
              id={fromId}
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
            <DateInput
              id={toId}
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
            <span>
              {hasFilter && (
                <Button kind="link" onClick={clearFilters}>
                  Clear filters
                </Button>
              )}
            </span>
          </FilterRow>
          <FilterChips role="group" aria-label="Show entries of one kind">
            {filters.map(({ value, label }) => (
              <FilterChip
                key={value}
                type="button"
                $isActive={kind === value}
                aria-pressed={kind === value}
                onClick={() => setKind(value)}
              >
                {label}
              </FilterChip>
            ))}
          </FilterChips>
          <HistoryFrame>
            <HistoryList aria-label="Recalculation history entries">
              {shown.map((entry) => (
                <HistoryRow key={`${entry.date} ${entry.summary}`}>
                  <HistoryDate>{formatIsoDate(entry.date)}</HistoryDate>
                  <span>
                    <HistoryKind>{KIND_LABELS[entry.kind]}</HistoryKind>
                  </span>
                  <HistoryText>
                    <HistorySummary>{entry.summary}</HistorySummary>
                    {entry.changes.map((change) => (
                      <HistoryChange key={change}>{change}</HistoryChange>
                    ))}
                  </HistoryText>
                  <HistoryActor>{entry.actor ?? AUTOMATIC}</HistoryActor>
                </HistoryRow>
              ))}
            </HistoryList>
            {shown.length === 0 && (
              <HistoryNote>No entries match these filters.</HistoryNote>
            )}
          </HistoryFrame>
        </HistoryBody>
      )}
    </Card>
  );
}
