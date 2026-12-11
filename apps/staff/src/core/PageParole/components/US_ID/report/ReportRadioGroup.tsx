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
import { Fragment, KeyboardEvent, ReactNode, useId } from "react";
import styled from "styled-components";

import { palette, Radio, RadioGroup } from "~design-system";

import { ParoleBoardReportMode } from "../../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { AUTOSAVE_FAILED_MESSAGE, MISSING_VALUE_TEXT } from "./constants";
import { usePickedOption } from "./usePickedOption";

const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.sm)};
`;

const Label = styled.div`
  ${typography.Sans16}
  color: ${palette.slate70};
`;

// Holds what shows below the picked option, such as a comment box.
const OptionDetail = styled.div``;

// Each option is a bordered card, as the design draws them, and the picked
// one is highlighted.
const OptionCards = styled(RadioGroup)`
  padding: 0;
  gap: ${rem(spacing.sm)};

  /* The group outlines itself while a radio has keyboard focus. Typing in an
     option's detail isn't picking an option, so it gets no outline. */
  &:has(${OptionDetail} :focus-visible) {
    box-shadow: none;
  }

  .ds-radio {
    ${typography.Sans14}
    position: relative;
    box-sizing: border-box;
    width: 100%;
    padding: ${rem(spacing.md)};
    border: 1px solid ${palette.slate20};
    border-radius: ${rem(8)};
    color: ${palette.slate85};
  }

  .ds-radio:has(input:checked) {
    border-color: ${palette.pine4};
    background: ${palette.marble2};
  }

  .ds-radio__label {
    flex: 1;
    margin-bottom: 0;
  }

  /* Stretches the label over the whole card, padding included, so a click
     anywhere on the card picks the option. */
  .ds-radio__label::after {
    content: "";
    position: absolute;
    inset: 0;
  }
`;

const ReadValue = styled.div`
  ${typography.Sans14}
  color: ${palette.pine1};
`;

const ErrorText = styled.div`
  ${typography.Sans12}
  color: ${palette.signal.error};
`;

export type ReportRadioOption<Value extends string> = {
  value: Value;
  label: string;
};

// RadioGroup moves between options on the arrow, Home, and End keys pressed
// anywhere inside it. Keys pressed in an option's detail, such as arrows that
// move the cursor in a text box, stop here instead.
function keepKeysInDetail(event: KeyboardEvent) {
  event.stopPropagation();
}

/**
 * A labeled report field where the PHI picks one of a few options, each shown
 * in full beside a radio button, such as Criminal History's answer about the
 * prosecutor's office. Picking an option saves it. The field shows the latest
 * pick while its save is in flight, and an error if that save fails, in which
 * case picking again tries again. An option can have a detail, such as a
 * comment box, which shows directly below it while it's picked.
 *
 * In read mode it shows the picked option's label as plain text, followed by
 * that option's detail.
 *
 * @param mode - EDIT or READ. The report presenter picks it.
 * @param label - The field's visible label, such as "Prosecutor's Comments".
 * @param options - The options, in the order to show them.
 * @param value - The saved option, or null when the PHI hasn't picked one.
 * @param onSave - Saves the option the PHI picked.
 * @param details - What to show below an option while it's picked, keyed by
 *   the option's value. Options without one show nothing extra.
 */
export function ReportRadioGroup<Value extends string>({
  mode,
  label,
  options,
  value,
  onSave,
  details,
}: {
  mode: ParoleBoardReportMode;
  label: string;
  options: ReadonlyArray<ReportRadioOption<Value>>;
  value: Value | null;
  onSave: (value: Value) => Promise<void>;
  details?: Partial<Record<Value, ReactNode>>;
}) {
  const labelId = useId();
  const { shown, pick, saveFailed } = usePickedOption({ value, onSave });
  const shownDetail = shown === null ? undefined : details?.[shown];

  if (mode === "READ") {
    const shownLabel = options.find((option) => option.value === shown)?.label;
    return (
      <Field>
        <Label>{label}</Label>
        <ReadValue>{shownLabel ?? MISSING_VALUE_TEXT}</ReadValue>
        {shownDetail}
      </Field>
    );
  }

  return (
    <Field>
      <Label id={labelId}>{label}</Label>
      <OptionCards
        value={shown ?? undefined}
        // The group passes back one of the options' values.
        onChange={(picked) => pick(picked as Value)}
        ariaLabelledBy={labelId}
      >
        {options.map((option) => (
          <Fragment key={option.value}>
            <Radio value={option.value}>{option.label}</Radio>
            {option.value === shown && shownDetail && (
              <OptionDetail onKeyDown={keepKeysInDetail}>
                {shownDetail}
              </OptionDetail>
            )}
          </Fragment>
        ))}
      </OptionCards>
      {saveFailed && (
        <ErrorText role="alert">{AUTOSAVE_FAILED_MESSAGE}</ErrorText>
      )}
    </Field>
  );
}
