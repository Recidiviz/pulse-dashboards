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

import { entrySlotKey } from "~@modules/Calendar/rules";
import type {
  CalendarApiConfig,
  EntryDto,
  KindDto,
} from "~@parole-board/common";

/** One choice in the Hearing select. */
export interface HearingOption {
  /** boardSessionValue or facilityValue, the form's value for it. */
  value: string;
  /**
   * What the select shows: the kind's label, such as "Full Board", or the
   * facility's abbreviation and full name, such as "FCF — Fremont
   * Correctional Facility".
   */
  label: string;
  /** The id of the kind the entry takes. */
  kindId: string;
  /** The facility's resource id, or null for a board session. */
  resourceId: string | null;
  /** True when this slot already has an entry on the chosen day. */
  disabled: boolean;
}

/** A heading in the Hearing select and the options under it. */
export interface HearingOptionGroup {
  label: string;
  options: HearingOption[];
}

export const BOARD_SESSIONS_GROUP = "Board sessions";
export const FACILITIES_GROUP = "Facilities";

const KIND_PREFIX = "kind:";
const RESOURCE_PREFIX = "resource:";

/** The dialog's value for a board session: "kind:FULL_BOARD". */
export function boardSessionValue(kindCode: string): string {
  return `${KIND_PREFIX}${kindCode}`;
}

/** The dialog's value for a facility: "resource:<resource id>". */
export function facilityValue(resourceId: string): string {
  return `${RESOURCE_PREFIX}${resourceId}`;
}

/**
 * Reads a value boardSessionValue or facilityValue built back into its kind
 * code or resource id, or null for anything else.
 */
export function parseChoice(
  value: string,
):
  | { type: "boardSession"; kindCode: string }
  | { type: "facility"; resourceId: string }
  | null {
  if (value.startsWith(KIND_PREFIX)) {
    return { type: "boardSession", kindCode: value.slice(KIND_PREFIX.length) };
  }
  if (value.startsWith(RESOURCE_PREFIX)) {
    return {
      type: "facility",
      resourceId: value.slice(RESOURCE_PREFIX.length),
    };
  }
  return null;
}

const bySortOrder = <T extends { sortOrder: number }>(items: readonly T[]) =>
  [...items].sort((a, b) => a.sortOrder - b.sortOrder);

/**
 * The kind a facility's entry takes: the first kind, in sortOrder, that
 * requires a resource (HEARING for the Parole Board). The dialog has no kind
 * picker, so a calendar with two such kinds would add only the first.
 */
export function facilityKind(kinds: readonly KindDto[]): KindDto | undefined {
  return bySortOrder(kinds).find((kind) => kind.requiresResource);
}

/** "FCF — Fremont Correctional Facility", or the label alone when they match. */
function facilityLabel({
  label,
  name,
}: {
  label: string;
  name: string | null;
}) {
  return name && name !== label ? `${label} — ${name}` : label;
}

/**
 * The Hearing select's options from the calendar config, in two groups:
 * "Board sessions", a session for each kind with no resource, and
 * "Facilities", one for each resource, both in sortOrder. react-select
 * leaves out a group with no options. An option is disabled when the month
 * already has an entry in its slot on date, cancelled or not, because the
 * server's unique slot key refuses a second one. With no date, nothing is
 * disabled.
 */
export function hearingChoices(
  config: Pick<CalendarApiConfig, "kinds" | "resources">,
  entries: readonly Pick<EntryDto, "date" | "slotKey">[],
  date: string | null,
): HearingOptionGroup[] {
  const taken = new Set(
    entries
      .filter((entry) => entry.date === date)
      .map(({ slotKey }) => slotKey),
  );
  const hearingKind = facilityKind(config.kinds);

  const boardSessions = bySortOrder(config.kinds)
    .filter((kind) => !kind.requiresResource)
    .map((kind) => ({
      value: boardSessionValue(kind.code),
      label: kind.label,
      kindId: kind.id,
      resourceId: null,
      disabled: taken.has(
        entrySlotKey({ kindCode: kind.code, resourceCode: null }),
      ),
    }));

  const facilities = hearingKind
    ? bySortOrder(config.resources).map((resource) => ({
        value: facilityValue(resource.id),
        label: facilityLabel(resource),
        kindId: hearingKind.id,
        resourceId: resource.id,
        disabled: taken.has(
          entrySlotKey({
            kindCode: hearingKind.code,
            resourceCode: resource.code,
          }),
        ),
      }))
    : [];

  return [
    { label: BOARD_SESSIONS_GROUP, options: boardSessions },
    { label: FACILITIES_GROUP, options: facilities },
  ];
}

/** The options of hearingChoices' groups in one list, in order. */
export function allHearingOptions(
  groups: readonly HearingOptionGroup[],
): HearingOption[] {
  return groups.flatMap(({ options }) => options);
}
