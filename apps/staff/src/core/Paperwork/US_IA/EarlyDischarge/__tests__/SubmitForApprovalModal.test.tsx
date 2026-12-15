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
import { UsIaEarlyDischargeOpportunity } from "../../../../../WorkflowsStore/Opportunity/UsIa/UsIaEarlyDischargeOpportunity";
import { UsIaEarlyDischargeOpportunityUpdate } from "../../../../../WorkflowsStore/Opportunity/UsIa/UsIaEarlyDischargeOpportunity/types";
import { SubmitForApprovalModal } from "../SubmitForApprovalModal";

vi.mock("@sentry/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@sentry/react")>()),
  captureException: vi.fn(),
}));

function charge(jurisdiction: string, chargeExternalId: string) {
  return { jurisdiction, chargeExternalId } as UsIaEarlyDischargeCharge;
}

const OFFICER = {
  externalId: "OFFICER-001",
  name: "Jane Doe",
  title: "Probation Officer",
};

function setup(
  submitForSupervisorReview: () => Promise<void> = vi
    .fn()
    .mockResolvedValue(undefined),
  onSubmitted: () => void = vi.fn(),
  supervisorName: string | undefined = undefined,
) {
  const selectedChargesByJurisdiction = new Map([
    ["POLK", [charge("POLK", "C1"), charge("POLK", "C2")]],
    ["SCOTT", [charge("SCOTT", "C3")]],
  ]);
  const form = {
    opportunity: {
      person: {
        displayId: "DOC-001",
        fullName: { givenNames: "Jordan", surname: "Example" },
      },
      submitForSupervisorReview,
    },
    selectedChargesByJurisdiction,
    selectedChargeCount: 3,
    currentOfficerDetails: OFFICER,
    supervisorName: vi.fn((officerExternalId?: string) =>
      officerExternalId === OFFICER.externalId ? supervisorName : undefined,
    ),
  } as unknown as UsIaEarlyDischargeForm;
  const onClose = vi.fn();

  const { rerender } = render(
    <SubmitForApprovalModal
      isOpen
      onClose={onClose}
      onSubmitted={onSubmitted}
      form={form}
    />,
  );
  const setOpen = (isOpen: boolean) =>
    rerender(
      <SubmitForApprovalModal
        isOpen={isOpen}
        onClose={onClose}
        onSubmitted={onSubmitted}
        form={form}
      />,
    );

  return { form, onClose, submitForSupervisorReview, setOpen };
}

async function pressSubmit() {
  await act(async () => {
    fireEvent.click(
      screen.getByRole("button", { name: "Submit for approval" }),
    );
  });
}

beforeAll(() => {
  ReactModal.setAppElement(document.createElement("div"));
});

// Builds a real form and opportunity over the given charges and statuses, so
// the counts come from the selection logic rather than a stub.
function setupWithStatuses(
  charges: UsIaEarlyDischargeCharge[],
  statuses: UsIaEarlyDischargeOpportunityUpdate["charges"],
) {
  const opportunity = Object.create(UsIaEarlyDischargeOpportunity.prototype);
  Object.assign(opportunity, {
    person: {
      displayId: "DOC-001",
      fullName: { givenNames: "Jordan", surname: "Example" },
    },
    record: { formInformation: { charges } },
    updatesSubscription: { data: { charges: statuses } },
    submitForSupervisorReview: vi.fn().mockResolvedValue(undefined),
  });
  const form = Object.create(UsIaEarlyDischargeForm.prototype);
  Object.assign(form, {
    opportunity,
    updatesSubscription: { data: {} },
  });
  Object.defineProperty(form, "currentOfficerDetails", { value: {} });

  render(
    <SubmitForApprovalModal
      isOpen
      onClose={vi.fn()}
      onSubmitted={vi.fn()}
      form={form}
    />,
  );
  return { submitForSupervisorReview: opportunity.submitForSupervisorReview };
}

