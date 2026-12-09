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

import {
  daysBetween,
  formatIsoDate,
  SyncedLabel,
} from "~@time-calculation/common";
import { pluralize } from "~utils";

import { UsAzCalculatedDate, UsAzDateKey, UsAzResidentDetail } from "../types";
import { RELEASE_STATUS_LABELS } from "../utils/formatting";
import {
  AcisPill,
  Card,
  Cell,
  DateCard,
  DateCardAbbreviation,
  DateCardAcis,
  DateCardDate,
  DateCardDerivation,
  DateCardGrid,
  DateCardName,
  DateCardStandard,
  DateTypeDerivation,
  DateTypeLabel,
  DateValue,
  EarliestReleaseDate,
  EarliestReleasePill,
  HeaderCell,
  HeaderControls,
  Row,
  SectionTitle,
  SectionTitleRow,
  StatusPill,
  SubsectionCaption,
  SubsectionHeading,
  SubsectionTitle,
  Table,
  ViewSwitch,
  ViewSwitchButton,
  VisuallyHidden,
} from "./calculationStyles";
import { EligibilityChecklists } from "./EligibilityChecklists";

const NO_DATE = "—";

/** The two ways the dates can be laid out. */
type CalculationView = "TABLE" | "CARDS";

const VIEW_LABELS: Record<CalculationView, string> = {
  TABLE: "Table",
  CARDS: "Cards",
};

const ABBREVIATION_SUFFIX = / \([A-Z]+\)$/;

/**
 * The date's name without its trailing abbreviation, such as "Standard
 * transition" from "Standard transition (STP)".
 *
 * @param label The date's full label.
 */
function nameWithoutAbbreviation(label: string): string {
  return label.replace(ABBREVIATION_SUFFIX, "");
}

/**
 * What the date column prints when a row has no date: "Not eligible" when
 * the status is NOT_ELIGIBLE, otherwise a dash.
 *
 * @param row The date row.
 */
function missingDateText(row: UsAzCalculatedDate): string {
  return row.status === "NOT_ELIGIBLE" ? "Not eligible" : NO_DATE;
}

/**
 * The ACIS cell's text and whether ACIS disagrees with our date. A date ACIS
 * has and we do not counts as a disagreement.
 *
 * @param row The date row.
 */
function acisComparison(row: UsAzCalculatedDate): {
  text: string;
  isDifferent: boolean;
} {
  if (row.acisDate === null) return { text: NO_DATE, isDifferent: false };
  if (row.date === null) {
    return {
      text: `ACIS ${formatIsoDate(row.acisDate)} · no Recidiviz date`,
      isDifferent: true,
    };
  }
  const difference = daysBetween(row.date, row.acisDate);
  if (difference === 0) return { text: "✓ Matches ACIS", isDifferent: false };
  const direction = difference < 0 ? "earlier" : "later";
  return {
    text: `ACIS ${formatIsoDate(row.acisDate)} · ${pluralize(Math.abs(difference), "day")} ${direction}`,
    isDifferent: true,
  };
}

/**
 * One date row: the date type and how it is derived, its status, our date,
 * the DPR date when that track applies, and how ACIS compares.
 *
 * @param row The date row.
 * @param isEarliest Whether this is the resident's earliest release.
 * @param hasDprColumn Whether the table has the DPR column.
 */
function DateRow({
  row,
  isEarliest,
  hasDprColumn,
}: {
  row: UsAzCalculatedDate;
  isEarliest: boolean;
  hasDprColumn: boolean;
}) {
  const acis = acisComparison(row);
  const mainDate = hasDprColumn ? row.standardDate : row.date;
  return (
    <Row>
      <Cell>
        <DateTypeLabel $isEarliest={isEarliest}>{row.label}</DateTypeLabel>
        <DateTypeDerivation>{row.derivation}</DateTypeDerivation>
      </Cell>
      <Cell>
        <StatusPill $status={row.status}>
          {RELEASE_STATUS_LABELS[row.status]}
        </StatusPill>
      </Cell>
      <Cell $align="right">
        <DateValue $isEmphasized={false} $isMuted={mainDate === null}>
          {mainDate === null ? missingDateText(row) : formatIsoDate(mainDate)}
        </DateValue>
      </Cell>
      {hasDprColumn && (
        <Cell $align="right">
          <DateValue $isEmphasized $isMuted={row.date === null}>
            {row.date === null ? missingDateText(row) : formatIsoDate(row.date)}
          </DateValue>
        </Cell>
      )}
      <Cell>
        <AcisPill $isDifferent={acis.isDifferent}>{acis.text}</AcisPill>
      </Cell>
    </Row>
  );
}

/** What every layout of the dates needs. */
type DatesProps = {
  dates: UsAzCalculatedDate[];
  /** The key of the resident's earliest release, whose row or card is marked. */
  earliestKey: UsAzDateKey;
  isDprApplied: boolean;
};

/**
 * The dates as a table, one row per date.
 *
 * @param dates The dates, in order.
 * @param earliestKey The earliest release's key.
 * @param isDprApplied Whether the DPR column shows.
 */
