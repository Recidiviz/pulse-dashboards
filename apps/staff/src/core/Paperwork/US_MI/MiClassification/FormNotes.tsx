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

import { observer } from "mobx-react-lite";
import { ReactElement, useState } from "react";

import {
  adSeg,
  ClassificationNote,
  latestIncidents,
  UsMiAssessmentQuestionNote,
} from "~datatypes";

import { formatWorkflowsDate, toTitleCase } from "../../../../utils";
import {
  NoNoteFound,
  NoteDate,
  NoteEvent,
  NoteField,
  NoteHeader,
  NoteMisconducts,
  NotesBox,
  NotesContainer,
  NotesRow,
  NoteStatute,
  ViewMoreQuestionNotes,
} from "./Styles";

export function formatClassificationNote(date: Date | string | null) {
  if (date instanceof Date) return formatWorkflowsDate(date);
  if (typeof date === "string") return formatWorkflowsDate(new Date(date));
  return "Present";
}

function dateKey(date: Date | string | null | undefined): string {
  return date instanceof Date ? date.toISOString() : String(date);
}

export const NoteRow = observer(function NoteRow({
  event,
  date,
  statute,
}: {
  event: string;
  date: Date | string;
  statute?: { code: string; columnWidthCh: number };
}) {
  return (
    <NotesRow className="fs-exclude">
      {statute && (
        <NoteStatute $widthCh={statute.columnWidthCh}>
          {statute.code}
        </NoteStatute>
      )}
      <NoteEvent>{event}</NoteEvent>
      <NoteDate>
        {typeof date === "string" ? date : formatWorkflowsDate(date)}
      </NoteDate>
    </NotesRow>
  );
});

function newestIncidentsFirst(incidents: latestIncidents): latestIncidents {
  return incidents.toSorted(
    (a, b) => b.incidentDate.getTime() - a.incidentDate.getTime(),
  );
}

function incidentEvent(incident: latestIncidents[number]): string {
  return (
    incident.infractionTypeRawText?.replaceAll("@@", " & ") ??
    "Unknown incident"
  );
}

function toGoodBehaviorRows(
  adSegPlacements: adSeg | adSeg[],
  incidents: latestIncidents,
): NoteRowData[] {
  if (!Array.isArray(adSegPlacements)) adSegPlacements = [adSegPlacements];
  // Sort on the raw dates, since ad seg rows display a formatted date range.
  return [
    ...adSegPlacements.map((adSeg) => ({
      sortTime: adSeg.adSegStartDate?.getTime() ?? 0,
      event: "Administrative Segregation",
      date: `${formatClassificationNote(adSeg.adSegStartDate)} – ${
        formatClassificationNote(adSeg.adSegEndDateExclusive) ?? "present"
      }`,
    })),
    ...incidents.map((incident) => ({
      sortTime: incident.incidentDate.getTime(),
      event: incidentEvent(incident),
      date: incident.incidentDate,
    })),
  ]
    .toSorted((a, b) => b.sortTime - a.sortTime)
    .map(({ event, date }) => ({ event, date }));
}

// Returns undefined for notes that are not one of the good behavior kinds.
function goodBehaviorNotes(
  note: ClassificationNote,
  noteInfo: UsMiAssessmentQuestionNote,
): { header?: string; rows: NoteRowData[] } | undefined {
  switch (note.kind) {
    case "goodBehaviorFourMonth":
      return {
        header: noteInfo.header,
        rows: toGoodBehaviorRows(
          note.data.latestAdSegPlacement ?? [],
          note.data.latestIncidents,
        ),
      };
    case "goodBehaviorPastYear":
      return {
        header: noteInfo.secondary,
        rows: toGoodBehaviorRows(
          note.data.adSegPlacementsList ?? [],
          note.data.incidentsList ?? [],
        ),
      };
    default:
      return undefined;
  }
}

type NoteRowData = { event: string; date: Date | string };

type QuestionNoteRows = {
  header?: string;
  // One element per line of the note, each with its own key.
  rows: ReactElement[];
  // Whether to show the question's "not found" text in place of the rows.
  notFound: boolean;
  // Whether the form shows only the first rows until the user asks for more.
  collapsible: boolean;
};

/**
 * Returns the lines of a question's note as separate elements, so that the
 * printed form can break a long list across pages between any two of them.
 */
