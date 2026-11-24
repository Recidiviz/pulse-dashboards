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

import { hideVisually, rem } from "polished";
import type { ReactNode } from "react";
import styled, { css } from "styled-components";

import {
  CALENDAR_FIRST_DAY,
  type CalendarMonthRef,
  gridGap,
  RadioGrid,
  RadioGridItem,
  semantics,
} from "~@parole-board/common";
import { formatDate } from "~utils";

import { monthDays } from "../model/month";

const { space, text, tile, type } = semantics;

const DAYS_IN_WEEK = 7;

// 7 columns this wide plus the 6 gaps between them come to 377px, which fits
// inside the standard Modal's 382px content.
const DAY_COLUMN_WIDTH = 47;

// A caption's line box sits this far above the tile's bottom border, which
// leaves about 4px between its letters and a selected tile's 2px ring.
const CAPTION_INSET = 2;

// A regular tile is 34px, which leaves under 3px between a centred number and
// a caption below it. At 42px both gaps are about 4px, at every column width.
const CAPTIONED_DAY_HEIGHT = 42;

// The grid's own columns are minmax(0, 1fr), so they fill this frame and
// narrow with it when max-width cuts it down on a phone.
const PickerFrame = styled.div<{ $captioned: boolean }>`
  width: ${rem(
    DAYS_IN_WEEK * DAY_COLUMN_WIDTH + (DAYS_IN_WEEK - 1) * space.sm,
  )};
  max-width: 100%;
  margin-inline: auto;

  ${({ $captioned }) =>
    $captioned &&
    css`
      .ds-radio {
        min-height: ${rem(CAPTIONED_DAY_HEIGHT)};
      }
    `}
`;

// The same columns and gap as the day tiles below, so each header sits over
// its days.
const WeekdayHeaders = styled.div`
  display: grid;
  grid-template-columns: repeat(${DAYS_IN_WEEK}, minmax(0, 1fr));
  gap: ${gridGap("regular")};
  margin-bottom: ${rem(space.xs)};
`;

const WeekdayHeader = styled.span`
  ${type.Sans12}
  color: ${text.secondary};
  text-align: center;
  text-transform: uppercase;
`;

const VisuallyHidden = styled.span`
  ${hideVisually()}
`;

// A day's caption, in the type of a tile's caption, pinned to the bottom of
// its tile inside the padding. It sits out of the flow, so the number stays
// centred and the same size on every day, and days without a caption get no
// empty line. It goes in the tile's name rather than the RadioGridItem's
// description, because a tile with a description sets its name larger and
// bold.
const DayCaption = styled.span`
  position: absolute;
  right: 0;
  bottom: ${rem(CAPTION_INSET)};
  left: 0;
  display: block;
  ${type.Sans12}
  font-size: ${tile.captionSize};
  font-weight: 400;
  line-height: ${tile.captionLineHeight};
  letter-spacing: ${tile.captionTracking};
  text-transform: uppercase;
  color: ${text.secondary};

  .ds-radio:has(input:disabled) & {
    color: ${text.disabled};
  }
`;

// January 4, 2026 is a Sunday, so day 4 + n of that month has weekday n.
const SUNDAY_IN_JANUARY_2026 = 4;

/**
 * The headers in week order from CALENDAR_FIRST_DAY, in the short form the
 * month grid's FullCalendar headers use: "Sun", "Mon" and so on.
 */
const WEEKDAY_HEADERS = Array.from({ length: DAYS_IN_WEEK }, (_, column) => {
  const weekday = (CALENDAR_FIRST_DAY + column) % DAYS_IN_WEEK;
  return formatDate(new Date(2026, 0, SUNDAY_IN_JANUARY_2026 + weekday), "EEE");
});