describe("SubmitForApprovalModal", () => {
  it("counts only charges Submit sends", async () => {
    const { submitForSupervisorReview } = setupWithStatuses(
      [
        charge("POLK", "C1"),
        charge("POLK", "C2"),
        charge("SCOTT", "C3"),
        charge("LINN", "C4"),
      ],
      {
        C1: { iconSubmissionStatus: "SUCCESS" },
        C3: { iconSubmissionStatus: "REVISIONS_REQUESTED" },
        C4: { iconSubmissionStatus: "FAILURE" },
      },
    );

    expect(
      screen.getByText(
        "2 charges across 2 jurisdictions. This goes to your supervisor for review.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("POLK — 1 charge")).toBeInTheDocument();
    expect(screen.getByText("SCOTT — 1 charge")).toBeInTheDocument();
    expect(screen.queryByText(/LINN/)).toBeNull();

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Submit for approval" }),
      );
    });
    expect(submitForSupervisorReview).toHaveBeenCalledWith(["C2", "C3"], {});
  });

  it("submits with the current officer's details", async () => {
    const { submitForSupervisorReview } = setup();

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Submit for approval" }),
      );
    });

    expect(submitForSupervisorReview).toHaveBeenCalledWith(
      expect.any(Array),
      OFFICER,
    );
  });

  it("names the dialog after its title", () => {
    setup();

    expect(
      screen.getByRole("dialog", { name: "Submit for supervisor approval" }),
    ).toBeInTheDocument();
  });

  it("names the client and lists each jurisdiction's charge count", () => {
    setup();

    expect(
      screen.getByText("Jordan Example · DOC ID DOC-001"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "3 charges across 2 jurisdictions. This goes to your supervisor for review.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("POLK — 2 charges")).toBeInTheDocument();
    expect(screen.getByText("SCOTT — 1 charge")).toBeInTheDocument();
  });

  it("names the officer's supervisor", () => {
    setup(undefined, undefined, "Pat Reviewer");

    expect(screen.getByText(/This goes to/)).toHaveTextContent(
      "This goes to Pat Reviewer for review.",
    );
    expect(screen.getByText("Pat Reviewer")).toHaveClass("fs-exclude");
    expect(
      screen.getByText(/They will submit them to ICON once approved/),
    ).toBeInTheDocument();
  });

  it("says your supervisor when the supervisor can't be found", () => {
    setup();

    expect(screen.getByText(/This goes to/)).toHaveTextContent(
      "This goes to your supervisor for review.",
    );
  });

  it("sends every selected charge to the supervisor, then closes", async () => {
    const { onClose, submitForSupervisorReview } = setup();

    await pressSubmit();

    expect(submitForSupervisorReview).toHaveBeenCalledWith(
      ["C1", "C2", "C3"],
      OFFICER,
    );
    expect(onClose).toHaveBeenCalled();
  });

  it("disables Submit while the write is in flight", async () => {
    let finishWrite = () => undefined as void;
    const submitForSupervisorReview = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finishWrite = resolve;
        }),
    );
    setup(submitForSupervisorReview);
    const submit = screen.getByRole("button", { name: "Submit for approval" });

    await act(async () => {
      fireEvent.click(submit);
    });
    fireEvent.click(submit);

    expect(submit).toBeDisabled();
    expect(submitForSupervisorReview).toHaveBeenCalledOnce();
    await act(async () => finishWrite());
  });

  it("stays open and shows an error when the write fails", async () => {
    const { onClose } = setup(vi.fn().mockRejectedValue(new Error("offline")));

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Submit for approval" }),
      );
    });

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Submit for approval" }),
    ).toBeEnabled();
  });

  it("reports a failed write to Sentry", async () => {
    const error = new Error("offline");
    setup(vi.fn().mockRejectedValue(error));

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "Submit for approval" }),
      );
    });

    expect(Sentry.captureException).toHaveBeenCalledWith(error);
  });

  it("starts without the last write's error when reopened", async () => {
    const { setOpen } = setup(vi.fn().mockRejectedValue(new Error("offline")));
    await pressSubmit();

    setOpen(false);
    setOpen(true);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("starts without the error of a write that failed after it closed", async () => {
    let failWrite = () => undefined as void;
    const { setOpen } = setup(
      vi.fn(
        () =>
          new Promise<void>((_, reject) => {
            failWrite = () => reject(new Error("offline"));
          }),
      ),
    );
    await pressSubmit();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    setOpen(false);
    await act(async () => failWrite());
    setOpen(true);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("closes without writing on Cancel", () => {
    const { onClose, submitForSupervisorReview } = setup();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onClose).toHaveBeenCalled();
    expect(submitForSupervisorReview).not.toHaveBeenCalled();
  });
});

describe("SubmitForApprovalModal focus after closing", () => {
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

  it("runs onSubmitted after it has closed from a successful submit, so focus stays where onSubmitted puts it", async () => {
    const { setOpen } = setup(undefined, () => heading.focus());
    await pressSubmit();

    await closeAndSettle(setOpen);

    expect(heading).toHaveFocus();
  });

  it("doesn't call onSubmitted when it closes after a failed submit", async () => {
    const onSubmitted = vi.fn();
    const { setOpen } = setup(
      vi.fn().mockRejectedValue(new Error("offline")),
      onSubmitted,
    );
    await pressSubmit();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await closeAndSettle(setOpen);

    expect(onSubmitted).not.toHaveBeenCalled();
  });
});
