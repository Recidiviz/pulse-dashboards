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

import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";

import type { EntryDto, YearMonthOption } from "~@parole-board/common";
import {
  getCalendarErrorCode,
  getCalendarErrorMessage,
  STALE_CALENDAR_CODES,
  useDeleteEntries,
  useParoleBoardHost,
  useReportError,
} from "~@parole-board/common";

import { canDeleteEntry } from "../model/canDeleteEntry";
import { describeEntries, selectionKey } from "../model/entrySelection";
import type { EntryActionsProps } from "./EntryActions";

/** The toast's id, so a second delete's toast replaces the first one's. */
export const DELETE_TOAST_ID = "pb-calendar-entry-delete";

export const DELETE_FAILED_MESSAGE =
  "We couldn't delete this. Try again or contact Recidiviz support.";

/** The selection as it was when the question opened. */
type DeleteTarget = {
  /** The selection's key, to tell when it changes. */
  key: string;
  entries: { entryId: string; expectedVersion: number; kind: string }[];
  /** The toast's name for them, such as "FCF from September 14". */
  what: string;
};

/** The EntryActions props that run the delete. */
export type EntryDeleteProps = Pick<
  EntryActionsProps,
  | "canDelete"
  | "confirming"
  | "deleting"
  | "deleteError"
  | "onDeleteRequest"
  | "onDeleteConfirm"
  | "onDeleteCancel"
>;

/**
 * Runs "Delete hearing" for the selected entry, or "Delete 3 hearings" for
 * several: the inline question, the entries.delete request and its outcome.
 * One request carries the whole selection, and the server deletes every
 * entry or none. Call it from a component that stays mounted while the month
 * is shown. The outcome's toast and analytics events run even if that
 * component unmounts first, as when the editor switches to an empty month
 * while the request runs.
 *
 * The delete shows only when every selected entry's kind is deletable. The
 * question records the entries' ids and versions when it opens, and "Delete"
 * sends those versions even if a refetch has changed an entry since, so the
 * server rejects a delete of an entry the editor hasn't seen (Spec D).
 * Changing the selection closes the question.
 *
 * On success useDeleteEntries stores the month the server returned before the
 * request resolves, and a failure that means the editor's copy is stale
 * (STALE_CALENDAR_CODES) refetches the month first, so when the outcome
 * below runs the grid already shows the server's state.
 *
 * - Success sends one trackPbPublicCalendarHearingDeleted per entry, toasts
 *   "Deleted FCF from September 14", or "Deleted 3 hearings" with " from
 *   September 14" only when they share the day, clears the selection and
 *   moves focus to the month's title, since the action bar goes away with
 *   the selection.
 * - CONFLICT, NOT_FOUND and PRECONDITION_FAILED close the question and toast
 *   the server's message. Focus returns to the delete button, or moves to the
 *   title when the refetch changed the selection. PRECONDITION_FAILED also
 *   clears the selection and moves focus to the title, since the month is
 *   locked.
 * - Any other failure keeps the question open with DELETE_FAILED_MESSAGE, so
 *   the editor can try again.
 *
 * Args:
 *   month: The month shown, for the analytics events.
 *   selected: The selected entries, or none when the month can't be changed.
 *   clearSelection: Clears the month's selection.
 *   focusTitle: Moves focus to the month's title.
 *
 * Returns the EntryActions props for selected, or null when nothing is
 * selected.
 */
export function useEntryDelete({
  month,
  selected,
  clearSelection,
  focusTitle,
}: {
  month: YearMonthOption;
  selected: readonly EntryDto[];
  clearSelection: () => void;
  focusTitle: () => void;
}): EntryDeleteProps | null {
  const deleteEntries = useDeleteEntries();
  const { analyticsStore } = useParoleBoardHost();
  const reportError = useReportError();
  const [target, setTarget] = useState<DeleteTarget | null>(null);
  const [failed, setFailed] = useState(false);
  const key = selectionKey(selected);
  // Read when a request settles, which can be several renders after it
  // started.
  const selectedKeyRef = useRef(key);
  useEffect(() => {
    selectedKeyRef.current = key;
  });

  // Closes the question during render rather than in an effect, so it never
  // shows for a selection it wasn't opened for.
  if (target && target.key !== key) {
    setTarget(null);
    setFailed(false);
  }

  if (selected.length === 0) return null;

  const confirming = target?.key === key;
  const deleting = confirming && deleteEntries.isPending;

  const close = () => {
    setTarget(null);
    setFailed(false);
  };

  const onSuccess = ({ entries, what }: DeleteTarget) => {
    // The delete has succeeded, so a throw here is reported rather than
    // shown as a failed delete, which trying again would turn into a
    // NOT_FOUND.
    try {
      for (const { kind } of entries) {
        analyticsStore.trackPbPublicCalendarHearingDeleted({
          year: month.year,
          month: month.month,
          kind,
        });
      }
    } catch (error) {
      reportError(error);
    }
    toast(`Deleted ${what}`, { id: DELETE_TOAST_ID });
    close();
    clearSelection();
    focusTitle();
  };

  const onError = (deleted: DeleteTarget, error: unknown) => {
    const code = getCalendarErrorCode(error);
    if (!code || !STALE_CALENDAR_CODES.has(code)) {
      setFailed(true);
      return;
    }
    close();
    toast.error(getCalendarErrorMessage(error), { id: DELETE_TOAST_ID });
    // The month is locked, so once its refetch renders nothing in it can be
    // selected and the action bar goes away. Clearing the selection now
    // keeps focus from landing on a button that's about to disappear.
    if (code === "PRECONDITION_FAILED") {
      clearSelection();
      focusTitle();
      return;
    }
    // With the same entries still selected, EntryActions returns focus to
    // the delete button; otherwise the refetch dropped one of them and the
    // button may have gone.
    if (selectedKeyRef.current !== deleted.key) focusTitle();
  };

  const confirm = () => {
    if (!target || deleteEntries.isPending) return;
    setFailed(false);
    // mutateAsync rather than mutate's callbacks, which React Query skips
    // once the calling component has unmounted.
    deleteEntries
      .mutateAsync({
        entries: target.entries.map(({ entryId, expectedVersion }) => ({
          entryId,
          expectedVersion,
        })),
      })
      .then(
        () => onSuccess(target),
        (error: unknown) => onError(target, error),
      );
  };

  return {
    canDelete: selected.every(canDeleteEntry),
    confirming,
    deleting,
    deleteError: confirming && failed ? DELETE_FAILED_MESSAGE : undefined,
    onDeleteRequest: () => {
      if (deleteEntries.isPending) return;
      setFailed(false);
      setTarget({
        key,
        entries: selected.map((entry) => ({
          entryId: entry.id,
          expectedVersion: entry.version,
          kind: entry.kind.code,
        })),
        what: describeEntries(selected, "hearing", "from"),
      });
    },
    onDeleteConfirm: confirm,
    onDeleteCancel: () => {
      if (!deleteEntries.isPending) close();
    },
  };
}
