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

import { pluralize } from "~utils";

import { UsAzCalculatedDate, UsAzResidentDetail } from "../types";
import {
  daysBetween,
  formatIsoDate,
  RELEASE_STATUS_LABELS,
} from "../utils/formatting";
import {
  AcisPill,
  AsOfPill,
  Card,
  Cell,
  DateTypeDerivation,
  DateTypeLabel,
  DateValue,
  EarliestRelease,
  EarliestReleaseDate,
  EarliestReleaseHeadline,
  EarliestReleaseNote,
  EarliestReleasePill,
  HeaderCell,
  Row,
  Section,
  SectionHeader,
  SectionTitle,
  StatusPill,
  Table,
} from "./calculationStyles";

const NO_DATE = "—";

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

/**
 * The sentence calculation: the earliest release on top, then every release
 * date with its status, our date, and ACIS's, as the Time Comp prototype's
 * table view lays it out. When the drug possession release track applies,
 * the main column shows the standard track's date and a second column shows
 * the DPR date, which is the date that applies.
 *
 * @param resident The resident whose calculation this is.
 */
export function SentenceCalculationSection({
  resident,
}: {
  resident: UsAzResidentDetail;
}) {
  const { calculation, earliestRelease } = resident;
  const hasDprColumn = calculation.isDprApplied;

  return (
    <Section>
      <SectionHeader>
        <SectionTitle>Sentence calculation</SectionTitle>
        <AsOfPill>
          Calculated as of {formatIsoDate(calculation.calculatedAsOf)} · ACIS
          synced {formatIsoDate(calculation.acisSyncedDate)}
        </AsOfPill>
      </SectionHeader>
      <Card>
        <EarliestRelease>
          <EarliestReleasePill>
            Earliest release · {RELEASE_STATUS_LABELS[earliestRelease.status]}
          </EarliestReleasePill>
          <EarliestReleaseHeadline>
            {earliestRelease.label}{" "}
            <EarliestReleaseDate>
              · {formatIsoDate(earliestRelease.date)}
            </EarliestReleaseDate>
          </EarliestReleaseHeadline>
          {earliestRelease.note && (
            <EarliestReleaseNote>{earliestRelease.note}</EarliestReleaseNote>
          )}
        </EarliestRelease>
        <Table>
          <thead>
            <tr>
              <HeaderCell>Date type</HeaderCell>
              <HeaderCell>Status</HeaderCell>
              <HeaderCell $align="right">
                {hasDprColumn ? "Standard" : "Recidiviz"}
              </HeaderCell>
              {hasDprColumn && (
                <HeaderCell $align="right">DPR (applies)</HeaderCell>
              )}
              <HeaderCell>ACIS</HeaderCell>
            </tr>
          </thead>
          <tbody>
            {calculation.dates.map((row) => (
              <DateRow
                key={row.key}
                row={row}
                isEarliest={row.key === earliestRelease.type}
                hasDprColumn={hasDprColumn}
              />
            ))}
          </tbody>
        </Table>
      </Card>
    </Section>
  );
}
