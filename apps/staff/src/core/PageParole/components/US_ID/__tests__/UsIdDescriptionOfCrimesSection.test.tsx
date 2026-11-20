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

import { act, fireEvent, render, screen, within } from "@testing-library/react";

import { DescriptionOfCrimesInput, ParoleOffense } from "~datatypes";

import { resolveDescriptionOfCrimes } from "../../../../../ParoleStore/report/descriptionOfCrimes";
import { MISSING_VALUE_TEXT } from "../report/constants";
import { AUTOSAVE_DELAY_MS } from "../report/useAutosavedText";
import {
  NO_INSTANT_OFFENSES_TEXT,
  UsIdDescriptionOfCrimesSection,
} from "../UsIdDescriptionOfCrimesSection";

const ROBBERY_LABEL = "Robbery §18-6501, Case # CR25-08-1142";
const ESCAPE_LABEL = "Escape §18-2505, Case # CR25-11-0877";
const BURGLARY_LABEL = "Burglary §18-1401, Case # 2019-CF-0077";

const DESCRIPTION =
  "Took about $300 from a store clerk at gunpoint.\n\nArrested two blocks away.";

function makeOffense(fields: Partial<ParoleOffense>): ParoleOffense {
  return {
    id: "1001",
    county: "Canyon County",
    docket: "CR25-08-1142",
    conviction: "Robbery",
    classFelony: "Felony",
    sentence: "10 years DOC",
    dateOfOffense: "2025-06-01",
    convictionDate: "2025-08-12",
    statute: "18-6501",
    ...fields,
  };
}

const OFFENSES = [
  makeOffense({}),
  makeOffense({
    id: "1002",
    docket: "CR25-11-0877",
    conviction: "Escape",
    statute: "18-2505",
  }),
];

const phiEdit = <T,>(value: T) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: new Date("2026-11-18T15:00:00Z"),
});

// The PHI described the robbery, and an offense that has since left Atlas.
const INPUT: DescriptionOfCrimesInput = {
  rows: {
    "1001": {
      source: "ATLAS",
      atlasLabel: ROBBERY_LABEL,
      fields: { description: phiEdit(DESCRIPTION) },
    },
    "0998": {
      source: "ATLAS",
      atlasLabel: BURGLARY_LABEL,
      fields: {
        description: phiEdit("Entered a closed business at night."),
      },
    },
  },
};

function renderSection({
  mode = "EDIT",
  offenses = OFFENSES,
  input,
}: {
  mode?: "EDIT" | "READ";
  offenses?: ParoleOffense[];
  input?: DescriptionOfCrimesInput;
}) {
  const onSave = vi.fn().mockResolvedValue(undefined);
  const onRemove = vi.fn(() => ({
    done: Promise.resolve(),
    undo: () => Promise.resolve(),
  }));
  render(
    <UsIdDescriptionOfCrimesSection
      mode={mode}
      section={resolveDescriptionOfCrimes(offenses, input)}
      onSave={onSave}
      onRemove={onRemove}
    />,
  );
  return { onSave, onRemove };
}

const card = (label: string) => screen.getByRole("group", { name: label });

describe("UsIdDescriptionOfCrimesSection", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("gives each instant offense a card with its charge, statute, and case number", () => {
    renderSection({});

    const robbery = within(card(ROBBERY_LABEL));
    expect(robbery.getByText("Robbery")).toBeInTheDocument();
    expect(robbery.getByText("§18-6501")).toBeInTheDocument();
    expect(robbery.getByText("Case # CR25-08-1142")).toBeInTheDocument();
    expect(card(ESCAPE_LABEL)).toBeInTheDocument();
  });

  it("gives each card a Description and a Resident's Comments box, with their limits and placeholders", () => {
    renderSection({});

    const boxes = within(card(ROBBERY_LABEL)).getAllByRole("textbox");
    expect(boxes.map((box) => box.getAttribute("aria-label"))).toEqual([
      "Description",
      "Resident's Comments",
    ]);
    expect(boxes.map((box) => box.getAttribute("maxLength"))).toEqual([
      "1500",
      "1500",
    ]);
    expect(boxes.map((box) => box.getAttribute("placeholder"))).toEqual([
      "Enter description",
      "Enter notes",
    ]);
  });

  it("shows the PHI's saved text in its own offense's box", () => {
    renderSection({ input: INPUT });

    expect(
      within(card(ROBBERY_LABEL)).getByLabelText("Description"),
    ).toHaveValue(DESCRIPTION);
    expect(
      within(card(ESCAPE_LABEL)).getByLabelText("Description"),
    ).toHaveValue("");
  });

  it("saves a box's text to its offense's row after a pause in typing", async () => {
    const { onSave } = renderSection({});

    const box = within(card(ESCAPE_LABEL)).getByLabelText(
      "Resident's Comments",
    );
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: "Says they panicked." } });
    await act(() => vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ id: "1002", label: ESCAPE_LABEL }),
      "residentComments",
      "Says they panicked.",
    );
  });

  it("keeps an offense that left Atlas under its saved label, with its text read-only, and offers to remove it", () => {
    const { onRemove } = renderSection({ input: INPUT });

    const gone = within(card(BURGLARY_LABEL));
    expect(gone.getByText(BURGLARY_LABEL)).toBeInTheDocument();
    expect(
      gone.getByText(/No longer in Atlas\. Your entries are saved\./),
    ).toBeInTheDocument();
    expect(
      gone.getByText("Entered a closed business at night."),
    ).toBeInTheDocument();
    expect(gone.queryByRole("textbox")).not.toBeInTheDocument();

    fireEvent.click(
      gone.getByRole("button", { name: `Remove ${BURGLARY_LABEL}` }),
    );

    expect(onRemove).toHaveBeenCalledWith(
      expect.objectContaining({ id: "0998", status: "NO_LONGER_IN_ATLAS" }),
    );
  });

  it("shows the empty state for a resident with no instant offenses", () => {
    // The placeholder offense has no id, so it gets no card.
    renderSection({ offenses: [makeOffense({ id: undefined })] });

    expect(screen.getByText(NO_INSTANT_OFFENSES_TEXT)).toBeInTheDocument();
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });

  it("shows the text, and the missing-value text for empty boxes, with no actions in read mode", () => {
    renderSection({ mode: "READ", input: INPUT });

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText(/No longer in Atlas/)).not.toBeInTheDocument();
    expect(
      within(card(ROBBERY_LABEL)).getByText(/Took about \$300/),
    ).toBeInTheDocument();
    // The robbery's comments and both of the escape's boxes are empty, and
    // so are the burglary's comments.
    expect(screen.getAllByText(MISSING_VALUE_TEXT)).toHaveLength(4);
  });
});
