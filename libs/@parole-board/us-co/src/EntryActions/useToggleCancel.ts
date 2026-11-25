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

import { useState } from "react";
import toast from "react-hot-toast";

import type { EntryDto, YearMonthOption } from "~@parole-board/common";
import {
  getCalendarErrorCode,
  getCalendarErrorMessage,
  useCancelEntries,
  useParoleBoardHost,
  useReportError,
  useUncancelEntries,
} from "~@parole-board/common";

import { describeEntries, selectionKey } from "../model/entrySelection";
import type { CancelToggleProps } from "./CancelToggle";

/** The toast's id, so a second cancel or undo replaces the first one's toast. */
export const CANCEL_TOAST_ID = "pb-calendar-entry-cancel";

/** The CancelToggle props that run the cancel and undo. */
export type ToggleCancelProps = Pick<
  CancelToggleProps,
  "cancelled" | "canCancel" | "submitting" | "onCancel" | "onUndo"
>;

/**
 * Runs "Cancel" and "Undo" for the selected Full Board and Business Meetings
 * through entries.cancel and entries.uncancel, one request for the whole
 * selection, which the server applies to every entry or none. They're
 * separate requests, so a retried one can't undo itself (Spec D). Each sends
 * the entries' versions as they were on the click, so the server rejects a
 * change to an entry the editor hasn't seen. Neither changes the selection.
 *
 * The toggle shows only when every selected entry's kind is cancellable,
 * from its cancellable flag in the calendar API rather than a list of kind
 * codes, and the selected meetings are all cancelled or none are. A mixed
 * selection gets no toggle, as a hearing does.
 *
 * On success useCancelEntries and useUncancelEntries store the month the
 * server returned before the request resolves, and a failure that means the
 * editor's copy is stale (STALE_CALENDAR_CODES), or an unknown one, refetches
 * the month first, so when the outcome below runs the button already reads
 * its new label and the grid shows the server's state.
 *
 * - Success sends one trackPbPublicCalendarMeetingCanceled or
 *   trackPbPublicCalendarMeetingUncanceled per entry with the month and the
 *   entry's kind code, then toasts "Cancelled Full Board on September 11" or
 *   "Full Board on September 11 is back on". Several read "Cancelled 2
 *   meetings" or "2 meetings are back on", with " on September 11" only when
 *   they share the day. A throw from the analytics calls goes to the host's
 *   reportError, since the change itself has succeeded.
 * - Any failure toasts the server's message, such as CONFLICT's, or a
 *   generic one when the server's isn't written for editors. The request
 *   can be tried again from the button.
 * - PRECONDITION_FAILED means the month was published, as from another tab,
 *   and is locked. After its toast, "September 2026 is published.
 *   Click Edit month to change it.", onMonthLocked runs, because the
 *   refetched month is read-only and the button is about to go away.
 *
 * Args:
 *   month: The month shown, for the analytics events.
 *   selected: The selected entries, or none when the month can't be changed.
 *   onMonthLocked: Called after PRECONDITION_FAILED's toast, since the month
 *     is now locked: it should clear the selection and move focus to the
 *     month's title, as the button is about to go away.
 *
 * Returns the CancelToggle props for selected, or null when nothing is
 * selected.
 */
export function useToggleCancel(
  month: YearMonthOption,
  selected: readonly EntryDto[],
  onMonthLocked: () => void,
): ToggleCancelProps | null {
  const cancelEntries = useCancelEntries();
  const uncancelEntries = useUncancelEntries();
  const { analyticsStore } = useParoleBoardHost();
  const reportError = useReportError();
  // The selection the running request is for, so only its button waits.
  const [targetKey, setTargetKey] = useState<string | null>(null);
  const pending = cancelEntries.isPending || uncancelEntries.isPending;

  if (selected.length === 0) return null;

  const key = selectionKey(selected);
  const cancelled = selected.every((entry) => entry.cancelled);

  const run = (cancel: boolean) => {
    if (pending) return;
    const targets = [...selected];
    const input = {
      entries: targets.map((entry) => ({
        entryId: entry.id,
        expectedVersion: entry.version,
      })),
    };
    const what = describeEntries(targets, "meeting", "on");
    setTargetKey(key);
    // mutateAsync rather than mutate's callbacks, which React Query skips
    // once the calling component has unmounted.
    const request = cancel
      ? cancelEntries.mutateAsync(input)
      : uncancelEntries.mutateAsync(input);
    request.then(
      () => {
        // The change has succeeded, so a throw here is reported rather than
        // shown as a failure, which trying again would turn into a CONFLICT.
        try {
          for (const { kind } of targets) {
            const metadata = {
              year: month.year,
              month: month.month,
              kind: kind.code,
            };
            if (cancel) {
              analyticsStore.trackPbPublicCalendarMeetingCanceled(metadata);
            } else {
              analyticsStore.trackPbPublicCalendarMeetingUncanceled(metadata);
            }
          }
        } catch (error) {
          reportError(error);
        }
        toast(
          cancel
            ? `Cancelled ${what}`
            : `${what} ${targets.length === 1 ? "is" : "are"} back on`,
          { id: CANCEL_TOAST_ID },
        );
      },
      (error: unknown) => {
        toast.error(getCalendarErrorMessage(error), { id: CANCEL_TOAST_ID });
        if (getCalendarErrorCode(error) === "PRECONDITION_FAILED") {
          onMonthLocked();
        }
      },
    );
  };

  return {
    canCancel:
      selected.every((entry) => entry.kind.cancellable) &&
      (cancelled || selected.every((entry) => !entry.cancelled)),
    cancelled,
    submitting: pending && targetKey === key,
    onCancel: () => run(true),
    onUndo: () => run(false),
  };
}
