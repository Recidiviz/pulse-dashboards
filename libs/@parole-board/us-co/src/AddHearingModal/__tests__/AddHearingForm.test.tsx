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

import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "jest-axe";
import ReactModal from "react-modal";

import type { EntryDto, MonthDetail } from "~@parole-board/common";
import {
  calendarApiError,
  september2026Config,
  september2026MonthDetail,
} from "~@parole-board/common/fixtures";

import { AddHearingForm } from "../AddHearingForm";
import { AddHearingModalForm } from "../AddHearingModal";
import { HEARING_SELECT_CLASS } from "../AddHearingModal.styles";
import { parseChoice } from "../hearingChoices";
import { useAddHearingForm } from "../useAddHearingForm";

function entryIn(choice: string, date: string): EntryDto {
  const parsed = parseChoice(choice);
  const resource = september2026Config.resources.find(
    ({ id }) => parsed?.type === "facility" && id === parsed.resourceId,
  );
  return {
    ...september2026MonthDetail.entries[0],
    id: `entry-${choice}-${date}`,
    date,
    slotKey:
      parsed?.type === "boardSession"
        ? parsed.kindCode
        : `HEARING:${resource?.code}`,
  };
}

function Dialog({
  month,
  initialChoice,
  initialDay,
  send,
  onCancel,
}: {
  month: MonthDetail;
  initialChoice: string | null;
  initialDay: string | null;
  send: () => Promise<void>;
  onCancel: () => void;
}) {
  const form = useAddHearingForm({
    month,
    config: september2026Config,
    defaultValues: { choice: initialChoice, day: initialDay },
    send,
  });
  return (
    <AddHearingModalForm
      form={form}
      isOpen
      month={month}
      config={september2026Config}
      onCancel={onCancel}
    >
      <AddHearingForm
        form={form}
        month={month}
        config={september2026Config}
        entries={month.entries}
      />
    </AddHearingModalForm>
  );
}

async function renderForm({
  initialChoice = null,
  initialDay = "2026-09-16",
  alreadyOnDay = [],
  send = vi.fn(() => Promise.resolve()),
}: {
  initialChoice?: string | null;
  initialDay?: string | null;
  /** Choice values already on initialDay. */
  alreadyOnDay?: string[];
  send?: () => Promise<void>;
} = {}) {
  const month = {
    ...september2026MonthDetail,
    entries: initialDay
      ? alreadyOnDay.map((choice) => entryIn(choice, initialDay))
      : [],
  };
  const onCancel = vi.fn();
  const result = render(
    <Dialog
      month={month}
      initialChoice={initialChoice}
      initialDay={initialDay}
      send={send}
      onCancel={onCancel}
    />,
  );
  await screen.findByRole("heading", { name: "Add a hearing" });
  return { ...result, send, onCancel };
}

const hearingSelect = () => screen.getByRole("combobox", { name: "Hearing" });

/** The chosen option's label as the select shows it, or null. */
const chosen = () =>
  document.querySelector(`.${HEARING_SELECT_CLASS}__single-value`)
    ?.textContent ?? null;

const addButton = () => screen.getByRole("button", { name: /^Add to / });

async function openMenu() {
  await userEvent.click(hearingSelect());
  return screen.getByRole("listbox");
}

/** Chooses the option whose accessible name is name. */
async function choose(name: string) {
  const menu = await openMenu();
  await userEvent.click(within(menu).getByRole("option", { name }));
}

beforeAll(() => {
  ReactModal.setAppElement(document.createElement("div"));
});

