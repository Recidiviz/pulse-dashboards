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

import * as Sentry from "@sentry/react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import ReactModal from "react-modal";

import { UsIaEarlyDischargeCharge } from "~datatypes";

import { UsIaEarlyDischargeForm } from "../../../../../WorkflowsStore/Opportunity/Forms/UsIaEarlyDischargeForm";
import { RequestRevisionsModal } from "../RequestRevisionsModal";

vi.mock("@sentry/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@sentry/react")>()),
  captureException: vi.fn(),
}));

function charge(jurisdiction: string, chargeExternalId: string) {
  return { jurisdiction, chargeExternalId } as UsIaEarlyDischargeCharge;
}

const NOTE_ERROR = "Add a note so the officer knows what to change.";

function setup({
  requestRevisions = vi.fn().mockResolvedValue(undefined),
  onSent = vi.fn(),
  officerDetails = { name: "Sam Officer" } as { name?: string },
} = {}) {
  const chargesInReviewByJurisdiction = new Map([
    ["POLK", [charge("POLK", "C1"), charge("POLK", "C2")]],
    ["SCOTT", [charge("SCOTT", "C3")]],
  ]);
  const form = {
    opportunity: { chargesInReviewByJurisdiction, requestRevisions },
    sentSubmission: vi.fn().mockReturnValue({
      date: new Date(2026, 11, 1),
      officerDetails,
    }),
  } as unknown as UsIaEarlyDischargeForm;
  const onClose = vi.fn();

  const props = { onClose, onSent, form };
  const { rerender } = render(<RequestRevisionsModal isOpen {...props} />);
  const setOpen = (isOpen: boolean) =>
    rerender(<RequestRevisionsModal isOpen={isOpen} {...props} />);

  return { form, onClose, onSent, requestRevisions, setOpen };
}

function noteField() {
  return screen.getByLabelText(/Note to the officer/);
}

function typeNote(text: string) {
  fireEvent.change(noteField(), { target: { value: text } });
}

async function pressSend() {
  await act(async () => {
    fireEvent.click(
      screen.getByRole("button", { name: "Send back to officer" }),
    );
  });
}

beforeAll(() => {
  ReactModal.setAppElement(document.createElement("div"));
});

describe("RequestRevisionsModal", () => {
  it("names the officer the report goes back to and lists the jurisdictions in review", () => {
    setup();

    expect(
      screen.getByRole("dialog", { name: "Request revisions" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Sends the report back to", { exact: false }),
    ).toHaveTextContent("Sends the report back to Sam Officer.");
    expect(screen.getByText("POLK — 2 charges")).toBeInTheDocument();
    expect(screen.getByText("SCOTT — 1 charge")).toBeInTheDocument();
  });

  it("says the officer when the officer's name can't be found", () => {
    setup({ officerDetails: {} });

    expect(
      screen.getByText("Sends the report back to", { exact: false }),
    ).toHaveTextContent("Sends the report back to the officer.");
  });

  it.each([
    ["empty", ""],
    ["whitespace only", "   "],
  ])(
    "confirming with an %s note shows the field error, focuses the field, and sends nothing",
    async (_, note) => {
      const { requestRevisions } = setup();
      typeNote(note);

      await pressSend();

      expect(screen.getByText(NOTE_ERROR)).toBeInTheDocument();
      expect(noteField()).toHaveFocus();
      expect(noteField()).toHaveAccessibleDescription(
        expect.stringContaining(NOTE_ERROR),
      );
      expect(requestRevisions).not.toHaveBeenCalled();
    },
  );

  it("typing clears the error", async () => {
    setup();
    await pressSend();

    typeNote("A");

    expect(screen.queryByText(NOTE_ERROR)).toBeNull();
  });

  it("confirming sends the note, then closes and calls onSent", async () => {
    vi.useFakeTimers();
    try {
      const { requestRevisions, onClose, onSent, setOpen } = setup();
      typeNote("Add restitution.");

      await pressSend();

      expect(requestRevisions).toHaveBeenCalledWith("Add restitution.");
      expect(onClose).toHaveBeenCalled();
      expect(onSent).not.toHaveBeenCalled();

      setOpen(false);
      await act(() => vi.runAllTimersAsync());

      expect(onSent).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("a failed write shows the failure message and keeps the modal open", async () => {
    const { onClose } = setup({
      requestRevisions: vi.fn().mockRejectedValue(new Error("offline")),
    });
    typeNote("Add restitution.");

    await pressSend();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "The report wasn't sent back.",
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(Sentry.captureException).toHaveBeenCalled();
  });

  it("starts with an empty note and no field error when reopened", async () => {
    const { setOpen } = setup();
    typeNote("   ");
    await pressSend();
    expect(screen.getByText(NOTE_ERROR)).toBeInTheDocument();

    setOpen(false);
    setOpen(true);

    expect(noteField()).toHaveValue("");
    expect(screen.queryByText(NOTE_ERROR)).toBeNull();
  });

  it("starts without the last write's failure when reopened", async () => {
    const { setOpen } = setup({
      requestRevisions: vi.fn().mockRejectedValue(new Error("offline")),
    });
    typeNote("Add restitution.");
    await pressSend();

    setOpen(false);
    setOpen(true);

    expect(screen.queryByRole("alert")).toBeNull();
  });
});
