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

import { rem } from "polished";
import { ReactNode } from "react";
import styled from "styled-components";

import { formatIsoDate } from "~@time-calculation/common";
import { palette, spacing, typography } from "~design-system";

import { UsNvResidentDetail } from "../types";
import {
  describeDateDifference,
  formatShortMonthDate,
} from "../utils/formatting";
import { MainCard, MainCardHeading } from "./cardStyles";

type RegimeDates = NonNullable<UsNvResidentDetail["sb413Dates"]>;

const DATE_ROWS: Array<{ key: keyof RegimeDates; label: string }> = [
  { key: "bottomParoleEligibilityDate", label: "Bottom parole (BPED)" },
  { key: "paroleEligibilityDate", label: "Parole eligibility (PED)" },
  { key: "mandatoryParoleReleaseDate", label: "Mandatory parole (MPR)" },
  { key: "maxDischargeDate", label: "Max discharge (PEXD)" },
];

const Header = styled.div`
  align-items: baseline;
  display: flex;
  flex-wrap: wrap;
  gap: ${rem(spacing.sm)};
  justify-content: space-between;
  margin-bottom: ${rem(spacing.md)};
`;

const AsOf = styled.span`
  ${typography.Sans14}

  color: ${palette.slate80};
`;

const Table = styled.table`
  ${typography.Sans14}

  border-collapse: collapse;
  width: 100%;

  th,
  td {
    padding: ${rem(12)} ${rem(spacing.sm)} ${rem(12)} 0;
    text-align: left;
    vertical-align: top;
  }

  thead th {
    vertical-align: bottom;
  }

  tbody tr {
    border-top: 1px solid ${palette.slate10};
  }
`;

const DateHeader = styled.th`
  ${typography.Sans12}

  color: ${palette.slate80};
  font-weight: 500;
  text-transform: uppercase;
`;

const RegimeName = styled.span`
  ${typography.Sans16}

  color: ${palette.pine1};
  font-weight: 600;
`;

const Statute = styled.span`
  color: ${palette.slate80};
  font-weight: 400;
  margin-left: ${rem(spacing.sm)};
`;

const Source = styled.div`
  ${typography.Sans12}

  align-items: center;
  color: ${palette.slate80};
  display: flex;
  font-weight: 400;
  gap: ${rem(6)};

  svg {
    flex-shrink: 0;
  }
`;

/** The database icon marking dates that come from OSM. */
function OsmIcon() {
  return (
    <svg
      aria-hidden
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      stroke={palette.slate85}
      strokeWidth="1.3125"
    >
      <path d="M11.375 3.5C11.375 4.4665 9.41625 5.25 7 5.25C4.58375 5.25 2.625 4.4665 2.625 3.5C2.625 2.5335 4.58375 1.75 7 1.75C9.41625 1.75 11.375 2.5335 11.375 3.5Z" />
      <path d="M2.625 3.5V10.5C2.625 11.4625 4.55 12.25 7 12.25C9.45 12.25 11.375 11.4625 11.375 10.5V3.5M2.625 7C2.625 7.9625 4.55 8.75 7 8.75C9.45 8.75 11.375 7.9625 11.375 7" />
    </svg>
  );
}

/** The square-and-circle icon marking dates that Recidiviz calculates. */
function RecidivizIcon() {
  return (
    <svg
      aria-hidden
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill={palette.slate85}
    >
      <path d="M8.75 5.25H0.875V13.125H8.75V5.25Z" />
      <path d="M10.5 6.5625C12.1914 6.5625 13.5625 5.19137 13.5625 3.5C13.5625 1.80863 12.1914 0.4375 10.5 0.4375C8.80863 0.4375 7.4375 1.80863 7.4375 3.5C7.4375 5.19137 8.80863 6.5625 10.5 6.5625Z" />
    </svg>
  );
}

const RowLabel = styled.th`
  color: ${palette.slate80};
  font-weight: 400;
`;