describe("AddHearingForm", () => {
  it("shows the design's copy", async () => {
    await renderForm();

    expect(screen.getByText("September 2026")).toBeInTheDocument();
    // The modal's overlay fades in once react-modal marks it open, which can
    // land a moment after the first render.
    await waitFor(() => expect(hearingSelect()).toBeVisible());
    expect(screen.getByText("Select a hearing")).toBeInTheDocument();
    expect(chosen()).toBeNull();
    expect(screen.getByText("Day")).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Day" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(addButton()).toHaveTextContent("Add to September 16");
  });

  it("groups the board sessions and the facilities, each in sort order, and names each option's group", async () => {
    await renderForm();

    const menu = await openMenu();

    expect(within(menu).getByText("Board sessions")).toBeInTheDocument();
    expect(within(menu).getByText("Facilities")).toBeInTheDocument();
    expect(
      within(menu)
        .getAllByRole("option")
        .map((option) => option.getAttribute("aria-label")),
    ).toEqual([
      "Full Board, Board sessions",
      "Business Mtg, Board sessions",
      ...september2026Config.resources.map(({ label, name }) =>
        name === label
          ? `${label}, Facilities`
          : `${label} — ${name}, Facilities`,
      ),
    ]);
  });

  it("starts with nothing chosen and keeps the add button disabled until a choice", async () => {
    const { send } = await renderForm();
    expect(addButton()).toBeDisabled();

    await choose("Business Mtg, Board sessions");
    expect(chosen()).toBe("Business Mtg");
    expect(addButton()).toBeEnabled();

    await userEvent.click(addButton());
    await waitFor(() => expect(send).toHaveBeenCalledOnce());
  });

  it("adds with Enter in a field", async () => {
    const { send } = await renderForm({ initialChoice: "kind:FULL_BOARD" });

    fireEvent.keyDown(
      screen.getByRole("radio", { name: "Wednesday, September 16" }),
      {
        key: "Enter",
      },
    );

    await waitFor(() => expect(send).toHaveBeenCalledOnce());
  });

  it("adds with Enter in the closed select, and chooses with Enter in the open menu", async () => {
    const { send } = await renderForm();

    await userEvent.click(hearingSelect());
    await userEvent.keyboard("{Enter}");
    expect(chosen()).toBe("Full Board");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();

    // react-select blurs its input after a choice on a touch-capable
    // browser, which jsdom claims to be, so the key goes to the input
    // directly.
    fireEvent.keyDown(hearingSelect(), { key: "Enter" });
    await waitFor(() => expect(send).toHaveBeenCalledOnce());
  });

  it("keeps the add button disabled with a choice but no day", async () => {
    await renderForm({ initialChoice: "kind:FULL_BOARD", initialDay: null });

    expect(addButton()).toHaveTextContent("Add to September");
    expect(addButton()).toBeDisabled();
  });

  it("replaces the choice with another option, from either group, without adding", async () => {
    const { send } = await renderForm({ initialChoice: "kind:FULL_BOARD" });
    expect(chosen()).toBe("Full Board");

    await choose("FCF — Fremont Correctional Facility, Facilities");

    expect(chosen()).toBe("FCF — Fremont Correctional Facility");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(addButton()).toBeEnabled();

    await choose("Business Mtg, Board sessions");

    expect(chosen()).toBe("Business Mtg");
    expect(send).not.toHaveBeenCalled();
  });

  it("can't be cleared with Backspace", async () => {
    await renderForm({ initialChoice: "resource:resource-FCF" });

    await userEvent.click(hearingSelect());
    await userEvent.keyboard("{Escape}{Backspace}");

    expect(chosen()).toBe("FCF — Fremont Correctional Facility");
  });

  it("closes only the menu on Escape, then the dialog on a second Escape", async () => {
    const { onCancel } = await renderForm();
    // react-modal 3.14 reads keyCode, which user-event's keyboard doesn't
    // set.
    const pressEscape = () =>
      fireEvent.keyDown(hearingSelect(), { key: "Escape", keyCode: 27 });

    await openMenu();
    pressEscape();

    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onCancel).not.toHaveBeenCalled();

    pressEscape();
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("updates the add button with the chosen day", async () => {
    await renderForm({ initialChoice: "kind:FULL_BOARD" });

    await userEvent.click(
      screen.getByRole("radio", { name: "Friday, September 4" }),
    );

    expect(addButton()).toHaveTextContent("Add to September 4");
  });

  it("disables the days outside the allowed weekdays", async () => {
    await renderForm();

    expect(
      screen.getByRole("radio", { name: "Saturday, September 12" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("radio", { name: "Sunday, September 13" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("radio", { name: "Monday, September 14" }),
    ).toBeEnabled();
  });

  it("disables the options already on the chosen day, says why and doesn't choose them", async () => {
    await renderForm({
      initialDay: "2026-09-18",
      alreadyOnDay: ["kind:FULL_BOARD", "resource:resource-FCF"],
    });

    const menu = await openMenu();
    const option = (name: string) => within(menu).getByRole("option", { name });

    expect(
      option("Full Board, Board sessions (already on September 18)"),
    ).toHaveAttribute("aria-disabled", "true");
    expect(option("Business Mtg, Board sessions")).toHaveAttribute(
      "aria-disabled",
      "false",
    );
    expect(
      option(
        "FCF — Fremont Correctional Facility, Facilities (already on September 18)",
      ),
    ).toHaveAttribute("aria-disabled", "true");
    expect(
      option("CSP — Colorado State Penitentiary, Facilities"),
    ).toHaveAttribute("aria-disabled", "false");

    await userEvent.click(
      option("Full Board, Board sessions (already on September 18)"),
    );
    expect(chosen()).toBeNull();
  });

  it("keeps a choice that is already on the day selected but blocks adding it", async () => {
    await renderForm({
      initialChoice: "resource:resource-FCF",
      alreadyOnDay: ["resource:resource-FCF"],
    });

    expect(chosen()).toBe("FCF — Fremont Correctional Facility");
    expect(addButton()).toBeDisabled();

    await choose("Business Mtg, Board sessions");
    expect(addButton()).toBeEnabled();
  });

  it("marks the chosen option in the open menu", async () => {
    await renderForm({ initialChoice: "resource:resource-CSP" });

    const menu = await openMenu();

    expect(
      within(menu).getByRole("option", { selected: true }),
    ).toHaveAccessibleName("CSP — Colorado State Penitentiary, Facilities");
  });

  it("waits and disables every field and Cancel while adding", async () => {
    await renderForm({
      initialChoice: "resource:resource-FCF",
      send: () => new Promise(() => undefined),
    });

    await userEvent.click(addButton());

    await waitFor(() =>
      expect(addButton()).toHaveAttribute("aria-busy", "true"),
    );
    expect(addButton()).toBeDisabled();
    // react-select hides a disabled select's input, which leaves it no
    // accessible name to find it by.
    expect(screen.getByRole("combobox", { hidden: true })).toBeDisabled();
    expect(
      screen.getByRole("radio", { name: "Wednesday, September 16" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  });

  it("shows a refused add as an alert above the buttons", async () => {
    await renderForm({
      initialChoice: "resource:resource-FCF",
      initialDay: "2026-09-14",
      send: () =>
        Promise.reject(
          calendarApiError("CONFLICT", "FCF is already on September 14."),
        ),
    });

    await userEvent.click(addButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "FCF is already on September 14.",
    );
  });

  it("calls onCancel from Cancel", async () => {
    const { onCancel } = await renderForm();

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("has no axe violations with a choice, disabled options and an error", async () => {
    await renderForm({
      initialChoice: "resource:resource-FCF",
      initialDay: "2026-09-18",
      alreadyOnDay: ["kind:FULL_BOARD", "resource:resource-CSP"],
      send: () =>
        Promise.reject(
          calendarApiError("CONFLICT", "FCF is already on September 18."),
        ),
    });
    await userEvent.click(addButton());
    await screen.findByRole("alert");

    expect(await axe(document.body)).toHaveNoViolations();
  });

  it("has no axe violations with the menu open", async () => {
    await renderForm({
      initialDay: "2026-09-18",
      alreadyOnDay: ["kind:FULL_BOARD"],
    });
    await openMenu();

    expect(await axe(document.body)).toHaveNoViolations();
  });
});
