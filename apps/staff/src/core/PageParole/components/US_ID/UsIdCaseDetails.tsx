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

import { spacing } from "@recidiviz/design-system";
import { rem } from "polished";
import styled from "styled-components";

import {
  ParoleReportPsychologicalEvaluation,
  ParoleReportVictim,
} from "~datatypes";

import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { ResolvedOffenseInformation } from "../../../../ParoleStore/report/offenseInformation";
import {
  ParoleFactLabel,
  ParoleSubsection,
  ParoleSubsectionTitle,
} from "../ParoleCaseProfileStyles";
import { ReportDropdown, ReportDropdownOption } from "./report/ReportDropdown";

// Product will add more evaluation options later.
const PSYCHOLOGICAL_EVALUATION_OPTIONS: Array<
  ReportDropdownOption<ParoleReportPsychologicalEvaluation>
> = [{ value: "NONE", label: "None" }];

const VICTIM_OPTIONS: Array<ReportDropdownOption<ParoleReportVictim>> = [
  { value: "YES", label: "Yes" },
  { value: "NO", label: "No" },
];

const Fields = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${rem(spacing.md)} ${rem(spacing.xl)};
`;

const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.xs)};
  min-width: ${rem(280)};
`;

/**
 * Offense Information's Case Details, which open the PHI report: whether the
 * resident had a psychological evaluation, and whether the offenses had a
 * victim. Atlas has neither, so both start unset, and each saves when the PHI
 * picks an answer.
 *
 * @param mode - EDIT or READ. The report presenter picks it.
 * @param fields - The resolved Offense Information section's fields.
 * @param onSavePsychologicalEvaluation - Saves the evaluation answer the PHI
 *   picked.
 * @param onSaveVictim - Saves the victim answer the PHI picked.
 * @param isMissing - Whether an answer is required and unset, which read
 *   mode marks Missing.
 */
export function UsIdCaseDetails({
  mode,
  fields,
  onSavePsychologicalEvaluation,
  onSaveVictim,
  isMissing,
}: {
  mode: ParoleBoardReportMode;
  fields: ResolvedOffenseInformation["fields"];
  onSavePsychologicalEvaluation: (
    value: ParoleReportPsychologicalEvaluation,
  ) => Promise<void>;
  onSaveVictim: (value: ParoleReportVictim) => Promise<void>;
  isMissing?: (field: keyof ResolvedOffenseInformation["fields"]) => boolean;
}) {
  return (
    <ParoleSubsection>
      <ParoleSubsectionTitle>Case Details</ParoleSubsectionTitle>
      <Fields>
        <Field>
          <ParoleFactLabel>Psychological Evaluation</ParoleFactLabel>
          <ReportDropdown
            mode={mode}
            label="Psychological Evaluation"
            options={PSYCHOLOGICAL_EVALUATION_OPTIONS}
            value={fields.psychologicalEvaluation.value}
            onSave={onSavePsychologicalEvaluation}
            missing={isMissing?.("psychologicalEvaluation")}
          />
        </Field>
        <Field>
          <ParoleFactLabel>Victim</ParoleFactLabel>
          <ReportDropdown
            mode={mode}
            label="Victim"
            options={VICTIM_OPTIONS}
            value={fields.victim.value}
            onSave={onSaveVictim}
            missing={isMissing?.("victim")}
          />
        </Field>
      </Fields>
    </ParoleSubsection>
  );
}
