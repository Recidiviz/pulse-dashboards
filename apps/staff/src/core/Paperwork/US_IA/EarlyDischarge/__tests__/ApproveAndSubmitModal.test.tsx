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
import { observable, runInAction } from "mobx";
import ReactModal from "react-modal";

import { UsIaEarlyDischargeCharge } from "~datatypes";

import { UsIaEarlyDischargeForm } from "../../../../../WorkflowsStore/Opportunity/Forms/UsIaEarlyDischargeForm";
import { ApproveAndSubmitModal } from "../ApproveAndSubmitModal";

const CONFIRM = "Approve and submit";

function charge(jurisdiction: string, chargeExternalId: string) {
  return { jurisdiction, chargeExternalId } as UsIaEarlyDischargeCharge;
}

function setup(
  approveAndSubmitToIcon: () => Promise<string[]> = vi
    .fn()
    .mockResolvedValue([]),
  onSendFinished: () => void = vi.fn(),
) {
  // Observable, so a test can change what's in review mid-request the way a
  // Firestore update would.
  const inReview = observable.map<string, UsIaEarlyDischargeCharge[]>([
    ["POLK", [charge("POLK", "C1"), charge("POLK", "C2")]],
    ["SCOTT", [charge("SCOTT", "C3")]],
  ]);
  const opportunity = {
    person: {
      displayId: "DOC-001",
      fullName: { givenNames: "Jordan", surname: "Example" },
    },
    get chargesInReviewByJurisdiction() {
      return new Map(inReview);
    },
    approveAndSubmitToIcon,
  };
  const form = { opportunity } as unknown as UsIaEarlyDischargeForm;
  const onClose = vi.fn();

  const { rerender } = render(
    <ApproveAndSubmitModal
      isOpen
      onClose={onClose}
      onSendFinished={onSendFinished}
      form={form}
    />,
  );
  const setOpen = (isOpen: boolean) =>
    rerender(
      <ApproveAndSubmitModal
        isOpen={isOpen}
        onClose={onClose}
        onSendFinished={onSendFinished}
        form={form}
      />,
    );

  return { form, onClose, approveAndSubmitToIcon, inReview, setOpen };
}

async function pressConfirm() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: CONFIRM }));
  });
}

beforeAll(() => {
  ReactModal.setAppElement(document.createElement("div"));
});