/** The grid column, counting from 1, that the 1st of month falls in. */
function firstDayColumn({ year, month }: CalendarMonthRef): number {
  // Built from parts in local time, so the day can't shift with the
  // browser's timezone. getDay counts Sunday as 0, as CALENDAR_FIRST_DAY does.
  const weekday = new Date(year, month - 1, 1).getDay();
  return ((weekday - CALENDAR_FIRST_DAY + DAYS_IN_WEEK) % DAYS_IN_WEEK) + 1;
}

/**
 * The hidden start of a day tile's name, "Tuesday, September ", which the
 * visible day number completes. It reads the parts, because
 * new Date("2026-09-15") is UTC midnight, which is the 14th in Colorado.
 */
function hiddenDayNameStart(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return formatDate(new Date(year, month - 1, day), "EEEE, MMMM ");
}

export interface DayPickerProps {
  month: CalendarMonthRef;
  /** The chosen day as "YYYY-MM-DD", or null when none is chosen. */
  value: string | null;
  onChange: (date: string) => void;
  /**
   * Whether a day, "YYYY-MM-DD", can't be chosen. Callers pass isAllowedDay
   * with the calendar's allowed weekdays.
   */
  isDisabled?: (date: string) => boolean;
  /** The group's accessible name, such as "Day". */
  legend: string;
  /**
   * The id of a visible label that names the group. When set, it names the
   * group in place of legend.
   */
  labelledBy?: string;
  /** Disables every day, for example while an add is in flight. */
  disabled?: boolean;
  /**
   * A visible caption under a day's number, or nothing. "Move to…" uses it
   * to mark the day the hearing is on now. When it's set, every day is
   * CAPTIONED_DAY_HEIGHT tall, so all rows stay the same height.
   */
  renderDayCaption?: (date: string) => ReactNode;
  /**
   * Text that screen readers hear in parentheses after a day's date, or
   * nothing, such as "already has FCF" for a day that can't take the hearing.
   */
  dayNote?: (date: string) => string | undefined;
}

/**
 * Radio tiles for each day of a month, laid out in weeks under weekday
 * headers, for choosing a day in the Add hearing and "Move to…" dialogs.
 * Weeks start on CALENDAR_FIRST_DAY, as in the month grid, so the 1st sits
 * under its own weekday. Each tile shows the day number and is named with the
 * weekday and month too ("Monday, September 14"), so a screen reader announces
 * a date rather than a bare number; the headers are hidden from it. Arrow keys
 * move between the days that aren't disabled. Matches the day tiles in the Add
 * a hearing dialog in the Calendar Unit Dashboard design, 7 per row at a fixed
 * width, centred in the standard Modal.
 */
export function DayPicker({
  month,
  value,
  onChange,
  isDisabled,
  legend,
  labelledBy,
  disabled,
  renderDayCaption,
  dayNote,
}: DayPickerProps) {
  return (
    <PickerFrame $captioned={renderDayCaption !== undefined}>
      <WeekdayHeaders aria-hidden>
        {WEEKDAY_HEADERS.map((header) => (
          <WeekdayHeader key={header}>{header}</WeekdayHeader>
        ))}
      </WeekdayHeaders>
      <RadioGrid
        columns={DAYS_IN_WEEK}
        firstColumn={firstDayColumn(month)}
        ariaLabel={legend}
        ariaLabelledBy={labelledBy}
        value={value ?? undefined}
        onChange={onChange}
        disabled={disabled}
      >
        {monthDays(month).map((date) => {
          const note = dayNote?.(date);
          const caption = renderDayCaption?.(date);
          return (
            <RadioGridItem
              key={date}
              value={date}
              disabled={isDisabled?.(date) ?? false}
            >
              <VisuallyHidden>{hiddenDayNameStart(date)}</VisuallyHidden>
              {Number(date.slice(-2))}
              {note && <VisuallyHidden>{` (${note})`}</VisuallyHidden>}
              {caption != null && caption !== false && caption !== "" && (
                <DayCaption>{caption}</DayCaption>
              )}
            </RadioGridItem>
          );
        })}
      </RadioGrid>
    </PickerFrame>
  );
}