const DateValue = styled.td`
  color: ${palette.pine1};
  font-weight: 500;
`;

const Difference = styled.div<{ $isEarlier: boolean }>`
  ${typography.Sans12}

  color: ${({ $isEarlier }) => ($isEarlier ? palette.pine4 : palette.slate80)};
  font-weight: 400;
  margin-top: ${rem(2)};
`;

/**
 * Returns how the dates table shows one date. It says "Can’t calculate" when
 * the regime has no dates, "Not applicable" when a LIFE, LWO, or DEATH sentence
 * rules the date out, and "None" when the resident has no such date.
 */
function formatReleaseDate(
  trackedDate: RegimeDates[keyof RegimeDates] | undefined,
) {
  if (!trackedDate) return "Can’t calculate";
  if (trackedDate.isNotApplicable) return "Not applicable";
  return trackedDate.date ? formatShortMonthDate(trackedDate.date) : "None";
}

/**
 * The dates table's column header for one regime, with the regime's name, its
 * statute, and where its dates come from.
 */
function RegimeHeader({
  name,
  statute,
  source,
  icon,
}: {
  name: string;
  statute: string;
  source: string;
  icon: ReactNode;
}) {
  return (
    <th scope="col">
      <RegimeName>
        {name}
        <Statute>{statute}</Statute>
      </RegimeName>
      <Source>
        {icon}
        {source}
      </Source>
    </th>
  );
}

type Props = {
  /** OSM's dates, or null when only SB 413 dates apply. */
  currentLawDates: RegimeDates | null;
  /** Null when the SB 413 dates couldn't be calculated. */
  sb413Dates: RegimeDates | null;
  /** When Recidiviz calculated the SB 413 dates, if it did. */
  whenCalculatedDate: string | null;
};

/**
 * The resident's four release dates under current law and under SB 413, side
 * by side, with how far each SB 413 date falls from its current-law date.
 */
export function ReleaseDatesCard({
  currentLawDates,
  sb413Dates,
  whenCalculatedDate,
}: Props) {
  return (
    <MainCard aria-labelledby="release-dates-heading">
      <Header>
        <MainCardHeading id="release-dates-heading">
          Release dates
        </MainCardHeading>
        {whenCalculatedDate && (
          <AsOf>Calculated as of {formatIsoDate(whenCalculatedDate)}</AsOf>
        )}
      </Header>
      <Table>
        <thead>
          <tr>
            <DateHeader scope="col">Date</DateHeader>
            {currentLawDates && (
              <RegimeHeader
                name="Current law"
                statute="NRS 209.4465"
                source="From OSM"
                icon={<OsmIcon />}
              />
            )}
            <RegimeHeader
              name="SB 413"
              statute="NRS 209.4467"
              source="Calculated by Recidiviz"
              icon={<RecidivizIcon />}
            />
          </tr>
        </thead>
        <tbody>
          {DATE_ROWS.map(({ key, label }) => {
            const trackedDate = sb413Dates?.[key];
            const date = trackedDate?.date ?? null;
            const currentLawDate = currentLawDates?.[key].date ?? null;
            const difference =
              date && currentLawDate
                ? describeDateDifference(currentLawDate, date)
                : null;

            return (
              <tr key={key}>
                <RowLabel scope="row">{label}</RowLabel>
                {currentLawDates && (
                  <DateValue>
                    {formatReleaseDate(currentLawDates[key])}
                  </DateValue>
                )}
                <DateValue>
                  {formatReleaseDate(trackedDate)}
                  {difference && (
                    <Difference $isEarlier={difference.isEarlier}>
                      <span aria-hidden>
                        {difference.isEarlier ? "↑" : "↓"}
                      </span>{" "}
                      {difference.text}
                    </Difference>
                  )}
                </DateValue>
              </tr>
            );
          })}
        </tbody>
      </Table>
    </MainCard>
  );
}
