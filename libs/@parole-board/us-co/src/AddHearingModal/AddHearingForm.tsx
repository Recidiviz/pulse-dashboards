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

import { useStore } from "@tanstack/react-form";
import {
  createContext,
  useCallback,
  useContext,
  useId,
  useMemo,
  useState,
} from "react";
import ReactSelect, { components, type OptionProps } from "react-select";

import type {
  CalendarApiConfig,
  CalendarMonthRef,
  EntryDto,
} from "~@parole-board/common";

import { DayPicker } from "../DayPicker/DayPicker";
import { isAllowedDay } from "../model/isAllowedDay";
import {
  formatMonthDay,
  formatMonthName,
  formatMonthYear,
} from "../model/month";
import {
  DayLabel,
  Eyebrow,
  HEARING_SELECT_CLASS,
  HearingSelectFrame,
  Title,
} from "./AddHearingModal.styles";
import {
  allHearingOptions,
  hearingChoices,
  type HearingOption,
  type HearingOptionGroup,
} from "./hearingChoices";
import type { AddHearingFormApi } from "./useAddHearingForm";

export interface AddHearingFormProps {
  /** The form from useAddHearingForm, which holds the choice and the day. */
  form: AddHearingFormApi;
  month: CalendarMonthRef;
  /** The calendar config whose kinds, resources and weekdays it offers. */
  config: Pick<CalendarApiConfig, "kinds" | "resources" | "calendar">;
  /** The month's entries; choices already on the chosen day are disabled. */
  entries: readonly Pick<EntryDto, "date" | "slotKey">[];
}

/** Gives an option the name screen readers hear for it. */
const OptionNameContext = createContext<(option: HearingOption) => string>(
  ({ label }) => label,
);

/** react-select's option, with the name from OptionNameContext. */
function NamedOption(
  props: OptionProps<HearingOption, false, HearingOptionGroup>,
) {
  const optionName = useContext(OptionNameContext);
  return (
    <components.Option
      {...props}
      innerProps={{ ...props.innerProps, "aria-label": optionName(props.data) }}
    />
  );
}

/**
 * The fields of the Add hearing dialog: one Hearing select, grouped into
 * board sessions and facilities, then a day, each a field of the form.
 * ModalForm adds the buttons around them. The options come from the config
 * through hearingChoices, and the ones already on the chosen day are
 * disabled. Choosing another option replaces the choice, so the select
 * can't be cleared. Every field is disabled while the add is in flight.
 *
 * react-select doesn't tie a group heading to its options, so screen
 * readers don't hear it. Each option's name adds its group and, when it's
 * disabled, why: "FCF — Fremont Correctional Facility, Facilities (already
 * on September 18)". The options carry it as their aria-label, and the
 * live region react-select uses on Apple devices reads it too.
 *
 * Escape with the menu open closes only the menu. react-modal would
 * otherwise close the dialog as well, since it doesn't check whether the
 * key was handled.
 */
export function AddHearingForm({
  form,
  month,
  config,
  entries,
}: AddHearingFormProps) {
  const dayLabelId = useId();
  const [menuOpen, setMenuOpen] = useState(false);
  const day = useStore(form.store, (state) => state.values.day);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const groups = useMemo(
    () => hearingChoices(config, entries, day),
    [config, entries, day],
  );
  const options = useMemo(() => allHearingOptions(groups), [groups]);
  const dayName = day ? formatMonthDay(day) : formatMonthName(month);

  /** "FCF — Fremont Correctional Facility, Facilities (already on …)". */
  const optionName = useCallback(
    (option: HearingOption) => {
      const group = groups.find((g) => g.options.includes(option));
      return `${option.label}${group ? `, ${group.label}` : ""}${
        option.disabled ? ` (already on ${dayName})` : ""
      }`;
    },
    [groups, dayName],
  );

  return (
    <>
      <Eyebrow>{formatMonthYear(month)}</Eyebrow>
      <Title>Add a hearing</Title>

      <form.Field name="choice">
        {(field) => (
          // react-select leaves Enter alone when the typed text matches no
          // option it can focus, and ModalForm would then submit the choice
          // made earlier. The frame sees the key after react-select, so
          // Enter that picks an option still works.
          <HearingSelectFrame
            onKeyDown={(event) => {
              if (event.key === "Enter" && menuOpen) event.preventDefault();
            }}
          >
            <OptionNameContext.Provider value={optionName}>
              <ReactSelect<HearingOption, false, HearingOptionGroup>
                aria-label="Hearing"
                ariaLiveMessages={{
                  // Elsewhere the input's aria-activedescendant points screen
                  // readers at the option itself, so, as react-select's own
                  // message does, this speaks only on Apple devices.
                  onFocus: ({
                    context,
                    focused,
                    isAppleDevice,
                    isSelected,
                    options: shown,
                  }) =>
                    context === "menu" && isAppleDevice
                      ? `${optionName(focused)}${
                          isSelected ? ", selected" : ""
                        }, ${shown.indexOf(focused) + 1} of ${shown.length}.`
                      : "",
                }}
                classNamePrefix={HEARING_SELECT_CLASS}
                components={{ Option: NamedOption }}
                isClearable={false}
                isDisabled={submitting}
                isOptionDisabled={(option) => option.disabled}
                onChange={(option) => {
                  if (option) field.handleChange(option.value);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && menuOpen)
                    event.stopPropagation();
                }}
                onMenuClose={() => setMenuOpen(false)}
                onMenuOpen={() => setMenuOpen(true)}
                options={groups}
                placeholder="Select a hearing"
                // The selected option must be the same object as its entry in
                // options, or react-select opens the menu at the top instead
                // of on it.
                value={
                  options.find(({ value }) => value === field.state.value) ??
                  null
                }
              />
            </OptionNameContext.Provider>
          </HearingSelectFrame>
        )}
      </form.Field>

      <DayLabel id={dayLabelId}>Day</DayLabel>
      <form.Field name="day">
        {(field) => (
          <DayPicker
            month={month}
            value={field.state.value}
            onChange={field.handleChange}
            isDisabled={(date) =>
              !isAllowedDay(date, config.calendar.allowedWeekdays)
            }
            legend="Day"
            labelledBy={dayLabelId}
            disabled={submitting}
          />
        )}
      </form.Field>
    </>
  );
}
