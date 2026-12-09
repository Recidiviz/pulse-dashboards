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

import { UsAzSentenceCount } from "../types";
import { acisComparison, NO_DATE } from "../utils/acisComparison";
import { AcisPill } from "./calculationStyles";
import {
  AcisCell,
  AcisHeaderCell,
  CountTable,
  CountTableCell,
  CountTableFrame,
  CountTableHeaderCell,
  OperatorCell,
  WorksheetRow,
} from "./currentSentencesStyles";

/**
 * The count's worksheet: one row per line with its operator, label, value,
 * and how ACIS compares on the lines that produce a date. When the DPR track
 * applies, the main column shows the standard track's value and a DPR
 * column shows the value that applies, as the dates table does.
 *
 * @param count The count whose worksheet this is.
 */
export function WorksheetTab({ count }: { count: UsAzSentenceCount }) {
  const hasStandardColumn = count.isDpr;
  return (
    <CountTableFrame
      role="region"
      tabIndex={0}
      aria-label={`Count ${count.number} worksheet, scrolls sideways`}
    >
      <CountTable
        $minWidth={720}
        aria-label={`Count ${count.number} worksheet`}
      >
        <thead>
          <tr>
            <CountTableHeaderCell $width={28} aria-label="Operator" />
            <CountTableHeaderCell>Line</CountTableHeaderCell>
            <CountTableHeaderCell
              $align="right"
              $width={hasStandardColumn ? 128 : 160}
            >
              {hasStandardColumn ? "Standard" : "Recidiviz"}
            </CountTableHeaderCell>
            {hasStandardColumn && (
              <CountTableHeaderCell $align="right" $width={128}>
                DPR
              </CountTableHeaderCell>
            )}
            <AcisHeaderCell $width={hasStandardColumn ? 200 : 220}>
              ACIS
            </AcisHeaderCell>
          </tr>
        </thead>
        <tbody>
          {count.worksheet.map((line) => {
            const acis =
              line.date !== null || line.acisDate !== null
                ? acisComparison(line.date, line.acisDate)
                : null;
            return (
              <WorksheetRow key={line.label} $isTotal={line.isTotal}>
                <OperatorCell aria-hidden={line.operator === ""}>
                  {line.operator}
                </OperatorCell>
                <CountTableCell>{line.label}</CountTableCell>
                <CountTableCell $align="right">
                  {hasStandardColumn
                    ? line.standardValue ?? NO_DATE
                    : line.value}
                </CountTableCell>
                {hasStandardColumn && (
                  <CountTableCell $align="right">{line.value}</CountTableCell>
                )}
                <AcisCell>
                  {acis && (
                    <AcisPill $isDifferent={acis.isDifferent}>
                      {acis.text}
                    </AcisPill>
                  )}
                </AcisCell>
              </WorksheetRow>
            );
          })}
        </tbody>
      </CountTable>
    </CountTableFrame>
  );
}
