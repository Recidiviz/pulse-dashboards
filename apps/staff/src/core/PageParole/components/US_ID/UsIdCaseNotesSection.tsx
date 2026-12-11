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
import { subYears } from "date-fns";
import { rem } from "polished";
import { useMemo, useState } from "react";
import styled from "styled-components";

import { ParoleCaseNote, ParoleReportCaseNoteTag } from "~datatypes";
import { palette } from "~design-system";

import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import {
  CASE_NOTE_YEARS,
  IdentifiedCaseNote,
  ResolvedCaseNotes,
} from "../../../../ParoleStore/report/caseNotes";
import {
  CaseNote,
  NoteBody,
  NoteDate,
  NoteMeta,
  NoteRow,
  NotesList,
  Source,
} from "../../../CaseNotes";
import { Pagination } from "../../../Pagination/Pagination";
import {
  PAROLE_RECORD_CORNER_RADIUS,
  paroleRecordCardStyles,
  ParoleSubsection,
  ParoleSubsectionCaption,
  ParoleSubsectionHeading,
  ParoleSubsectionTitle,
} from "../ParoleCaseProfileStyles";
import {
  SearchIcon,
  SearchInput,
  SearchInputWrapper,
} from "../ParoleListTableParts";
import {
  ParoleRecordModal,
  ParoleRecordModalNarrative,
} from "../ParoleRecordModal";
import { formatDateLong, parseIsoDate } from "../shared";
import { caseNoteMatchesQuery } from "./caseNoteSearch";
import { usIdCaseNoteSource } from "./caseNoteSource";
import { reportLinkButtonStyles } from "./report/reportFieldControls";
import { ReportMissingValue } from "./report/ReportMissingValue";
import {
  UsIdCaseNotesFilter,
  UsIdCaseNotesFilterGroup,
} from "./UsIdCaseNotesFilter";
import {
  UsIdSelectedCaseNotes,
  UsIdSelectedCaseNotesModal,
} from "./UsIdSelectedCaseNotes";
import { UsIdTaggableCaseNote } from "./UsIdTaggableCaseNote";

/** How many notes one page of the list holds. */
export const US_ID_NOTES_PER_PAGE = 10;

const SubsectionHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: ${rem(spacing.md)};
`;

const HeaderActions = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: ${rem(spacing.sm)};
`;

const PreviewButton = styled.button.attrs({ type: "button" })`
  ${reportLinkButtonStyles}
  text-decoration: underline;
`;

// Holds the search box and filter above the list with the PHI report.
const Toolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${rem(spacing.md)};
`;

const NotesFrame = styled.div`
  ${paroleRecordCardStyles}
  padding: 0;
  background-color: transparent;
  border-radius: ${PAROLE_RECORD_CORNER_RADIUS};
  overflow: hidden;
  border: 0;
  box-shadow: inset 0 0 0 1px ${palette.slate10};
`;

const UsIdNoteRow = styled(NoteRow)`
  position: relative;
  gap: ${rem(spacing.md)};
  padding: ${rem(spacing.md)};
  border-bottom: 0;

  &:not(:last-child)::after {
    content: "";
    position: absolute;
    bottom: 0;
    left: ${rem(spacing.md)};
    right: ${rem(spacing.md)};
    border-bottom: 1px solid ${palette.slate20};
  }

  &:hover,
  &:focus-visible {
    background: transparent;
    border-radius: ${PAROLE_RECORD_CORNER_RADIUS};
    box-shadow: inset 0 0 0 1px ${palette.slate60};
  }

  &:hover::after,
  &:focus-visible::after,
  &:has(+ &:hover)::after,
  &:has(+ &:focus-visible)::after {
    display: none;
  }
`;

const UsIdNoteSource = styled(Source)`
  ${typography.Sans14}
  color: ${palette.slate50};
`;

/** How many lines of a note the row preview shows before it clips. */
const NOTE_PREVIEW_LINES = 3;

/**
 * Clips the preview to NOTE_PREVIEW_LINES, so it matches the box it is drawn
 * in at any column width and reflows when that width changes. The full text
 * is one click away in the Case Note modal.
 */
const ClampedNoteBody = styled(NoteBody)`
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: ${NOTE_PREVIEW_LINES};
  overflow: hidden;
