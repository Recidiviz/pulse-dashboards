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

import { format, subDays } from "date-fns";
import { omit } from "lodash";
import { useState } from "react";

import { CaseNotesInput, ParoleReportCaseNoteTag } from "~datatypes";

import {
  caseNoteReportRow,
  IdentifiedCaseNote,
  resolveCaseNotes,
} from "../../../../ParoleStore/report/caseNotes";
import {
  UsIdSelectedCaseNotes,
  UsIdSelectedCaseNotesModal,
} from "./UsIdSelectedCaseNotes";

// Required by the custom CSF indexer. Title auto-derives from the file path.
export default {};

type Rows = NonNullable<CaseNotesInput["rows"]>;

const daysAgo = (days: number) =>
  format(subDays(new Date(), days), "yyyy-MM-dd");

const note = (fields: Partial<IdentifiedCaseNote>): IdentifiedCaseNote => ({
  id: "0",
  externalId: "910001",
  type: "Supervision Notes",
  contactTypes: ["Positive"],
  contactTypeCodes: ["POS"],
  date: daysAgo(30),
  body:
    "Attended the scheduled office meeting. Reported steady employment and " +
    "no compliance issues.",
  ...fields,
});

// Synthetic notes still in the profile.
const IN_PROFILE: IdentifiedCaseNote[] = [
  note({}),
  note({
    externalId: "910002",
    type: "Facility Notes",
    contactTypes: ["Work History"],
    contactTypeCodes: ["WRKHST"],
    date: daysAgo(90),
    body:
      "Did not report back after a scheduled work-release shift. Facility " +
      "staff started the escape protocol.",
  }),
  note({
    externalId: "910003",
    type: "Supervision Notes",
    contactTypes: ["Case Manager Contact"],
    contactTypeCodes: ["CM Contact"],
    date: daysAgo(400),
    body: "Home visit at the listed residence. Resident was cooperative.",
  }),
];

// Tagged notes that have left the profile, kept as copies.
const AGED_OUT = note({
  externalId: "909990",
  date: daysAgo(4 * 365),
  body: "Reviewed the case plan. Resident agreed to enroll in a program.",
});
const STRUCK_OUT = note({
  externalId: "909991",
  type: "Facility Notes",
  contactTypes: ["Collateral"],
  contactTypeCodes: ["COLL"],
  date: daysAgo(200),
  body: "Unit staff reported two missed work shifts this week.",
});

const tag = (
  taggedNote: IdentifiedCaseNote,
  value: ParoleReportCaseNoteTag,
): Rows => {
  const { id, ...row } = caseNoteReportRow(taggedNote);
  return {
    [id]: {
      ...row,
      fields: {
        tag: { value, updatedBy: "phi@us_id.gov", updatedAt: new Date() },
      },
    },
  } as Rows;
};

const ALL_TAGS: Rows = {
  ...tag(IN_PROFILE[0], "DISCIPLINARY"),
  ...tag(IN_PROFILE[1], "FACILITY"),
  ...tag(IN_PROFILE[2], "FACILITY"),
  ...tag(AGED_OUT, "FACILITY"),
  ...tag(STRUCK_OUT, "DISCIPLINARY"),
};

/**
 * The grouped tagged notes backed by local state, so removing a struck-out
 * note's tag works as it does against the report.
 */
function SelectedNotes({
  startingRows,
  editable,
  inModal = false,
}: {
  startingRows: Rows;
  editable: boolean;
  inModal?: boolean;
}) {
  const [rows, setRows] = useState<Rows>(startingRows);
  const [open, setOpen] = useState(true);
  const section = resolveCaseNotes(IN_PROFILE, { rows });
  const onUntag = editable
    ? async (noteId: string) => setRows((current) => omit(current, noteId))
    : undefined;

  if (inModal) {
    return (
      <UsIdSelectedCaseNotesModal
        isOpen={open}
        onRequestClose={() => setOpen(false)}
        section={section}
        onUntag={onUntag}
      />
    );
  }
  return (
    <div style={{ width: 900, padding: 24 }}>
      <UsIdSelectedCaseNotes section={section} onUntag={onUntag} />
    </div>
  );
}

export const EditMode = () => (
  <SelectedNotes startingRows={ALL_TAGS} editable />
);

export const ReadMode = () => (
  <SelectedNotes startingRows={ALL_TAGS} editable={false} />
);

export const EmptyGroup = () => (
  <SelectedNotes startingRows={tag(IN_PROFILE[1], "FACILITY")} editable />
);

export const PreviewModal = () => (
  <SelectedNotes startingRows={ALL_TAGS} editable inModal />
);
