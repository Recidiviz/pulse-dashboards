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

import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { ResolvedField } from "../../../../ParoleStore/report/resolveSection";
import {
  ParoleFactLabel,
  ParoleSmallFactValue,
} from "../ParoleCaseProfileStyles";
import { formatDateLong } from "../shared";
import { MISSING_VALUE_TEXT } from "./report/constants";
import { ReportDateCell } from "./report/ReportEditableCells";
import { ReportMissingValue } from "./report/ReportMissingValue";

const LABEL = "Sentencing Date";

/**
 * An instant offense's Sentencing Date fact in the PHI report. It shows Atlas's
 * date until the PHI picks one, and the PHI's date after that, even if Atlas
 * changes its own. A date the PHI changed carries an Edited marker, whose
 * tooltip gives Atlas's current date, and a Revert to Atlas action. Clearing
 * the date is different from reverting it: a cleared date stays empty, while
 * a reverted one shows Atlas's date again.
 *
 * Edit mode is a ReportDateCell, so the date and the marker work the way they
 * do in the report's tables. In read mode it shows the date as plain text,
 * with no marker or actions, or Missing when the offense has no date.
 *
 * @param mode - EDIT or READ.
 * @param field - The offense's resolved sentencing date.
 * @param onSave - Saves the date the PHI picked, or null when they cleared it.
 * @param onRevert - Deletes the PHI's date so Atlas's shows again.
 * @param missing - Whether the date is empty, which read mode marks Missing.
 */
export function UsIdSentencingDate({
  mode,
  field,
  onSave,
  onRevert,
  missing = false,
}: {
  mode: ParoleBoardReportMode;
  field: ResolvedField<string>;
  onSave: (value: string | null) => Promise<void>;
  onRevert: () => Promise<void>;
  missing?: boolean;
}) {
  if (mode === "READ") {
    const date = field.value ? formatDateLong(field.value) : MISSING_VALUE_TEXT;
    return (
      <>
        <ParoleFactLabel>{LABEL}</ParoleFactLabel>
        <ParoleSmallFactValue>
          {missing ? <ReportMissingValue /> : date}
        </ParoleSmallFactValue>
      </>
    );
  }

  return (
    <>
      <ParoleFactLabel>{LABEL}</ParoleFactLabel>
      <ReportDateCell
        field={field}
        label={LABEL}
        onSave={onSave}
        onRevert={onRevert}
        // An instant offense always comes from Atlas.
        marksEdits
        describeAtlas={(date) =>
          date ? formatDateLong(date) : "no sentencing date"
        }
        dateFormat="MMMM d, yyyy"
      />
    </>
  );
}
