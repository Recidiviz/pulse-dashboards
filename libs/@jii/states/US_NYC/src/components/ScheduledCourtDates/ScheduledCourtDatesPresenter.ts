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

import { addDays, isAfter, isBefore, startOfToday } from "date-fns";
import { makeAutoObservable } from "mobx";

import type { UsNycResidentJiiData } from "~@jii/schemas";
import type { DateLabels, SentenceDatesData } from "~@jii/sentence-dates";
import type { UsNycTFunction } from "~@jii/translation";

type Docket = UsNycResidentJiiData["preSentenceDockets"][number];

/**
 * Returns the i18next context that selects which nextCourtDateDescription
 * variant describes this docket, or undefined when the docket has a date but
 * no location or borough, in which case the card shows no description even if
 * the docket has a court time. hasAddress picks the variants that include the
 * court's street address, so courts without one get no empty address slot.
 */
function descriptionContext(
  { nextCourtDate, nextCourtTime, nextCourtLocation, nextCourtBorough }: Docket,
  hasAddress: boolean,
) {
  if (!nextCourtDate) return "noDate";
  if (nextCourtLocation && nextCourtBorough) {
    if (hasAddress)
      return nextCourtTime
        ? "timeLocationAddressAndBorough"
        : "locationAddressAndBorough";
    return nextCourtTime ? "timeLocationAndBorough" : "locationAndBorough";
  }
  if (nextCourtLocation) {
    if (hasAddress)
      return nextCourtTime ? "timeLocationAddress" : "locationAddress";
    return nextCourtTime ? "timeLocation" : "location";
  }
  if (nextCourtBorough) return nextCourtTime ? "timeBorough" : "borough";
  return undefined;
}

/**
 * Returns the SentenceDates id for a docket's court date card: its docket
 * number, or "unknown-docket-" plus its index for a docket without one. Ids
 * must stay unique, since SentenceDates matches each card to its label by id
 * and uses the id as the card's React key.
 */
export function docketDateId(docket: Docket, index: number): string {
  return docket.docketNumber ?? `unknown-docket-${index}`;
}

/**
 * Returns whether the docket's next court date is before today. A past date
 * means DOC has not yet received the adjournment, which can take days to
 * arrive by mail after a virtual hearing, so the date on file is stale.
 */
function hasPastCourtDate({ nextCourtDate }: Docket): boolean {
  return !!nextCourtDate && isBefore(nextCourtDate, startOfToday());
}

/**
 * Returns whether the docket's next court date is more than 180 days after
 * today. A date exactly 180 days away still counts as shown.
 */
function courtDateMoreThan180DaysFuture({ nextCourtDate }: Docket): boolean {
  return (
    !!nextCourtDate && isAfter(nextCourtDate, addDays(startOfToday(), 180))
  );
}

/**
 * Returns whether the card shows the docket's court date as missing, because
 * the date has passed or is more than 180 days away. Both cases show the
 * pastCourtDateDescription copy.
 */
function hideCourtDate(docket: Docket): boolean {
  return hasPastCourtDate(docket) || courtDateMoreThan180DaysFuture(docket);
}

export function hasScheduledCourtDates(data: UsNycResidentJiiData): boolean {
  return data.preSentenceDockets.length > 0;
}

export class ScheduledCourtDatesPresenter {
  constructor(
    private readonly stateSpecificData: UsNycResidentJiiData,
    private readonly t: UsNycTFunction,
  ) {
    makeAutoObservable(this, undefined, { autoBind: true });
  }

  private get dockets(): Array<Docket> {
    return this.stateSpecificData.preSentenceDockets;
  }

  // SentenceDates renders cards in this order, earliest date first and dockets
  // without a date last. Sorting happens after hideCourtDate clears hidden
  // dates, since a past date would otherwise sort first while showing no date.
  get scheduledCourtDatesData(): SentenceDatesData {
    return {
      dates: this.dockets
        .map((docket, i) => ({
          id: docketDateId(docket, i),
          date: hideCourtDate(docket)
            ? undefined
            : docket.nextCourtDate ?? undefined,
        }))
        .sort((a, b) => {
          if (!a.date) return b.date ? 1 : 0;
          if (!b.date) return -1;
          return a.date.getTime() - b.date.getTime();
        }),
    };
  }

  // The court dates have no entries in the translation resource, so SentenceDates takes each
  // card's id and label from here instead.
  get dateIdOverride(): DateLabels {
    return this.dockets.map((docket, i) => {
      const id = docketDateId(docket, i);
      const label = this.t(($) => $.scheduledCourtDates.nextCourtDateLabel, {
        docketNumber:
          docket.docketNumber ??
          this.t(($) => $.scheduledCourtDates.unknownDocketNumber),
      });
      if (hideCourtDate(docket)) {
        return {
          id,
          label,
          description: this.t(
            ($) => $.scheduledCourtDates.pastCourtDateDescription,
          ),
        };
      }

      const courtCode = docket.nextCourtLocation;
      const boroughCode = docket.nextCourtBorough;
      // Courts without a known address map to "" in the resource.
      const address = courtCode
        ? this.t(($) => $.scheduledCourtDates.courtAddress[courtCode]) ||
          undefined
        : undefined;
      const context = descriptionContext(docket, Boolean(address));
      return {
        id,
        label,
        description: context
          ? this.t(($) => $.scheduledCourtDates.nextCourtDateDescription, {
              context,
              location: courtCode
                ? this.t(($) => $.scheduledCourtDates.courtName[courtCode])
                : undefined,
              address,
              borough: boroughCode
                ? this.t(($) => $.scheduledCourtDates.borough[boroughCode])
                : undefined,
              time: docket.nextCourtTime,
            })
          : undefined,
      };
    });
  }

  // Without dockets SentenceDates would render an empty section, so callers
  // should not render it for a resident with no dockets.
  get hasDockets(): boolean {
    return hasScheduledCourtDates(this.stateSpecificData);
  }
}