function DateTable({ dates, earliestKey, isDprApplied }: DatesProps) {
  return (
    <Table>
      <thead>
        <tr>
          <HeaderCell>Date type</HeaderCell>
          <HeaderCell>Status</HeaderCell>
          <HeaderCell $align="right">
            {isDprApplied ? "Standard" : "Recidiviz"}
          </HeaderCell>
          {isDprApplied && (
            <HeaderCell $align="right">DPR (applies)</HeaderCell>
          )}
          <HeaderCell>ACIS</HeaderCell>
        </tr>
      </thead>
      <tbody>
        {dates.map((row) => (
          <DateRow
            key={row.key}
            row={row}
            isEarliest={row.key === earliestKey}
            hasDprColumn={isDprApplied}
          />
        ))}
      </tbody>
    </Table>
  );
}

/**
 * The dates as cards side by side: the abbreviation and name, the date that
 * applies, the standard date under it when the DPR track applies, the status,
 * the ACIS comparison, and how the date is derived.
 *
 * @param dates The dates, in order.
 * @param earliestKey The earliest release's key.
 * @param isDprApplied Whether the DPR track's date is the one that applies.
 */
function DateCards({ dates, earliestKey, isDprApplied }: DatesProps) {
  return (
    <DateCardGrid>
      {dates.map((row) => {
        const acis = acisComparison(row);
        const isEarliest = row.key === earliestKey;
        return (
          <DateCard key={row.key} $isEarliest={isEarliest}>
            {isEarliest && <VisuallyHidden>Earliest release</VisuallyHidden>}
            <div>
              <DateCardAbbreviation>
                {row.key}
                {isDprApplied && " · DPR"}
              </DateCardAbbreviation>
              <DateCardName>{nameWithoutAbbreviation(row.label)}</DateCardName>
            </div>
            <DateCardDate $isMuted={row.date === null}>
              {row.date === null
                ? missingDateText(row)
                : formatIsoDate(row.date)}
            </DateCardDate>
            {isDprApplied && (
              <DateCardStandard>
                Standard:{" "}
                {row.standardDate === null
                  ? missingDateText(row)
                  : formatIsoDate(row.standardDate)}
              </DateCardStandard>
            )}
            <div>
              <StatusPill $status={row.status}>
                {RELEASE_STATUS_LABELS[row.status]}
              </StatusPill>
            </div>
            <DateCardAcis $isDifferent={acis.isDifferent}>
              {acis.text}
            </DateCardAcis>
            <DateCardDerivation>{row.derivation}</DateCardDerivation>
          </DateCard>
        );
      })}
    </DateCardGrid>
  );
}

/**
 * The sentence calculation card: the earliest release, then every release
 * date with its status and ACIS's date, as a table or as cards, then the
 * eligibility checklists behind a toggle. The DPR handling of each layout is
 * documented on DateTable and DateCards.
 *
 * @param resident The resident whose calculation this is.
 */
export function SentenceCalculationSection({
  resident,
}: {
  resident: UsAzResidentDetail;
}) {
  const { calculation, earliestRelease } = resident;
  const [view, setView] = useState<CalculationView>("TABLE");
  const datesProps: DatesProps = {
    dates: calculation.dates,
    earliestKey: earliestRelease.type,
    isDprApplied: calculation.isDprApplied,
  };

  return (
    <Card>
      <SectionTitleRow>
        <SectionTitle>Sentence calculation</SectionTitle>
        <HeaderControls>
          <ViewSwitch role="group" aria-label="Layout">
            {(Object.keys(VIEW_LABELS) as CalculationView[]).map((option) => (
              <ViewSwitchButton
                key={option}
                type="button"
                aria-pressed={view === option}
                $isActive={view === option}
                onClick={() => setView(option)}
              >
                {VIEW_LABELS[option]}
              </ViewSwitchButton>
            ))}
          </ViewSwitch>
          <SyncedLabel>
            Calculated as of {formatIsoDate(calculation.calculatedAsOf)} · ACIS
            synced {formatIsoDate(calculation.acisSyncedDate)}
          </SyncedLabel>
        </HeaderControls>
      </SectionTitleRow>
      <SubsectionHeading>
        <EarliestReleasePill>
          Earliest release · {RELEASE_STATUS_LABELS[earliestRelease.status]}
        </EarliestReleasePill>
        <SubsectionTitle>
          {earliestRelease.label}{" "}
          <EarliestReleaseDate>
            · {formatIsoDate(earliestRelease.date)}
          </EarliestReleaseDate>
        </SubsectionTitle>
        {earliestRelease.note && (
          <SubsectionCaption>{earliestRelease.note}</SubsectionCaption>
        )}
      </SubsectionHeading>
      {view === "TABLE" ? (
        <DateTable {...datesProps} />
      ) : (
        <DateCards {...datesProps} />
      )}
      <EligibilityChecklists
        checklists={resident.eligibility}
        violator={resident.violator}
      />
    </Card>
  );
}
