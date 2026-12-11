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

import { act, fireEvent, render, screen } from "@testing-library/react";
import { ReactNode } from "react";

import { AUTOSAVE_FAILED_MESSAGE, MISSING_VALUE_TEXT } from "../constants";
import { ReportRadioGroup } from "../ReportRadioGroup";

const OPTIONS = [
  { value: "NOT_CONTACTED", label: "Not contacted" },
  { value: "CONTACTED_WITH_COMMENT", label: "Contacted, and they commented" },
  { value: "CONTACTED_NO_RESPONSE", label: "Contacted, with no response" },
] as const;

type Contact = (typeof OPTIONS)[number]["value"];

// A comment box that shows below the second option while it's picked.
const COMMENT_DETAILS = {
  CONTACTED_WITH_COMMENT: <textarea aria-label="Comment" />,
};

function renderGroup({
  mode = "EDIT",
  value = null,
  onSave = vi.fn().mockResolvedValue(undefined),
  details,
}: {
  mode?: "EDIT" | "READ";
  value?: Contact | null;
  onSave?: (value: Contact) => Promise<void>;
  details?: Partial<Record<Contact, ReactNode>>;
}) {
  render(
    <ReportRadioGroup
      mode={mode}
      label="Prosecutor's Comments"
      options={OPTIONS}
      value={value}
      onSave={onSave}
      details={details}
    />,
  );
  return onSave;
}

const follows = (earlier: Element, later: Element) =>
  !!(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);

describe("ReportRadioGroup", () => {
  it("shows every option under the field's label, with none picked before the PHI picks one", () => {
    renderGroup({});

    const group = screen.getByRole("radiogroup", {
      name: "Prosecutor's Comments",
    });
    expect(group).toBeInTheDocument();
    expect(
      screen.getAllByRole("radio").map((radio) => radio.getAttribute("value")),
    ).toEqual(OPTIONS.map((option) => option.value));
    expect(screen.queryByRole("radio", { checked: true })).toBeNull();
  });

  it("checks the saved option", () => {
    renderGroup({ value: "CONTACTED_NO_RESPONSE" });

    expect(
      screen.getByRole("radio", { name: "Contacted, with no response" }),
    ).toBeChecked();
  });

  it("saves the option the PHI picks, and shows it checked while the save is in flight", async () => {
    let finishSave: () => void = () => undefined;
    const onSave = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finishSave = resolve;
        }),
    );
    renderGroup({ onSave });

    fireEvent.click(
      screen.getByRole("radio", { name: "Contacted, and they commented" }),
    );

    expect(onSave).toHaveBeenCalledWith("CONTACTED_WITH_COMMENT");
    expect(
      screen.getByRole("radio", { name: "Contacted, and they commented" }),
    ).toBeChecked();
    await act(async () => finishSave());
  });

  // jsdom does no layout, so this checks the rule that stretches each label
  // over its card rather than clicking the card's padding.
  it("lets a click anywhere on an option's card pick it", () => {
    renderGroup({});

    const group = screen.getByRole("radiogroup");
    expect(group).toHaveStyleRule("position", "relative", {
      modifier: ".ds-radio",
    });
    expect(group).toHaveStyleRule("position", "absolute", {
      modifier: ".ds-radio__label::after",
    });
    expect(group).toHaveStyleRule("inset", "0", {
      modifier: ".ds-radio__label::after",
    });
  });

  it("shows an error, and goes back to the saved option, when the save fails", async () => {
    renderGroup({
      value: "NOT_CONTACTED",
      onSave: vi.fn().mockRejectedValue(new Error("offline")),
    });

    fireEvent.click(
      screen.getByRole("radio", { name: "Contacted, with no response" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      AUTOSAVE_FAILED_MESSAGE,
    );
    expect(screen.getByRole("radio", { name: "Not contacted" })).toBeChecked();
  });

  describe("with a detail on an option", () => {
    it("shows the detail directly below its option while that option is picked", () => {
      renderGroup({
        value: "CONTACTED_WITH_COMMENT",
        details: COMMENT_DETAILS,
      });

      const comment = screen.getByRole("textbox", { name: "Comment" });
      const [, withComment, noResponse] = screen.getAllByRole("radio");
      expect(follows(withComment, comment)).toBe(true);
      expect(follows(comment, noResponse)).toBe(true);
    });

    it("shows no detail while another option is picked", () => {
      renderGroup({ value: "NOT_CONTACTED", details: COMMENT_DETAILS });

      expect(
        screen.queryByRole("textbox", { name: "Comment" }),
      ).not.toBeInTheDocument();
    });

    it("shows the detail as soon as the PHI picks its option, before the save finishes", () => {
      renderGroup({
        details: COMMENT_DETAILS,
        onSave: vi.fn(() => new Promise<void>(() => undefined)),
      });

      fireEvent.click(
        screen.getByRole("radio", { name: "Contacted, and they commented" }),
      );

      expect(
        screen.getByRole("textbox", { name: "Comment" }),
      ).toBeInTheDocument();
    });

    it.each(["ArrowDown", "ArrowUp", "Home", "End"])(
      "leaves %s in the detail to the detail rather than picking another option",
      (key) => {
        const onSave = renderGroup({
          value: "CONTACTED_WITH_COMMENT",
          details: COMMENT_DETAILS,
        });

        fireEvent.keyDown(screen.getByRole("textbox", { name: "Comment" }), {
          key,
        });

        expect(onSave).not.toHaveBeenCalled();
        expect(
          screen.getByRole("radio", { name: "Contacted, and they commented" }),
        ).toBeChecked();
      },
    );

    it("shows the picked option's detail below its label in read mode", () => {
      renderGroup({
        mode: "READ",
        value: "CONTACTED_WITH_COMMENT",
        details: {
          CONTACTED_WITH_COMMENT: <p>The office opposes parole.</p>,
        },
      });

      expect(
        follows(
          screen.getByText("Contacted, and they commented"),
          screen.getByText("The office opposes parole."),
        ),
      ).toBe(true);
    });
  });

  it("shows the picked option as text, with no radio buttons, in read mode", () => {
    renderGroup({ mode: "READ", value: "CONTACTED_WITH_COMMENT" });

    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(screen.getByText("Prosecutor's Comments")).toBeInTheDocument();
    expect(
      screen.getByText("Contacted, and they commented"),
    ).toBeInTheDocument();
  });

  it("shows the missing-value text in read mode when the PHI picked nothing", () => {
    renderGroup({ mode: "READ" });

    expect(screen.getByText(MISSING_VALUE_TEXT)).toBeInTheDocument();
  });
});
