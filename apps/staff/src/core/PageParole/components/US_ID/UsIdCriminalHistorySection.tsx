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

import { spacing, typography } from "@recidiviz/design-system";
import { rem } from "polished";
import styled from "styled-components";

import { ParoleReportProsecutorContact } from "~datatypes";
import { palette } from "~design-system";

import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import {
  CriminalHistoryCaseFields,
  ResolvedCriminalHistory,
} from "../../../../ParoleStore/report/criminalHistory";
import { ResolvedRow } from "../../../../ParoleStore/report/resolveSection";
import { ParoleSectionTitle } from "../ParoleCaseProfileStyles";
import { formatReportDate } from "./report/reportDate";
import { ReportDateInput } from "./report/ReportDateInput";
import { ReportLongTextField } from "./report/ReportLongTextField";
import { ReportRadioGroup, ReportRadioOption } from "./report/ReportRadioGroup";
import { ReportRowColumn } from "./report/reportRowColumn";
import { ReportRowList } from "./report/ReportRowList";
import { ReportRowValues } from "./report/reportRowValues";
import { ReportTextInput } from "./report/ReportTextInput";
import { Removal } from "./report/useRemoveWithUndo";

// The section's text fields, which save as the PHI types.
type TextField = "detainersWarrantsNoContactOrders" | "prosecutorComment";

// The data sheet's character limits.
export const JURISDICTION_MAX_LENGTH = 150;
export const CRIME_MAX_LENGTH = 250;
export const DISPOSITION_MAX_LENGTH = 250;
export const DETAINERS_MAX_LENGTH = 1000;
export const PROSECUTOR_COMMENT_MAX_LENGTH = 1500;

export const PROSECUTOR_CONTACT_OPTIONS: ReadonlyArray<
  ReportRadioOption<ParoleReportProsecutorContact>
> = [
  {
    value: "NOT_CONTACTED",
    label: "Prosecutor's office was not contacted in this case",
  },
  {
    value: "CONTACTED_WITH_COMMENT",
    label:
      "Prosecutor's office was contacted and they provided the following comment",
  },
  {
    value: "CONTACTED_NO_RESPONSE",
    label:
      "Prosecutor's office was contacted but a response was not provided in time for this report's submission",
  },
];

// Stacks the heading, the table, and the fields below it 24px apart.
const Body = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.lg)};
`;

const Heading = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.sm)};
`;

const Subtitle = styled.p`
  ${typography.Sans14}
  margin: 0;
  color: ${palette.pine1};
`;

// The criminal history table's columns, in the order the design shows them.
export const CRIMINAL_HISTORY_COLUMNS: ReadonlyArray<
  ReportRowColumn<CriminalHistoryCaseFields>
> = [
  {
    header: "Date / Disposition date",
    fields: ["date"],
    width: "11rem",
    display: ({ date }) => date && formatReportDate(date),
    input: ({ values, onChange, label, disabled }) => (
      <ReportDateInput
        value={values.date}
        onChange={(date) => onChange({ date })}
        label={label}
        disabled={disabled}
      />
    ),
  },
  {
    header: "Jurisdiction / Case number",
    fields: ["jurisdictionAndCaseNumber"],
    width: "13rem",
    display: ({ jurisdictionAndCaseNumber }) => jurisdictionAndCaseNumber,
    input: ({ values, onChange, label, disabled }) => (
      <ReportTextInput
        value={values.jurisdictionAndCaseNumber}
        onChange={(jurisdictionAndCaseNumber) =>
          onChange({ jurisdictionAndCaseNumber })
        }
        label={label}
        maxLength={JURISDICTION_MAX_LENGTH}
        disabled={disabled}
      />
    ),
  },
  {
    header: "Crime",
    fields: ["crime"],
    display: ({ crime }) => crime,
    input: ({ values, onChange, label, disabled }) => (
      <ReportTextInput
        value={values.crime}
        onChange={(crime) => onChange({ crime })}
        label={label}
        maxLength={CRIME_MAX_LENGTH}
        rows={3}
        disabled={disabled}
      />
    ),
  },
  {
    header: "Disposition",
    fields: ["disposition"],
    display: ({ disposition }) => disposition,
    input: ({ values, onChange, label, disabled }) => (
      <ReportTextInput
        value={values.disposition}
        onChange={(disposition) => onChange({ disposition })}
        label={label}
        maxLength={DISPOSITION_MAX_LENGTH}
        rows={3}
        disabled={disabled}
      />
    ),
  },
];

