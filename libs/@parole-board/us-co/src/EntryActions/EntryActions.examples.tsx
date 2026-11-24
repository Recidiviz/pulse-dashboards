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

import { rem } from "polished";
import { useState } from "react";
import styled from "styled-components";

import { semantics } from "~@parole-board/common";
import { september2026 } from "~@parole-board/common/fixtures";

import { ActionBar } from "../ActionBar/ActionBar";
import { toEntrySelection } from "../model/entrySelection";
import { CancelToggle } from "./CancelToggle";
import { EntryActions } from "./EntryActions";

function fixtureEntry(
  id: string,
  entries: typeof september2026.entries = september2026.entries,
) {
  const entry = entries.find((e) => e.id === id);
  if (!entry) throw new Error(`No fixture entry ${id}`);
  return entry;
}

// The grey band the action bar sits in on the Public Calendar screen.
const Band = styled.div`
  display: flex;
  justify-content: flex-end;
  padding: ${rem(semantics.space.md)};
  background: ${semantics.surface.muted};
`;

// The action bar with the entries selected, as the Public Calendar screen
// shows it. It opens and closes the question like useEntryDelete and flips
// Cancel and Undo like the container does, so the example can be clicked
// through. Delete, Cancel and Undo send no request.
function SelectedEntries({
  ids,
  canDelete,
  canCancel = false,
  entries,
  submitting = false,
  initiallyConfirming = false,
}: {
  ids: string[];
  canDelete: boolean;
  canCancel?: boolean;
  entries?: typeof september2026.entries;
  submitting?: boolean;
  initiallyConfirming?: boolean;
}) {
  const selected = ids.map((id) => fixtureEntry(id, entries));
  const summary = toEntrySelection(selected);
  const [confirming, setConfirming] = useState(initiallyConfirming);
  const [cancelled, setCancelled] = useState(
    selected.every((entry) => entry.cancelled),
  );
  return (
    <Band>
      <ActionBar selected={selected}>
        <EntryActions
          {...summary}
          canDelete={canDelete}
          confirming={confirming}
          deleting={false}
          onDeleteRequest={() => setConfirming(true)}
          onDeleteConfirm={() => setConfirming(false)}
          onDeleteCancel={() => setConfirming(false)}
        >
          <CancelToggle
            {...summary}
            cancelled={cancelled}
            canCancel={canCancel}
            submitting={submitting}
            onCancel={() => setCancelled(true)}
            onUndo={() => setCancelled(false)}
          />
        </EntryActions>
      </ActionBar>
    </Band>
  );
}

function SelectedEntry({
  id,
  ...props
}: { id: string } & Omit<Parameters<typeof SelectedEntries>[0], "ids">) {
  return <SelectedEntries ids={[id]} {...props} />;
}

const FULL_BOARD = "2026-09-11:FULL_BOARD:Full Board";
const BUSINESS_MEETING = "2026-09-25:BUSINESS_MEETING:Business Meeting";

/** The month with the Business Meeting on the 25th cancelled too. */
const entriesWithCancelledBusinessMeeting = september2026.entries.map((e) =>
  e.id === BUSINESS_MEETING ? { ...e, cancelled: true } : e,
);

export default {};

// Hearings can't be cancelled, so the bar has only Delete.
export const HearingSelected = () => (
  <SelectedEntry id="2026-09-14:HEARING:FCF" canDelete />
);

export const FullBoardSelected = () => (
  <SelectedEntry id={FULL_BOARD} canDelete canCancel />
);

// A cancelled Full Board meeting can still be deleted, so the bar keeps
// Delete next to Undo.
export const CancelledFullBoardSelected = () => (
  <SelectedEntry
    id={FULL_BOARD}
    canDelete
    canCancel
    entries={september2026.entriesWithCancelledMeeting}
  />
);

// Business Meetings can only be cancelled, so the bar has no Delete.
export const BusinessMeetingSelected = () => (
  <SelectedEntry id={BUSINESS_MEETING} canDelete={false} canCancel />
);

export const CancelledBusinessMeetingSelected = () => (
  <SelectedEntry
    id={BUSINESS_MEETING}
    canDelete={false}
    canCancel
    entries={entriesWithCancelledBusinessMeeting}
  />
);

export const CancellingFullBoard = () => (
  <SelectedEntry id={FULL_BOARD} canDelete canCancel submitting />
);

const SEVERAL_HEARINGS = [
  "2026-09-14:HEARING:FCF",
  "2026-09-15:HEARING:CCF",
  "2026-09-15:HEARING:SCF",
];

// Three hearings on two days: hearings can't be cancelled, so the bar has
// only "Delete 3 hearings".
export const SeveralHearingsSelected = () => (
  <SelectedEntries ids={SEVERAL_HEARINGS} canDelete />
);

// "Delete 3 hearings" opened its question, "Delete 3 hearings?".
export const SeveralHearingsConfirming = () => (
  <SelectedEntries ids={SEVERAL_HEARINGS} canDelete initiallyConfirming />
);

// Two Full Board meetings, neither cancelled: "Cancel 2 meetings" and
// "Delete 2 hearings".
export const SeveralMeetingsSelected = () => (
  <SelectedEntries
    ids={[FULL_BOARD, "2026-09-18:FULL_BOARD:Full Board"]}
    canDelete
    canCancel
  />
);

// A Full Board and a Business Meeting, both cancelled: "Undo cancel", and no
// Delete, since a Business Meeting can only be cancelled.
export const SeveralCancelledMeetingsSelected = () => (
  <SelectedEntries
    ids={[FULL_BOARD, BUSINESS_MEETING]}
    canDelete={false}
    canCancel
    entries={entriesWithCancelledBusinessMeeting.map((e) =>
      e.id === FULL_BOARD ? { ...e, cancelled: true } : e,
    )}
  />
);

// A hearing and a Full Board meeting: hearings can't be cancelled, so the
// container passes canCancel false and the bar has only "Delete 2 hearings".
// A cancelled meeting with one that isn't gets no Cancel either.
export const MixedSelection = () => (
  <SelectedEntries ids={["2026-09-14:HEARING:FCF", FULL_BOARD]} canDelete />
);
