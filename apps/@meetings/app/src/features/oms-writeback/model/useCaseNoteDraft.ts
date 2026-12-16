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

import { useUpdateNotes } from "~@meetings/app/entities/meeting";
import { useAnalytics } from "~@meetings/app/shared/analytics";
import { trpc } from "~@meetings/app/shared/api";
import { getTextEditStats } from "~@meetings/app/shared/lib/textEditStats";
import { useSnackbar } from "~@meetings/app/shared/ui/Snackbar";

/**
 * The case note being edited in the writeback dialog. Nothing saves while
 * typing: the step's button saves before it continues, and closing the
 * dialog saves without waiting.
 */
export function useCaseNoteDraft({
  meetingId,
  personId,
  savedNote,
}: {
  meetingId: string;
  personId: string;
  savedNote: string;
}) {
  const { track } = useAnalytics();
  const { showSnackbar } = useSnackbar();
  const utils = trpc.useUtils();
  const { mutateAsync: updateNotes } = useUpdateNotes();

  const [initialNote] = useState(savedNote);
  const [draft, setDraft] = useState(savedNote);
  // What the server has, so a note isn't saved twice
  const [saved, setSaved] = useState(savedNote);
  const [isSaving, setIsSaving] = useState(false);
  const [hasSaveError, setHasSaveError] = useState(false);

  const write = async (text: string) => {
    const before = saved;

    // Shown at once, so the next step and a reopened dialog have the new text
    await utils.v1.meeting.getDetails.cancel({ meetingId });
    utils.v1.meeting.getDetails.setData({ meetingId }, (old) =>
      old ? { ...old, caseNote: text, caseNoteEditedAt: new Date() } : old,
    );

    try {
      await updateNotes({ meetingId, caseNote: text });
    } catch (error) {
      // Puts back what the server has
      utils.v1.meeting.getDetails.invalidate({ meetingId });
      throw error;
    }

    setSaved(text);
    track("case_note_edited", {
      meetingId,
      personId,
      source: "oms_writeback",
      ...getTextEditStats(before, text),
    });
  };

  /** Saves the note if it changed. Resolves false if the save failed. */
  const save = async () => {
    if (draft === saved) return true;
    setIsSaving(true);
    setHasSaveError(false);
    try {
      await write(draft);
      return true;
    } catch {
      setHasSaveError(true);
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  /** Saves the note if it changed, without waiting. For closing the dialog. */
  const saveInBackground = () => {
    if (isSaving || draft === saved) return;
    write(draft).catch(() =>
      showSnackbar("Couldn't save your changes to the case note."),
    );
  };

  return {
    draft,
    setDraft,
    /** Differs from the note the dialog opened with. */
    isChanged: draft !== initialNote,
    isSaving,
    hasSaveError,
    save,
    saveInBackground,
  };
}

export type CaseNoteDraft = ReturnType<typeof useCaseNoteDraft>;