describe("ApproveAndSubmitModal", () => {
  it("names the dialog after its title", () => {
    setup();

    expect(
      screen.getByRole("dialog", { name: "Approve and submit to ICON" }),
    ).toBeInTheDocument();
  });

  it("lists each jurisdiction in review with its charge count and says how many reports go to ICON", () => {
    setup();

    const intro = screen.getByText(/^This will submit/);
    expect(intro).toHaveTextContent("2 discharge orders");
    expect(intro).toHaveTextContent("Jordan Example (DOC ID DOC-001)");
    expect(screen.getByText("POLK — 2 charges")).toBeInTheDocument();
    expect(screen.getByText("SCOTT — 1 charge")).toBeInTheDocument();
  });

  it("warns that this can't be undone", () => {
    setup();

    expect(screen.getByText("This can't be undone.")).toBeInTheDocument();
  });

  it("closes when every jurisdiction sends", async () => {
    const { onClose } = setup();

    await pressConfirm();

    expect(onClose).toHaveBeenCalled();
  });

  it("names the jurisdictions that didn't send in the plural and stays open", async () => {
    const { onClose } = setup(vi.fn().mockResolvedValue(["POLK", "SCOTT"]));

    await pressConfirm();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "The discharge orders for POLK and SCOTT weren't sent. Try again, or contact feedback@recidiviz.org if this keeps happening.",
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it("names a single jurisdiction that didn't send in the singular", async () => {
    setup(vi.fn().mockResolvedValue(["POLK"]));

    await pressConfirm();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "The discharge order for POLK wasn't sent. Try again, or contact feedback@recidiviz.org if this keeps happening.",
    );
  });

  it("starts without the last send's failures when reopened", async () => {
    const { setOpen } = setup(vi.fn().mockResolvedValue(["POLK"]));
    await pressConfirm();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    setOpen(false);
    setOpen(true);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows that it's submitting, instead of the list, and stays open while statuses change mid-request", async () => {
    let finishSend = () => undefined as void;
    const approveAndSubmitToIcon = vi.fn(
      () =>
        new Promise<string[]>((resolve) => {
          finishSend = () => resolve([]);
        }),
    );
    const { inReview, onClose } = setup(approveAndSubmitToIcon);

    await pressConfirm();
    act(() => runInAction(() => inReview.clear()));

    expect(screen.getByText("Submitting to ICON...")).toBeInTheDocument();
    expect(screen.getByText("Do not refresh the page.")).toBeInTheDocument();
    expect(screen.queryByText("POLK — 2 charges")).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => finishSend());
  });

  it("stays open on Escape while sending", async () => {
    let finishSend = () => undefined as void;
    const { onClose } = setup(
      vi.fn(
        () =>
          new Promise<string[]>((resolve) => {
            finishSend = () => resolve([]);
          }),
      ),
    );
    await pressConfirm();

    fireEvent.keyDown(screen.getByRole("dialog"), {
      key: "Escape",
      keyCode: 27,
    });

    expect(onClose).not.toHaveBeenCalled();
    await act(async () => finishSend());
  });

  it("stays open on an overlay click while sending", async () => {
    let finishSend = () => undefined as void;
    const { onClose } = setup(
      vi.fn(
        () =>
          new Promise<string[]>((resolve) => {
            finishSend = () => resolve([]);
          }),
      ),
    );
    await pressConfirm();

    const overlay = document.querySelector(".ReactModal__Overlay");
    if (!overlay) throw new Error("No modal overlay");
    fireEvent.click(overlay);

    expect(onClose).not.toHaveBeenCalled();
    await act(async () => finishSend());
  });

  it("announces to screen readers that it's submitting", async () => {
    let finishSend = () => undefined as void;
    const approveAndSubmitToIcon = vi.fn(
      () =>
        new Promise<string[]>((resolve) => {
          finishSend = () => resolve([]);
        }),
    );
    setup(approveAndSubmitToIcon);

    await pressConfirm();

    expect(screen.getByRole("status")).toHaveTextContent("Submitting to ICON");
    await act(async () => finishSend());
  });

  it("names only the jurisdictions that didn't send and are still in review", async () => {
    const approveAndSubmitToIcon = vi.fn(async () => {
      // The backend marks a jurisdiction FAILURE when it can't queue it.
      runInAction(() => inReview.delete("SCOTT"));
      return ["POLK", "SCOTT"];
    });
    const { inReview } = setup(approveAndSubmitToIcon);

    await pressConfirm();

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("POLK");
    expect(alert).not.toHaveTextContent("SCOTT");
    expect(screen.queryByText("SCOTT — 1 charge")).not.toBeInTheDocument();
  });

  it("closes when none of the jurisdictions that didn't send are still in review", async () => {
    const approveAndSubmitToIcon = vi.fn(async () => {
      runInAction(() => inReview.clear());
      return ["POLK", "SCOTT"];
    });
    const { inReview, onClose } = setup(approveAndSubmitToIcon);

    await pressConfirm();

    expect(onClose).toHaveBeenCalled();
  });

  it("closes when the last jurisdiction that didn't send leaves review after the request", async () => {
    const { inReview, onClose } = setup(vi.fn().mockResolvedValue(["POLK"]));
    act(() => runInAction(() => inReview.delete("SCOTT")));
    await pressConfirm();
    expect(onClose).not.toHaveBeenCalled();

    act(() => runInAction(() => inReview.delete("POLK")));

    expect(onClose).toHaveBeenCalled();
  });
});

describe("ApproveAndSubmitModal focus after closing", () => {
  let opener: HTMLButtonElement;
  let heading: HTMLHeadingElement;

  beforeEach(() => {
    vi.useFakeTimers();
    // The modal hands focus back to whatever had it when it opened.
    opener = document.body.appendChild(document.createElement("button"));
    opener.focus();
    heading = document.body.appendChild(document.createElement("h1"));
    heading.tabIndex = -1;
  });

  afterEach(() => {
    opener.remove();
    heading.remove();
    vi.useRealTimers();
  });

  async function closeAndSettle(setOpen: (isOpen: boolean) => void) {
    setOpen(false);
    await act(() => vi.runAllTimersAsync());
  }

  it("runs onSendFinished after it has closed from a send where every jurisdiction went through, so focus stays where onSendFinished puts it", async () => {
    const { setOpen } = setup(undefined, () => heading.focus());
    await pressConfirm();

    await closeAndSettle(setOpen);

    expect(heading).toHaveFocus();
  });

  it("runs onSendFinished after it closes itself because no jurisdiction that didn't send is still in review", async () => {
    const approveAndSubmitToIcon = vi.fn(async () => {
      runInAction(() => inReview.clear());
      return ["POLK", "SCOTT"];
    });
    const { inReview, onClose, setOpen } = setup(approveAndSubmitToIcon, () =>
      heading.focus(),
    );
    await pressConfirm();
    expect(onClose).toHaveBeenCalled();

    await closeAndSettle(setOpen);

    expect(heading).toHaveFocus();
  });

  it("doesn't call onSendFinished when it's canceled with a jurisdiction left to retry", async () => {
    const onSendFinished = vi.fn();
    const { setOpen } = setup(
      vi.fn().mockResolvedValue(["POLK"]),
      onSendFinished,
    );
    await pressConfirm();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await closeAndSettle(setOpen);

    expect(onSendFinished).not.toHaveBeenCalled();
  });
});