export function questionNoteRows(
  note: ClassificationNote | null | undefined,
  noteInfo: UsMiAssessmentQuestionNote,
): QuestionNoteRows {
  if (
    !note ||
    (note.kind === "vfo" && note.data.vfoLevelDetail === null) ||
    (note.kind === "releases" && note.data.prevReleaseDate === null) ||
    (note.kind === "adSeg" && note.data.numAdSegStartsInPast36Months === 0)
  ) {
    return {
      header: noteInfo.header,
      rows: [],
      notFound: true,
      collapsible: false,
    };
  }

  const goodBehavior = goodBehaviorNotes(note, noteInfo);
  if (goodBehavior) {
    return {
      header: goodBehavior.header,
      rows: goodBehavior.rows.map(({ event, date }) => (
        <NoteRow
          key={`good-behavior-note-${event}-${dateKey(date)}`}
          event={event}
          date={date}
        />
      )),
      notFound: goodBehavior.rows.length === 0,
      collapsible: true,
    };
  }

  const found = { header: noteInfo.header, notFound: false };

  switch (note.kind) {
    case "vfo":
      return {
        ...found,
        rows: [
          <NoteRow
            key="vfo-note"
            event={`VFO: ${note.data.vfoLevelDetail}`}
            date={note.data.assessmentDate}
          />,
        ],
        collapsible: false,
      };
    case "age":
      return {
        ...found,
        rows: [
          <NotesRow key="age-note" className="fs-exclude">
            {`${note.data.birthdate ? formatWorkflowsDate(note.data.birthdate) : "Not Found"} (age: ${note.data.age})`}
          </NotesRow>,
        ],
        collapsible: false,
      };
    case "felony": {
      const statuteColumnWidthCh = Math.max(
        0,
        ...note.data.map((felony) => felony.statute.length),
      );
      return {
        ...found,
        rows: note.data.map((felony) => (
          <NoteRow
            key={`felony-note-${felony.description}-${dateKey(felony.imposedDate)}`}
            statute={
              statuteColumnWidthCh > 0
                ? { code: felony.statute, columnWidthCh: statuteColumnWidthCh }
                : undefined
            }
            event={toTitleCase(felony.description)}
            date={felony.imposedDate}
          />
        )),
        collapsible: false,
      };
    }
    case "adSeg":
      return {
        ...found,
        rows: (note.data.adSegStartsList ?? []).map((listItem) => (
          <NotesRow
            key={`adseg-note-${dateKey(listItem.adSegStartDate)}`}
            className="fs-exclude"
          >
            <NoteField>Placement</NoteField>
            <NoteMisconducts>
              {`${formatClassificationNote(listItem.adSegStartDate)} – ${
                formatClassificationNote(listItem.adSegEndDateExclusive) ??
                "present"
              }`}
            </NoteMisconducts>
          </NotesRow>
        )),
        collapsible: true,
      };
    case "releases":
      return {
        ...found,
        rows: [
          <NotesRow key="release-date-note" className="fs-exclude">
            <NoteField>{`Most recent release: `}</NoteField>
            <NoteField>
              {formatClassificationNote(note.data.prevReleaseDate)}
            </NoteField>
          </NotesRow>,
          <NotesRow key="release-level-note" className="fs-exclude">
            <NoteField>TRUE security level at release</NoteField>
            <NoteField>
              {" "}
              {note.data.prevReleaseTrueLevel
                ? `Level ${note.data.prevReleaseTrueLevel}`
                : `Unknown`}
            </NoteField>
          </NotesRow>,
        ],
        collapsible: false,
      };
    case "programs":
      return {
        ...found,
        rows: note.data.map((program) => (
          <NoteRow
            key={`program-note-${program.programName}-${dateKey(program.completionDate)}`}
            event={program.programName}
            date={program.completionDate}
          />
        )),
        collapsible: true,
      };
    case "incidents":
      return {
        ...found,
        rows: newestIncidentsFirst(note.data.incidentsList ?? []).map(
          (incident) => (
            <NoteRow
              key={`incidents-note-${incident.incarcerationIncidentId}`}
              event={incidentEvent(incident)}
              date={incident.incidentDate}
            />
          ),
        ),
        collapsible: true,
      };
    default:
      return { ...found, rows: [], collapsible: false };
  }
}

const COLLAPSED_ROW_COUNT = 4;

export const QuestionNotes = function QuestionNotes({
  note,
  noteInfo,
}: {
  note?: ClassificationNote | null;
  noteInfo?: UsMiAssessmentQuestionNote;
}) {
  const [showMore, updateShowMore] = useState(false);

  if (!noteInfo) return null;

  const { header, rows, notFound, collapsible } = questionNoteRows(
    note,
    noteInfo,
  );

  if (notFound)
    return (
      <NotesContainer>
        <NoteHeader>{header}</NoteHeader>
        <NoNoteFound>{noteInfo.notfound}</NoNoteFound>
      </NotesContainer>
    );

  const viewMore = collapsible && rows.length > COLLAPSED_ROW_COUNT && (
    <ViewMoreQuestionNotes
      onClick={(e) => {
        e.preventDefault();
        updateShowMore(!showMore);
      }}
    >
      {showMore ? "Show Fewer" : "Show More"}
    </ViewMoreQuestionNotes>
  );
  const isGoodBehavior =
    note?.kind === "goodBehaviorFourMonth" ||
    note?.kind === "goodBehaviorPastYear";

  return (
    <NotesContainer>
      <NoteHeader>{header}</NoteHeader>
      <NotesBox>
        {collapsible && !showMore ? rows.slice(0, COLLAPSED_ROW_COUNT) : rows}
        {isGoodBehavior && viewMore}
      </NotesBox>
      {!isGoodBehavior && viewMore}
    </NotesContainer>
  );
};