`;

/**
 * A case note plus the two values the filter groups match on. The source is
 * the label shown on the row and in the modal.
 */
type UsIdCaseNote = CaseNote & {
  noteType: string;
  contactTypes: Array<string>;
  // The note as the profile sent it, which tagging saves a copy of.
  caseNote: ParoleCaseNote;
};

/**
 * Turns a wire case note into the shape the shared note list renders, named
 * as usIdCaseNoteSource names it.
 *
 * @param note - One case note from the parole case record.
 */
function toCaseNote(note: ParoleCaseNote): UsIdCaseNote {
  return {
    id: note.id,
    source: usIdCaseNoteSource(note),
    noteType: note.type,
    contactTypes: note.contactTypes,
    date: parseIsoDate(note.date),
    body: note.body,
    caseNote: note,
  };
}

/**
 * Returns the earliest date the case notes list shows, CASE_NOTE_YEARS back
 * from today. It counts calendar years, not a duration: subYears lands on the
 * same day N years back, so a note can't drift across the boundary as leap
 * days accumulate.
 */
function caseNoteListCutoff(): Date {
  return subYears(new Date(), CASE_NOTE_YEARS);
}

/**
 * Returns whether the case notes list shows a note the PHI can tag, one from
 * the last CASE_NOTE_YEARS years with an Atlas note ID. The PHI report needs
 * a tagged note only when there's one to tag.
 *
 * @param caseNotes - The resident's case notes as the profile sends them.
 */
export function usIdHasTaggableCaseNotes(
  caseNotes: ParoleCaseNote[] | undefined,
): boolean {
  const cutoff = caseNoteListCutoff();
  return (caseNotes ?? []).some(
    (note) =>
      note.externalId !== undefined && parseIsoDate(note.date) >= cutoff,
  );
}

/**
 * What the case notes list needs to tag notes for the PHI report: the
 * notes the PHI tagged, and how to save a tag or remove one.
 */
export type UsIdCaseNotesReport = {
  mode: ParoleBoardReportMode;
  section: ResolvedCaseNotes;
  onTag: (
    note: IdentifiedCaseNote,
    tag: ParoleReportCaseNoteTag,
  ) => Promise<void>;
  onUntag: (noteId: string) => Promise<void>;
  // Whether the report needs a tagged note and has none, which the review
  // page marks Missing.
  tagMissing?: boolean;
};

/**
 * Returns each distinct value in display order, with how many notes carry it.
 *
 * @param notes - The notes to tally.
 * @param valuesOf - The values one note carries for the group being tallied.
 */
function tallyValues(
  notes: Array<UsIdCaseNote>,
  valuesOf: (note: UsIdCaseNote) => Array<string>,
) {
  const counts = new Map<string, number>();
  for (const note of notes) {
    for (const value of valuesOf(note)) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
  }
  return {
    values: [...counts.keys()].sort(),
    counts,
  };
}

/**
 * US_ID's Case Notes subsection. Lists the notes newest first, ten to a
 * page; each row opens the full text in a modal, since Idaho's notes average
 * a few hundred characters and run into the thousands.
 *
 * With the PHI report, the PHI tags notes from the list as Facility Notes or
 * Disciplinary Notes to put them in the report. Each note shows its tag and
 * chips to change it. See UsIdTaggableCaseNote. In read mode, for the review
 * page and commissioners, the subsection shows only the notes the report
 * keeps, grouped by tag, rather than the list. See UsIdSelectedCaseNotes.
 *
 * @param caseNotes - The case's notes.
 * @param report - The PHI report's Case Notes, or undefined when the profile
 *   shows no report.
 */
export function UsIdCaseNotesSection({
  caseNotes,
  report,
}: {
  caseNotes?: Array<ParoleCaseNote>;
  report?: UsIdCaseNotesReport;
}) {
  const [currentPage, setCurrentPage] = useState(0);
  const [selectedTypes, setSelectedTypes] = useState<Set<string>>();
  const [selectedContactTypes, setSelectedContactTypes] =
    useState<Set<string>>();
  const [selectedNote, setSelectedNote] = useState<CaseNote | undefined>(
    undefined,
  );
  const [previewOpen, setPreviewOpen] = useState(false);
  const [query, setQuery] = useState("");
  const withReport = report !== undefined;

  const notes = useMemo(() => {
    const cutoff = caseNoteListCutoff();
    return (caseNotes ?? [])
      .map(toCaseNote)
      .filter((note) => note.date >= cutoff)
      .sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [caseNotes]);

  const { values: noteTypes, counts: countsByType } = useMemo(
    () => tallyValues(notes, (note) => [note.noteType]),
    [notes],
  );

  const { values: contactTypes, counts: countsByContactType } = useMemo(
    () => tallyValues(notes, (note) => note.contactTypes),
    [notes],
  );

  // The menu hides a group with a single option, and a filter the reader
  // can't see must never hide notes, so a hidden group's selection is ignored.
  const activeTypes = noteTypes.length > 1 ? selectedTypes : undefined;
  const activeContactTypes =
    contactTypes.length > 1 ? selectedContactTypes : undefined;

  // Undefined means no filter yet, which shows everything -- the types are
  // derived from the notes, so there is no full set to seed state with. A note
  // with no contact type has nothing to match on, so the contact type filter
  // never hides it. The keyword search comes with the PHI report, so the list
  // without it is unchanged.
  const visibleNotes = useMemo(
    () =>
      notes.filter(
        (note) =>
          (!activeTypes || activeTypes.has(note.noteType)) &&
          (!activeContactTypes ||
            note.contactTypes.length === 0 ||
            note.contactTypes.some((contactType) =>
              activeContactTypes.has(contactType),
            )) &&
          (!withReport || caseNoteMatchesQuery(note.caseNote, query)),
      ),
    [notes, activeTypes, activeContactTypes, withReport, query],
  );

  if (report?.mode === "READ") {
    return (
      <ParoleSubsection>
        <ParoleSubsectionTitle>Recent Case Notes</ParoleSubsectionTitle>
        {report.tagMissing ? (
          <ReportMissingValue />
        ) : (
          <UsIdSelectedCaseNotes section={report.section} />
        )}
      </ParoleSubsection>
    );
  }

  const totalPages = Math.ceil(visibleNotes.length / US_ID_NOTES_PER_PAGE);
  const pageStart = currentPage * US_ID_NOTES_PER_PAGE;
  const pageNotes = visibleNotes.slice(
    pageStart,
    pageStart + US_ID_NOTES_PER_PAGE,
  );

  // Any filter change can leave the reader past the end of a shorter list.
  function applyQuery(text: string) {
    setQuery(text);
    setCurrentPage(0);
  }

  function applyTypes(types: Set<string> | undefined) {
    setSelectedTypes(types);
    setCurrentPage(0);
  }

  function applyContactTypes(types: Set<string> | undefined) {
    setSelectedContactTypes(types);
    setCurrentPage(0);
  }

  function toggled(
    current: Set<string> | undefined,
    all: Array<string>,
    value: string,
  ) {
    const next = new Set(current ?? all);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    return next;
  }

  const allFilterGroups: Array<UsIdCaseNotesFilterGroup> = [
    {
      title: "Note Type",
      options: noteTypes,
      selectedOptions: new Set(activeTypes ?? noteTypes),
      countsByOption: countsByType,
      onToggleOption: (type) =>
        applyTypes(toggled(activeTypes, noteTypes, type)),
      onSelectOnlyOption: (type) => applyTypes(new Set([type])),
    },
    {
      title: "Contact Type",
      options: contactTypes,
      selectedOptions: new Set(activeContactTypes ?? contactTypes),
      countsByOption: countsByContactType,
      onToggleOption: (type) =>
        applyContactTypes(toggled(activeContactTypes, contactTypes, type)),
      onSelectOnlyOption: (type) => applyContactTypes(new Set([type])),
    },
  ];
  const filterGroups = allFilterGroups.filter(
    ({ options }) => options.length > 1,
  );

  // The report keys each tag on the note's Atlas ID.
  const tagsByNoteId = new Map(
    report?.section.rows.map((row) => [row.id, row.fields.tag.value]),
  );

  const caption = () => {
    if (notes.length === 0) {
      return `No case notes in the last ${CASE_NOTE_YEARS} years`;
    }
    if (report) {
      return (
        "Hover and select a category for notes you'd like to add to the " +
        `report. Showing case notes from the last ${CASE_NOTE_YEARS} ` +
        "years only."
      );
    }
    return `Showing case notes from the last ${CASE_NOTE_YEARS} years`;
  };

  const filterMenu = filterGroups.length > 0 && (
    <UsIdCaseNotesFilter
      groups={filterGroups}
      onSelectAll={() => {
        applyTypes(undefined);
        applyContactTypes(undefined);
      }}
      onClearAll={() => {
        applyTypes(new Set());
        applyContactTypes(new Set());
      }}
    />
  );

  return (
    <ParoleSubsection>
      <SubsectionHeader>
        <ParoleSubsectionHeading>
          <ParoleSubsectionTitle>
            {report ? "Recent Case Notes" : "Case Notes"}
          </ParoleSubsectionTitle>
          <ParoleSubsectionCaption>{caption()}</ParoleSubsectionCaption>
        </ParoleSubsectionHeading>
        <HeaderActions>
          {report && (
            <PreviewButton onClick={() => setPreviewOpen(true)}>
              Preview Selected Notes
            </PreviewButton>
          )}
          {!report && filterMenu}
        </HeaderActions>
      </SubsectionHeader>
      {report && notes.length > 0 && (
        <Toolbar>
          <SearchInputWrapper>
            <SearchIcon />
            <SearchInput
              className="fs-exclude"
              value={query}
              onChange={(event) => applyQuery(event.target.value)}
              placeholder="Keyword search"
              aria-label="Keyword search"
            />
          </SearchInputWrapper>
          {filterMenu}
        </Toolbar>
      )}
      {notes.length > 0 && visibleNotes.length === 0 && (
        <ParoleSubsectionCaption>
          {query.trim()
            ? "No case notes match the search"
            : "No case notes match the selected filters"}
        </ParoleSubsectionCaption>
      )}
      {visibleNotes.length > 0 && (
        <>
          <NotesFrame data-testid="us-id-case-notes-list">
            <NotesList>
              {pageNotes.map((note) => {
                if (!report) {
                  return (
                    <UsIdNoteRow
                      key={note.id}
                      onClick={() => setSelectedNote(note)}
                    >
                      <NoteMeta>
                        <UsIdNoteSource>{note.source}</UsIdNoteSource>
                        <NoteDate>{formatDateLong(note.date)}</NoteDate>
                      </NoteMeta>
                      <ClampedNoteBody>{note.body}</ClampedNoteBody>
                    </UsIdNoteRow>
                  );
                }
                const { externalId } = note.caseNote;
                return (
                  <UsIdTaggableCaseNote
                    key={note.id}
                    mode={report.mode}
                    source={note.source}
                    date={note.date}
                    body={note.body}
                    tag={(externalId && tagsByNoteId.get(externalId)) || null}
                    onOpen={() => setSelectedNote(note)}
                    // A note without an Atlas note ID can't be tagged, since
                    // nothing would keep the tag on it.
                    onSaveTag={
                      externalId === undefined
                        ? undefined
                        : (tag) =>
                            tag
                              ? report.onTag(
                                  { ...note.caseNote, externalId },
                                  tag,
                                )
                              : report.onUntag(externalId)
                    }
                  />
                );
              })}
            </NotesList>
          </NotesFrame>
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
            summary={`${pageStart + 1}-${pageStart + pageNotes.length} of ${
              visibleNotes.length
            }`}
          />
        </>
      )}

      <ParoleRecordModal
        isOpen={selectedNote !== undefined}
        title="Case Note"
        onRequestClose={() => setSelectedNote(undefined)}
      >
        {selectedNote && (
          <>
            <NoteMeta>
              <UsIdNoteSource>{selectedNote.source}</UsIdNoteSource>
              <NoteDate>{formatDateLong(selectedNote.date)}</NoteDate>
            </NoteMeta>
            <ParoleRecordModalNarrative>
              {selectedNote.body}
            </ParoleRecordModalNarrative>
          </>
        )}
      </ParoleRecordModal>
      {report && (
        <UsIdSelectedCaseNotesModal
          isOpen={previewOpen}
          onRequestClose={() => setPreviewOpen(false)}
          section={report.section}
          onUntag={report.onUntag}
        />
      )}
    </ParoleSubsection>
  );
}
