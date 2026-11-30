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
import styled, { css } from "styled-components";

import {
  PAROLE_REPORT_CASE_NOTE_TAG,
  ParoleReportCaseNoteTag,
} from "~datatypes";
import { palette } from "~design-system";

import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { CASE_NOTE_TAG_LABELS } from "../../../../ParoleStore/report/caseNotes";
import { NoteBody, NoteDate, NoteRow, Source } from "../../../CaseNotes";
import { PAROLE_RECORD_CORNER_RADIUS } from "../ParoleCaseProfileStyles";
import { formatDateLong } from "../shared";
import { AUTOSAVE_FAILED_MESSAGE } from "./report/constants";
import { usePickedOption } from "./report/usePickedOption";

// The short label a tagged note shows while its chips are hidden.
const SHORT_TAG_LABELS: Record<ParoleReportCaseNoteTag, string> = {
  FACILITY: "Facility",
  DISCIPLINARY: "Disciplinary",
};

// How many lines of a note the row shows before it clips. The full text is
// one click away.
const NOTE_PREVIEW_LINES = 3;

const TaggableRow = styled.div`
  position: relative;

  &:not(:last-child)::after {
    content: "";
    position: absolute;
    bottom: 0;
    left: ${rem(spacing.md)};
    right: ${rem(spacing.md)};
    border-bottom: 1px solid ${palette.slate20};
  }

  &:hover,
  &:focus-within {
    border-radius: ${PAROLE_RECORD_CORNER_RADIUS};
    box-shadow: inset 0 0 0 1px ${palette.slate60};
  }

  &:hover::after,
  &:focus-within::after,
  &:has(+ &:hover)::after,
  &:has(+ &:focus-within)::after {
    display: none;
  }
`;

// Opens the note in full. The row draws the hover and focus outline, so the
// button draws none of its own.
const NoteButton = styled(NoteRow)`
  gap: ${rem(spacing.md)};
  padding: ${rem(spacing.md)};
  border-bottom: 0;

  &:hover,
  &:focus-visible {
    background: transparent;
    outline: none;
  }
`;

// Leaves room on the right for the tag chips, which sit over the row.
const MetaLine = styled.div`
  display: flex;
  align-items: baseline;
  gap: ${rem(spacing.sm)};
  padding-right: ${rem(280)};
`;

const NoteSource = styled(Source)`
  ${typography.Sans14}
  color: ${palette.slate50};
`;

const ClampedNoteBody = styled(NoteBody)`
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: ${NOTE_PREVIEW_LINES};
  overflow: hidden;
`;

const TagArea = styled.div`
  position: absolute;
  top: ${rem(spacing.md)};
  right: ${rem(spacing.md)};
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: ${rem(spacing.xs)};
`;

// $hidesForChips hides the label while the chips show in its place.
const TagLabel = styled.span<{ $hidesForChips: boolean }>`
  ${typography.Sans14}
  color: ${palette.slate60};
  font-style: italic;

  ${({ $hidesForChips }) =>
    $hidesForChips &&
    css`
      ${TaggableRow}:hover &,
      ${TaggableRow}:focus-within & {
        visibility: hidden;
      }
    `}
`;

// Hidden until the PHI hovers over the row or tabs into it. Hidden chips
// ignore clicks but stay focusable, so keyboard users can reach them.
const Chips = styled.div`
  position: absolute;
  top: ${rem(-6)};
  right: 0;
  display: flex;
  gap: ${rem(spacing.xs)};
  opacity: 0;
  pointer-events: none;

  ${TaggableRow}:hover &,
  ${TaggableRow}:focus-within & {
    opacity: 1;
    pointer-events: auto;
  }
`;

const Chip = styled.button.attrs({ type: "button" })<{ $selected: boolean }>`
  ${typography.Sans14}
  padding: ${rem(6)} ${rem(spacing.md)};
  border: 1px solid
    ${({ $selected }) => ($selected ? palette.pine4 : palette.slate20)};
  border-radius: ${rem(999)};
  background: ${palette.white};
  color: ${({ $selected }) => ($selected ? palette.pine4 : palette.slate70)};
  white-space: nowrap;
  cursor: pointer;

  &:hover {
    border-color: ${palette.pine4};
  }

  &:focus-visible {
    outline: 2px solid ${palette.signal.links};
    outline-offset: 2px;
  }
`;

const ErrorText = styled.span`
  ${typography.Sans12}
  margin-top: ${rem(spacing.xl)};
  color: ${palette.signal.error};
`;

/**
 * One case note in the case notes list with the PHI report. Clicking the
 * note opens it in full. In edit mode, hovering over the note or tabbing into
 * it shows two chips, Facility Notes and Disciplinary Notes. Picking one tags
 * the note, picking the other switches the tag, and picking the selected one
 * removes it. Otherwise a tagged note shows its tag's short label, such as
 * "Facility", as it does in read mode.
 *
 * @param mode - EDIT or READ.
 * @param source - What the note row names the note by, such as its type and
 *   contact modes.
 * @param date - The note's date.
 * @param body - The note's text.
 * @param tag - The note's tag, or null when it has none.
 * @param onOpen - Opens the note in full.
 * @param onSaveTag - Saves the PHI's tag, or removes the tag when it's
 *   null. Omit it for a note that can't be tagged, such as one without an
 *   Atlas note ID.
 */
export function UsIdTaggableCaseNote({
  mode,
  source,
  date,
  body,
  tag,
  onOpen,
  onSaveTag,
}: {
  mode: ParoleBoardReportMode;
  source: string;
  date: Date;
  body: string;
  tag: ParoleReportCaseNoteTag | null;
  onOpen: () => void;
  onSaveTag?: (tag: ParoleReportCaseNoteTag | null) => Promise<void>;
}) {
  const { shown, pick, saveFailed } =
    usePickedOption<ParoleReportCaseNoteTag | null>({
      value: tag,
      onSave: (picked) => onSaveTag?.(picked) ?? Promise.resolve(),
    });
  const editable = mode === "EDIT" && onSaveTag !== undefined;

  return (
    <TaggableRow>
      <NoteButton onClick={onOpen}>
        <MetaLine>
          <NoteSource>{source}</NoteSource>
          <NoteDate>{formatDateLong(date)}</NoteDate>
        </MetaLine>
        <ClampedNoteBody>{body}</ClampedNoteBody>
      </NoteButton>
      <TagArea>
        {shown && (
          <TagLabel $hidesForChips={editable}>
            {SHORT_TAG_LABELS[shown]}
          </TagLabel>
        )}
        {editable && (
          <Chips>
            {PAROLE_REPORT_CASE_NOTE_TAG.options.map((option) => (
              <Chip
                key={option}
                $selected={shown === option}
                aria-pressed={shown === option}
                onClick={() => pick(shown === option ? null : option)}
              >
                {CASE_NOTE_TAG_LABELS[option]}
              </Chip>
            ))}
          </Chips>
        )}
        {saveFailed && (
          <ErrorText role="alert">{AUTOSAVE_FAILED_MESSAGE}</ErrorText>
        )}
      </TagArea>
    </TaggableRow>
  );
}
