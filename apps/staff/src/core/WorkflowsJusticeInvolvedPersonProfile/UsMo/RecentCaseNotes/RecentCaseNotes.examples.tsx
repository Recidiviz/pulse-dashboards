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

import React from "react";

import { CaseNote } from "../../../CaseNotes";
import { RecentCaseNotesView } from ".";

// Required by Storybook's CSF indexer. Title is auto-derived from the file path.
export default {};

const Frame: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ maxWidth: 520, width: "100%" }}>{children}</div>
);

const NOTE_TEMPLATES: Array<Pick<CaseNote, "source" | "body">> = [
  {
    source: "POV, UA",
    body: "Client reported as directed and completed a UA, which was negative. Client reports steady hours at work and provided pay stubs. NRD in two weeks.",
  },
  {
    source: "HV",
    body: "Home visit completed. Client was present at the residence and the home was in order. No concerns reported by household members.",
  },
  {
    source: "PHONE",
    body: "Phone check-in. Client confirmed current address and employment. No new concerns reported.",
  },
  {
    source: "POV",
    body: "Client reported as directed. Client provided proof of enrollment in the support group and has attended two sessions. Reviewed payment plan and upcoming case plan goals. Client plans to have fees paid in full by the end of the year and will bring receipts to the next office visit. Client denied substance use and reported no new contact with law enforcement since the last visit. Directed client to report back in two weeks.",
  },
];

// Newest first, one week apart, cycling through the templates above.
function makeNotes(count: number): CaseNote[] {
  return Array.from({ length: count }, (_, i) => {
    const template = NOTE_TEMPLATES[i % NOTE_TEMPLATES.length];
    return {
      id: `note-${i}`,
      date: new Date(2026, 10, 30 - i * 7),
      ...template,
    };
  });
}

/** The full 15 notes: three pages of 5. */
export const FifteenNotes = () => (
  <Frame>
    <RecentCaseNotesView notes={makeNotes(15)} />
  </Frame>
);

/** 7 notes: a full first page and a short second page. */
export const SevenNotes = () => (
  <Frame>
    <RecentCaseNotesView notes={makeNotes(7)} />
  </Frame>
);

/** 3 notes fit on one page, so no pagination controls. */
export const ThreeNotes = () => (
  <Frame>
    <RecentCaseNotesView notes={makeNotes(3)} />
  </Frame>
);

export const Empty = () => (
  <Frame>
    <RecentCaseNotesView notes={[]} />
  </Frame>
);
