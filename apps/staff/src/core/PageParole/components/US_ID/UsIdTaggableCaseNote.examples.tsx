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

import { ParoleReportCaseNoteTag } from "~datatypes";

import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { UsIdTaggableCaseNote } from "./UsIdTaggableCaseNote";

// Required by the custom CSF indexer. Title auto-derives from the file path.
export default {};

// Synthetic notes, with one already tagged.
const NOTES: Array<{
  source: string;
  date: Date;
  body: string;
  tag: ParoleReportCaseNoteTag | null;
}> = [
  {
    source: "Supervision Notes - Positive",
    date: new Date(2026, 0, 14),
    body:
      "Attended the scheduled office meeting. Reported steady employment " +
      "and no compliance issues. Discussed the upcoming housing transition.",
    tag: null,
  },
  {
    source: "Facility Notes - Work History",
    date: new Date(2025, 10, 3),
    body:
      "Did not report back to the facility after a scheduled work-release " +
      "shift. The employer confirmed the resident left the job site at the " +
      "usual time. Facility staff started the escape protocol and contacted " +
      "family, who had not heard from the resident.",
    tag: "FACILITY",
  },
  {
    source: "Supervision Notes - Case Manager Contact",
    date: new Date(2025, 8, 3),
    body: "Home visit at the listed residence. Resident was cooperative.",
    tag: null,
  },
];

/**
 * A few case notes as the list shows them with the PHI report, backed by
 * local state, so tagging works as it does against the report. Hover over a
 * note, or tab into it, to see its chips.
 */
function Notes({ mode }: { mode: ParoleBoardReportMode }) {
  const [tags, setTags] = useState(NOTES.map((note) => note.tag));

  return (
    <div
      style={{
        width: 950,
        padding: 24,
        display: "flex",
        flexDirection: "column",
      }}
    >
      {NOTES.map((note, index) => (
        <UsIdTaggableCaseNote
          key={note.body}
          mode={mode}
          source={note.source}
          date={note.date}
          body={note.body}
          tag={tags[index]}
          onOpen={() => undefined}
          onSaveTag={async (tag) =>
            setTags((current) =>
              current.map((value, i) => (i === index ? tag : value)),
            )
          }
        />
      ))}
    </div>
  );
}

export const EditMode = () => <Notes mode="EDIT" />;

export const ReadMode = () => <Notes mode="READ" />;