// The note under the heading. In edit mode it tells the PHI how to mark a
// crime's severity; a reader of the report gets the same rule as a key.
const SUBTITLE_BY_MODE: Record<ParoleBoardReportMode, string> = {
  EDIT: "Use (F) to denote felonies and (U) to denote crimes with unknown severity. Everything else will be considered a misdemeanor.",
  READ: "Crimes listed below are misdemeanors, unless noted with a (F) for felony or (U) for an unknown severity.",
};

/**
 * US_ID's Criminal History card: the resident's criminal history as the PHI
 * types it, one row per case, then the PHI's notes on detainers, warrants,
 * and no contact orders, then whether the prosecutor's office commented. The
 * PHI adds and edits a case in a modal and saves it with the modal's button.
 * The boxes save as the PHI types, and the answer about the prosecutor's
 * office saves when the PHI picks it. The comment box shows directly below
 * the CONTACTED_WITH_COMMENT answer while it's picked.
 *
 * @param mode - EDIT or READ. The report presenter picks it.
 * @param history - The resolved Criminal History section.
 * @param onSaveText - Saves one box's text, or null when the PHI emptied it.
 * @param onSaveProsecutorContact - Saves the answer the PHI picked about the
 *   prosecutor's office.
 * @param onSaveCase - Saves a case's changed values. A new case's first save
 *   creates it. A null value clears the field.
 * @param onRemoveCase - Starts removing a case and returns the write and its
 *   undo, as ParoleBoardReportPresenter.removeRow does.
 * @param isMissing - Whether a case's field is required and empty, which read
 *   mode marks Missing.
 */
export function UsIdCriminalHistorySection({
  mode,
  history,
  onSaveText,
  onSaveProsecutorContact,
  onSaveCase,
  onRemoveCase,
  isMissing,
}: {
  mode: ParoleBoardReportMode;
  history: ResolvedCriminalHistory;
  onSaveText: (field: TextField, value: string | null) => Promise<void>;
  onSaveProsecutorContact: (
    value: ParoleReportProsecutorContact,
  ) => Promise<void>;
  onSaveCase: (
    rowId: string,
    changes: Partial<ReportRowValues<CriminalHistoryCaseFields>>,
  ) => Promise<void>;
  onRemoveCase: (row: ResolvedRow<CriminalHistoryCaseFields>) => Removal;
  isMissing?: (
    field: keyof CriminalHistoryCaseFields,
    rowId: string,
  ) => boolean;
}) {
  const { fields } = history;

  return (
    <Body>
      <Heading>
        <ParoleSectionTitle>Criminal History</ParoleSectionTitle>
        <Subtitle>{SUBTITLE_BY_MODE[mode]}</Subtitle>
      </Heading>
      <ReportRowList
        mode={mode}
        rows={history.rows}
        columns={CRIMINAL_HISTORY_COLUMNS}
        itemName="Case"
        emptyState="No criminal history entered"
        onSave={onSaveCase}
        onRemove={onRemoveCase}
        isMissing={isMissing}
      />
      <ReportLongTextField
        mode={mode}
        label="Detainers/Warrants/No Contact Orders"
        value={fields.detainersWarrantsNoContactOrders.value}
        onSave={(value) =>
          onSaveText("detainersWarrantsNoContactOrders", value)
        }
        maxLength={DETAINERS_MAX_LENGTH}
      />
      <ReportRadioGroup
        mode={mode}
        label="Prosecutor's Comments"
        options={PROSECUTOR_CONTACT_OPTIONS}
        value={fields.prosecutorContact.value}
        onSave={onSaveProsecutorContact}
        details={{
          CONTACTED_WITH_COMMENT: (
            <ReportLongTextField
              mode={mode}
              label="Prosecutor's comment"
              hideLabel
              value={fields.prosecutorComment.value}
              onSave={(value) => onSaveText("prosecutorComment", value)}
              maxLength={PROSECUTOR_COMMENT_MAX_LENGTH}
              placeholder="Enter comments"
            />
          ),
        }}
      />
    </Body>
  );
}
