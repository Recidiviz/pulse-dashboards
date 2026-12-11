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
import { useState } from "react";
import styled from "styled-components";

import { PAROLE_REPORT_CASE_NOTE_TAG } from "~datatypes";
import { palette } from "~design-system";

import {
  CASE_NOTE_TAG_LABELS,
  caseNoteLeftAtlas,
  ResolvedCaseNote,
  ResolvedCaseNotes,
} from "../../../../ParoleStore/report/caseNotes";
import { PAROLE_RECORD_CORNER_RADIUS } from "../ParoleCaseProfileStyles";
import { ParoleRecordModal } from "../ParoleRecordModal";
import { formatDateLong, parseIsoDate } from "../shared";
import { usIdCaseNoteSource } from "./caseNoteSource";
import { AUTOSAVE_FAILED_MESSAGE } from "./report/constants";
import { NoLongerInAtlasNote } from "./report/NoLongerInAtlasNote";
import { ReportModalPrimaryButton } from "./report/ReportModalPrimaryButton";

const Groups = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.lg)};
`;

const Group = styled.section`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.sm)};
`;

const GroupTitle = styled.h3`
  ${typography.Sans16}
  margin: 0;
  color: ${palette.slate70};
  font-weight: 400;
`;

const NotesFrame = styled.div`
  border: 1px solid ${palette.slate10};
  border-radius: ${PAROLE_RECORD_CORNER_RADIUS};
`;

const NoteCard = styled.article`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.sm)};
  padding: ${rem(spacing.md)};

  &:not(:last-child) {
    border-bottom: 1px solid ${palette.slate10};
  }
`;

const NoteMeta = styled.div`
  ${typography.Sans14}
  display: flex;
  gap: ${rem(spacing.sm)};
  color: ${palette.slate50};
`;

const NoteText = styled.p`
  ${typography.Sans14}
  margin: 0;
  color: ${palette.pine1};
  line-height: 1.6;
  white-space: pre-wrap;
`;

const MutedText = styled.div`
  ${typography.Sans14}
  color: ${palette.slate60};
`;

const ErrorText = styled.div`
  ${typography.Sans12}
  color: ${palette.signal.error};
`;

// Names a tagged note in its card the way the case notes list names it.
function noteSource(note: ResolvedCaseNote): string {
  const { type, contactTypes } = note.fields;
  return usIdCaseNoteSource({
    type: type.value ?? "",
    contactTypes: contactTypes.value ?? [],
  });
}

/**
 * The case notes the PHI tagged, grouped under Facility Notes, then
 * Disciplinary Notes, newest first within each group. It takes the resolved
 * Case Notes section, so the review page and the commissioner view can show
 * it from the live section or from a submitted report's snapshot.
 *
 * A tagged note that has left the profile shows from its saved copy. One that
 * aged past three years shows as usual. One that Atlas struck out is marked
 * "No longer in Atlas", with a button that removes its tag when onUntag is
 * given.
 *
 * @param section - The resolved Case Notes section, which holds only tagged
 *   notes.
 * @param onUntag - Removes a note's tag. Omit it where the notes are read
 *   only, such as for commissioners.
 */
export function UsIdSelectedCaseNotes({
  section,
  onUntag,
}: {
  section: ResolvedCaseNotes;
  onUntag?: (noteId: string) => Promise<void>;
}) {
  const [untagFailedId, setUntagFailedId] = useState<string>();

  const untag = (noteId: string) => {
    if (!onUntag) return;
    setUntagFailedId(undefined);
    onUntag(noteId).catch(() => setUntagFailedId(noteId));
  };

  return (
    <Groups>
      {PAROLE_REPORT_CASE_NOTE_TAG.options.map((tag) => {
        const notes = section.rows.filter(
          (row) => row.fields.tag.value === tag,
        );
        const label = CASE_NOTE_TAG_LABELS[tag];
        return (
          <Group key={tag} aria-label={label}>
            <GroupTitle>{label}</GroupTitle>
            {notes.length === 0 ? (
              <MutedText>No {label}</MutedText>
            ) : (
              <NotesFrame>
                {notes.map((note) => {
                  const struckOut = caseNoteLeftAtlas(note) === "STRUCK_OUT";
                  const date = note.fields.date.value;
                  return (
                    <NoteCard key={note.id}>
                      <NoteMeta>
                        <span>{noteSource(note)}</span>
                        {date && (
                          <span>{formatDateLong(parseIsoDate(date))}</span>
                        )}
                      </NoteMeta>
                      <NoteText>{note.fields.body.value}</NoteText>
                      {struckOut &&
                        (onUntag ? (
                          <NoLongerInAtlasNote
                            label={note.label ?? label}
                            onRemove={() => untag(note.id)}
                          />
                        ) : (
                          <MutedText>No longer in Atlas</MutedText>
                        ))}
                      {untagFailedId === note.id && (
                        <ErrorText role="alert">
                          {AUTOSAVE_FAILED_MESSAGE}
                        </ErrorText>
                      )}
                    </NoteCard>
                  );
                })}
              </NotesFrame>
            )}
          </Group>
        );
      })}
    </Groups>
  );
}

// Scrolls a long list of tagged notes inside the modal, so its footer stays
// in view.
const ScrollingNotes = styled.div`
  max-height: 60vh;
  overflow-y: auto;
`;

/**
 * Previews the case notes the PHI tagged, grouped as the report shows them.
 * See UsIdSelectedCaseNotes.
 *
 * @param isOpen - Whether the modal shows.
 * @param onRequestClose - Closes the modal.
 * @param section - The resolved Case Notes section.
 * @param onUntag - Removes a struck-out note's tag. Omit it in read mode.
 */
export function UsIdSelectedCaseNotesModal({
  isOpen,
  onRequestClose,
  section,
  onUntag,
}: {
  isOpen: boolean;
  onRequestClose: () => void;
  section: ResolvedCaseNotes;
  onUntag?: (noteId: string) => Promise<void>;
}) {
  return (
    <ParoleRecordModal
      isOpen={isOpen}
      title="Selected Case Notes"
      onRequestClose={onRequestClose}
      width={960}
      footer={
        <ReportModalPrimaryButton onClick={onRequestClose}>
          Close
        </ReportModalPrimaryButton>
      }
    >
      <ScrollingNotes>
        <UsIdSelectedCaseNotes section={section} onUntag={onUntag} />
      </ScrollingNotes>
    </ParoleRecordModal>
  );
}
