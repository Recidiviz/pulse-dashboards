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

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import toast from "react-hot-toast";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { APPLICATION_STAGE } from "~@idaho-th/shared";

import {
  buildIdahoTHStore,
  renderWithStore,
} from "../../../../../test/renderWithStore";
import { TAB_IDS } from "../../../constants";
import { StaffApprovalsView } from "../StaffApprovalsView";
import {
  DECISION_COPY,
  HOME_PLAN_INVESTIGATION_HINT,
  PROVIDERS_TAB_LINK_LABEL,
  RELEASE_DECISION_SAVED_MODAL,
  RIDER_APPROVALS_HINT,
} from "../StaffApprovalsView.constants";

const mocks = vi.hoisted(() => ({
  setDecision: vi.fn(),
  staffApplicationById: vi.fn(),
}));

vi.mock("react-hot-toast", () => ({
  default: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

vi.mock("~@idaho-th/client/hooks/housingApplication", () => ({
  useSetApprovalDecision: () => ({
    mutate: mocks.setDecision,
    isPending: false,
  }),
}));

vi.mock("~@idaho-th/client/hooks/useApplicationDetail", () => ({
  useStaffApplicationById: () => mocks.staffApplicationById(),
}));

vi.mock("../../../../Modal/Modal", () => ({
  Modal: ({ children, isOpen }: { children: ReactNode; isOpen: boolean }) =>
    isOpen ? <div>{children}</div> : null,
}));

const APPLICATION_ID = "app-1";
const RELEASE_TITLE = "Release Decision";
const INVESTIGATION_TITLE = "Home Plan Investigation";

function givenCase({
  stage = APPLICATION_STAGE.APPLICATION,
  legalCurrentStatus = "Termer",
  releaseDecision = null,
  homePlanInvestigation = null,
  hasHomePlan = false,
}: {
  stage?: string;
  legalCurrentStatus?: string;
  releaseDecision?: string | null;
  homePlanInvestigation?: string | null;
  hasHomePlan?: boolean;
} = {}) {
  mocks.staffApplicationById.mockReturnValue({
    data: {
      id: APPLICATION_ID,
      stage,
      formData: { legalCurrentStatus },
      releaseDecision,
      homePlanInvestigation,
      homePlan: hasHomePlan ? { type: "PROVIDER" } : null,
    },
  });
}

/** A case waiting in Approvals on a selected home plan. */
function givenApprovalsCase(
  decisions: { releaseDecision?: string; homePlanInvestigation?: string } = {},
) {
  givenCase({
    stage: APPLICATION_STAGE.APPROVALS,
    hasHomePlan: true,
    ...decisions,
  });
}

function renderView() {
  const store = buildIdahoTHStore({ currentApplicationId: APPLICATION_ID });
  renderWithStore(<StaffApprovalsView />, { store });
  return store;
}

// Only the group whose selection changed has an enabled Save.
async function chooseAndSave(label: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole("radio", { name: label }));
  const save = screen
    .getAllByRole("button", { name: "Save" })
    .find((button) => !button.hasAttribute("disabled"));
  if (save == null) throw new Error("No enabled Save button");
  await user.click(save);
  return user;
}

function sectionTitles() {
  return screen
    .getAllByText(new RegExp(`^(${RELEASE_TITLE}|${INVESTIGATION_TITLE})$`))
    .map((element) => element.textContent);
}

beforeEach(() => {
  vi.clearAllMocks();
  givenCase();
});

describe("StaffApprovalsView", () => {
  it("offers the same release and investigation options for every cohort", () => {
    givenApprovalsCase();
    renderView();

    expect(
      screen.getAllByRole("radio").map((radio) => radio.getAttribute("value")),
    ).toEqual([
      "GRANTED",
      "DENIED",
      "NOT_APPLICABLE",
      "APPROVED",
      "REJECTED",
      "NOT_APPLICABLE",
    ]);
  });

  it.each([
    ["Rider", [INVESTIGATION_TITLE, RELEASE_TITLE]],
    ["Termer", [RELEASE_TITLE, INVESTIGATION_TITLE]],
    ["Parole Violator", [RELEASE_TITLE, INVESTIGATION_TITLE]],
  ])("orders the decisions for a %s case", (legalCurrentStatus, expected) => {
    givenCase({ stage: APPLICATION_STAGE.APPROVALS, legalCurrentStatus });
    renderView();

    expect(sectionTitles()).toEqual(expected);
  });

  it("saves a release decision before any home plan exists, with no confirmation", async () => {
    renderView();

    await chooseAndSave("Probation/parole granted");

    expect(mocks.setDecision).toHaveBeenCalledWith(
      {
        type: "RELEASE_DECISION",
        applicationId: APPLICATION_ID,
        value: "GRANTED",
      },
      expect.any(Object),
    );
  });

  it("disables the investigation with a hint until the case is in Approvals with a home plan", () => {
    renderView();

    expect(
      screen.getByRole("radio", { name: "Home plan approved" }),
    ).toBeDisabled();
    expect(
      screen.getByText(new RegExp(HOME_PLAN_INVESTIGATION_HINT)),
    ).toBeInTheDocument();
  });

  it("links the hint to the Providers tab", async () => {
    const store = renderView();

    await userEvent.click(
      screen.getByRole("button", { name: PROVIDERS_TAB_LINK_LABEL }),
    );

    expect(store.previewModalStore.activeTab).toBe(TAB_IDS.PROVIDERS);
  });

  it("disables both decisions for a Rider with no home plan and hints once", () => {
    givenCase({ legalCurrentStatus: "Rider" });
    renderView();

    screen
      .getAllByRole("radio")
      .forEach((radio) => expect(radio).toBeDisabled());
    expect(screen.getAllByText(new RegExp(RIDER_APPROVALS_HINT))).toHaveLength(
      1,
    );
    expect(
      screen.queryByText(new RegExp(HOME_PLAN_INVESTIGATION_HINT)),
    ).not.toBeInTheDocument();
  });

  it("keeps a Rider's release decision closed outside Approvals, even with a home plan", () => {
    givenCase({ legalCurrentStatus: "Rider", hasHomePlan: true });
    renderView();

    screen
      .getAllByRole("radio")
      .forEach((radio) => expect(radio).toBeDisabled());
  });

  it("enables both decisions for a Rider once a home plan is selected", () => {
    givenCase({
      stage: APPLICATION_STAGE.APPROVALS,
      legalCurrentStatus: "Rider",
      hasHomePlan: true,
    });
    renderView();

    screen
      .getAllByRole("radio")
      .forEach((radio) => expect(radio).toBeEnabled());
    expect(
      screen.queryByText(new RegExp(RIDER_APPROVALS_HINT)),
    ).not.toBeInTheDocument();
  });

  describe("release decision saved without a home plan", () => {
    beforeEach(() => {
      mocks.setDecision.mockImplementation((_input, { onSuccess }) =>
        onSuccess({
          applicationId: APPLICATION_ID,
          stage: APPLICATION_STAGE.APPLICATION,
        }),
      );
    });

    it.each([
      "Probation/parole granted",
      "Not applicable (sentence fully served)",
    ])("prompts a termer to select a home plan after %s", async (option) => {
      renderView();

      await chooseAndSave(option);

      expect(
        screen.getByText(RELEASE_DECISION_SAVED_MODAL.heading),
      ).toBeInTheDocument();
      expect(toast).not.toHaveBeenCalled();
    });

    it("sends the termer to the Home Plan tab from the modal", async () => {
      const store = renderView();

      const user = await chooseAndSave("Probation/parole granted");
      await user.click(
        screen.getByRole("button", {
          name: RELEASE_DECISION_SAVED_MODAL.action,
        }),
      );

      expect(store.previewModalStore.activeTab).toBe(TAB_IDS.PROVIDERS);
      expect(
        screen.queryByText(RELEASE_DECISION_SAVED_MODAL.heading),
      ).not.toBeInTheDocument();
    });

    it("keeps the toast once a home plan exists", async () => {
      givenApprovalsCase();
      renderView();

      await chooseAndSave("Probation/parole granted");

      expect(toast).toHaveBeenCalledWith(DECISION_COPY.RELEASE_DECISION.saved);
      expect(
        screen.queryByText(RELEASE_DECISION_SAVED_MODAL.heading),
      ).not.toBeInTheDocument();
    });
  });

  it("enables the investigation in Approvals once a home plan is selected", () => {
    givenApprovalsCase();
    renderView();

    expect(
      screen.getByRole("radio", { name: "Home plan approved" }),
    ).toBeEnabled();
    expect(
      screen.queryByText(new RegExp(HOME_PLAN_INVESTIGATION_HINT)),
    ).not.toBeInTheDocument();
  });

  it("confirms before a denied release closes the case", async () => {
    renderView();

    const user = await chooseAndSave("Probation/parole denied");

    expect(mocks.setDecision).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole("button", { name: "Mark Application Complete" }),
    );
    expect(mocks.setDecision).toHaveBeenCalledWith(
      {
        type: "RELEASE_DECISION",
        applicationId: APPLICATION_ID,
        value: "DENIED",
      },
      expect.any(Object),
    );
  });

  it("confirms before a rejected investigation closes the case", async () => {
    givenApprovalsCase();
    renderView();

    await chooseAndSave("Home plan rejected");

    expect(mocks.setDecision).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Mark Application Complete" }),
    ).toBeInTheDocument();
  });

  it.each([
    {
      outcome: "a denied release",
      decisions: {},
      option: "Probation/parole denied",
      cancel: "Cancel",
    },
    {
      outcome: "a rejected investigation",
      decisions: {},
      option: "Home plan rejected",
      cancel: "Cancel",
    },
    {
      outcome: "an advance to Release",
      decisions: { releaseDecision: "NOT_APPLICABLE" },
      option: "Not applicable",
      cancel: "Go Back",
    },
  ])(
    "saves nothing when $outcome is cancelled",
    async ({ decisions, option, cancel }) => {
      givenApprovalsCase(decisions);
      const store = renderView();

      const user = await chooseAndSave(option);
      await user.click(screen.getByRole("button", { name: cancel }));

      expect(mocks.setDecision).not.toHaveBeenCalled();
      expect(
        screen.queryByRole("button", { name: cancel }),
      ).not.toBeInTheDocument();
      expect(store.previewModalStore.activeTab).not.toBe(TAB_IDS.HOME_PLAN);
      // The unsaved choice stays on screen so the CM can save it again.
      expect(screen.getByRole("radio", { name: option })).toBeChecked();
    },
  );

  it("saves a partial investigation immediately", async () => {
    givenApprovalsCase();
    renderView();

    await chooseAndSave("Home plan approved");

    expect(mocks.setDecision).toHaveBeenCalledWith(
      {
        type: "HOME_PLAN_INVESTIGATION",
        applicationId: APPLICATION_ID,
        value: "APPROVED",
      },
      expect.any(Object),
    );
  });

  it("switches to the Home Plan tab to prompt for a release date after advancing", async () => {
    givenApprovalsCase({ releaseDecision: "NOT_APPLICABLE" });
    mocks.setDecision.mockImplementation((_input, { onSuccess }) =>
      onSuccess({
        applicationId: APPLICATION_ID,
        stage: APPLICATION_STAGE.RELEASE,
      }),
    );
    const store = renderView();

    const user = await chooseAndSave("Not applicable");
    expect(mocks.setDecision).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole("button", { name: "Advance to Release" }),
    );

    expect(store.previewModalStore.activeTab).toBe(TAB_IDS.HOME_PLAN);
    expect(store.previewModalStore.homePlanModal).toEqual({
      type: "updateReleaseDate",
    });
  });

  it("follows the server's stage when it advances a save the client predicted would wait", async () => {
    // A stale cache: another tab already recorded the investigation.
    givenApprovalsCase();
    mocks.setDecision.mockImplementation((_input, { onSuccess }) =>
      onSuccess({
        applicationId: APPLICATION_ID,
        stage: APPLICATION_STAGE.RELEASE,
      }),
    );
    const store = renderView();

    await chooseAndSave("Probation/parole granted");

    expect(store.previewModalStore.activeTab).toBe(TAB_IDS.HOME_PLAN);
    expect(store.previewModalStore.homePlanModal).toEqual({
      type: "updateReleaseDate",
    });
  });

  it("stays on Approvals when the server keeps the case waiting", async () => {
    givenApprovalsCase();
    mocks.setDecision.mockImplementation((_input, { onSuccess }) =>
      onSuccess({
        applicationId: APPLICATION_ID,
        stage: APPLICATION_STAGE.APPROVALS,
      }),
    );
    const store = renderView();

    await chooseAndSave("Home plan approved");

    expect(store.previewModalStore.activeTab).not.toBe(TAB_IDS.HOME_PLAN);
    expect(store.previewModalStore.homePlanModal).toBeNull();
  });

  it("reports a failed save and stays on Approvals", async () => {
    givenApprovalsCase({ releaseDecision: "NOT_APPLICABLE" });
    mocks.setDecision.mockImplementation((_input, { onError }) => onError());
    const store = renderView();

    const user = await chooseAndSave("Not applicable");
    await user.click(
      screen.getByRole("button", { name: "Advance to Release" }),
    );

    expect(toast.error).toHaveBeenCalledWith(
      DECISION_COPY.HOME_PLAN_INVESTIGATION.failed,
    );
    expect(toast).not.toHaveBeenCalled();
    expect(store.previewModalStore.activeTab).not.toBe(TAB_IDS.HOME_PLAN);
    expect(store.previewModalStore.homePlanModal).toBeNull();
  });

  it("lets a saved decision change, with no badge until it is locked", () => {
    givenApprovalsCase({ releaseDecision: "GRANTED" });
    renderView();

    expect(
      screen.queryByText("Probation/Parole Granted"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("radio", { name: "Probation/parole granted" }),
    ).toBeChecked();
    expect(
      screen.getByRole("radio", { name: "Probation/parole denied" }),
    ).toBeEnabled();
  });

  it.each([APPLICATION_STAGE.RELEASE, APPLICATION_STAGE.CLOSED])(
    "shows the decisions as badges, or -- when never set, once the case is %s",
    (stage) => {
      givenCase({ stage, hasHomePlan: true, releaseDecision: "GRANTED" });
      renderView();

      expect(screen.getByText("Probation/Parole Granted")).toBeInTheDocument();
      expect(screen.getByText("--")).toBeInTheDocument();
      expect(screen.queryAllByRole("radio")).toHaveLength(0);
      expect(
        screen.queryByRole("button", { name: "Save" }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText("CURRENT STEP")).not.toBeInTheDocument();
      expect(screen.queryByText("NEXT STEP")).not.toBeInTheDocument();
    },
  );

  it("shows a not-applicable release decision with the short badge label", () => {
    givenCase({
      stage: APPLICATION_STAGE.RELEASE,
      releaseDecision: "NOT_APPLICABLE",
      homePlanInvestigation: "APPROVED",
      hasHomePlan: true,
    });
    renderView();

    expect(screen.getByText("Not Applicable")).toBeInTheDocument();
    expect(screen.getByText("Home Plan Approved")).toBeInTheDocument();
  });

  it("frames nothing in the Application stage", () => {
    renderView();

    expect(screen.queryByText("CURRENT STEP")).not.toBeInTheDocument();
    expect(screen.queryByText("NEXT STEP")).not.toBeInTheDocument();
  });

  it("marks the approvals as the current step in Approvals", () => {
    givenApprovalsCase();
    renderView();

    expect(screen.getByText("CURRENT STEP")).toBeInTheDocument();
  });
});
