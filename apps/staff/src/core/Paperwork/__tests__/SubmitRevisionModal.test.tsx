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
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import ReactModal from "react-modal";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { isDemoMode, isOfflineMode } from "~client-env-utils";

import { mockOpportunity } from "../../__tests__/testUtils";
import { SubmitRevisionModal } from "../SubmitRevisionModal";

const mockNavigate = vi.fn();
const mockToast = vi.hoisted(() => vi.fn());

vi.mock("react-router-dom", async () => ({
  ...(await vi.importActual("react-router-dom")),
  useNavigate: () => mockNavigate,
}));

vi.mock("react-hot-toast", () => ({ default: mockToast }));

vi.mock("~client-env-utils");

vi.mock("../../WorkflowsOfficerName/WorkflowsOfficerName", () => ({
  default: ({
    officerId,
    stableStaffExternalId,
  }: {
    officerId?: string;
    stableStaffExternalId?: string;
  }) => <span>{stableStaffExternalId ?? officerId}</span>,
}));

vi.mock("../../views", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../views")>()),
  workflowsUrl: () => "/test-url",
  insightsUrl: (routeName: string) => `/test-insights-url-${routeName}`,
}));

const mockOfficer = {
  staffExternalId: "officer1",
  recordType: "supervisionStaff" as const,
  surname: "Smith",
  givenNames: "John",
  stableStaffExternalId: "officer1",
};
const mockWorkflowsStore = {
  availableOfficersWithOrWithoutCaseloads: [mockOfficer],
};

function setup(
  overrides: Partial<typeof mockOpportunity> = {},
  {
    path = "/workflows/some-opportunity",
    initialEntry = "/workflows/some-opportunity",
  }: { path?: string; initialEntry?: string } = {},
) {
  const onCloseFn = vi.fn();
  const opportunity = {
    ...mockOpportunity,
    person: { ...mockOpportunity.person, displayName: "Test Client" },
    actionHistory: [
      { type: "APPROVAL", updateById: mockOfficer.stableStaffExternalId },
    ],
    setSupervisorResponse: vi.fn(),
    ...overrides,
  };

  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path={path}
          element={
            <SubmitRevisionModal
              showModal
              onCloseFn={onCloseFn}
              opportunity={opportunity as any}
              workflowsStore={mockWorkflowsStore as any}
            />
          }
        />
      </Routes>
    </MemoryRouter>,
  );

  return { onCloseFn, opportunity };
}

function openDropdown() {
  fireEvent.click(
    screen.getByRole("button", { name: /Select a previous reviewer/ }),
  );
}

function selectOfficer() {
  openDropdown();
  fireEvent.click(
    screen.getByRole("menuitem", { name: mockOfficer.staffExternalId }),
  );
}

function enterReason(text = "Needs revision") {
  fireEvent.change(screen.getByPlaceholderText("Placeholder text"), {
    target: { value: text },
  });
}

// The Send button's onClick awaits setSupervisorResponse before closing the
// modal, toasting, and navigating, so the click must be flushed with act()
// before asserting on any of that post-await behavior.
async function clickSend() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  ReactModal.setAppElement(document.createElement("div"));
  vi.clearAllMocks();
  vi.mocked(isDemoMode).mockReturnValue(false);
  vi.mocked(isOfflineMode).mockReturnValue(false);
});

// Unmount while fake timers are active. The modal waits closeTimeoutMS before
// removing its portal, and a real timer would fire after the test environment
// tears down document.
afterEach(() => {
  cleanup();
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
});

describe("CancelButton", () => {
  it("renders with Cancel label", () => {
    setup();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
  });

  it("calls onCloseFn when clicked", () => {
    const { onCloseFn } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCloseFn).toHaveBeenCalledOnce();
  });

  it("clears selectedOfficer and reason so SendButton becomes disabled again", () => {
    setup();
    selectOfficer();
    enterReason();
    expect(screen.getByRole("button", { name: "Send" })).not.toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });
});

describe("SendButton", () => {
  it("renders with Send label", () => {
    setup();
    expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
  });

  it("is disabled when neither officer nor reason is provided", () => {
    setup();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("is disabled when officer is selected but no reason is entered", () => {
    setup();
    selectOfficer();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("is disabled when reason is entered but no officer is selected", () => {
    setup();
    enterReason();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("is enabled when both officer and reason are provided", () => {
    setup();
    selectOfficer();
    enterReason();
    expect(screen.getByRole("button", { name: "Send" })).not.toBeDisabled();
  });

  it("calls setSupervisorResponse with REVISION type, notes, and reviewerId", () => {
    const { opportunity } = setup();
    selectOfficer();
    enterReason("Needs revision");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(opportunity.setSupervisorResponse).toHaveBeenCalledWith({
      type: "REVISION",
      notes: "Needs revision",
      reviewerId: mockOfficer.stableStaffExternalId,
    });
  });

  it("calls onCloseFn after sending", async () => {
    const { onCloseFn } = setup();
    selectOfficer();
    enterReason();
    await clickSend();
    expect(onCloseFn).toHaveBeenCalledOnce();
  });

  it("navigates to the opportunity clients page after sending", async () => {
    setup();
    selectOfficer();
    enterReason();
    await clickSend();
    expect(mockNavigate).toHaveBeenCalledWith("/test-url");
  });

  it("navigates to the insights officer opportunity page when opened from an Insights officer route", async () => {
    setup(
      {},
      {
        path: "/insights/supervision/staff/:officerPseudoId/opportunity/:opportunityTypeUrl/:clientPseudoId/:opportunityPseudoId",
        initialEntry:
          "/insights/supervision/staff/officer1/opportunity/some-opportunity/client1/opp1",
      },
    );
    selectOfficer();
    enterReason();
    await clickSend();
    expect(mockNavigate).toHaveBeenCalledWith(
      "/test-insights-url-supervisionOpportunity",
    );
  });

  it("navigates to the insights supervisor opportunity page when opened from an Insights supervisor route", async () => {
    setup(
      {},
      {
        path: "/insights/supervision/supervisor/:supervisorPseudoId/opportunity/:opportunityTypeUrl/:clientPseudoId/:opportunityPseudoId",
        initialEntry:
          "/insights/supervision/supervisor/supervisor1/opportunity/some-opportunity/client1/opp1",
      },
    );
    selectOfficer();
    enterReason();
    await clickSend();
    expect(mockNavigate).toHaveBeenCalledWith(
      "/test-insights-url-supervisionSupervisorOpportunity",
    );
  });

  it("shows a toast notification after sending", async () => {
    setup();
    selectOfficer();
    enterReason();
    await clickSend();
    expect(mockToast).toHaveBeenCalledOnce();
  });

  it("does not call setSupervisorResponse when officer or reason is missing", () => {
    const { opportunity } = setup();
    selectOfficer();
    // reason is empty — clicking Send is a no-op because button is disabled
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    expect(opportunity.setSupervisorResponse).not.toHaveBeenCalled();
  });
});

describe("Officer dropdown", () => {
  it("shows 'Select a previous reviewer' placeholder initially", () => {
    setup();
    expect(screen.getByText("Select a previous reviewer")).toBeInTheDocument();
  });

  it("lists previous reviewers from actionHistory in the dropdown", () => {
    setup();
    openDropdown();
    expect(
      screen.getByRole("menuitem", { name: mockOfficer.staffExternalId }),
    ).toBeInTheDocument();
  });

  it("shows the selected officer name after selection", () => {
    setup();
    selectOfficer();
    // placeholder is gone, officer id is shown in the toggle
    expect(
      screen.queryByText("Select a previous reviewer"),
    ).not.toBeInTheDocument();
  });

  it("shows 'Change' label after an officer is selected", () => {
    setup();
    selectOfficer();
    expect(screen.getByText("Change")).toBeInTheDocument();
  });

  it("only includes officers whose ids appear in APPROVAL actionHistory entries", () => {
    const otherOfficer = {
      id: "officer2",
      surname: "Jones",
      givenNames: "Jane",
    };
    const workflowsStoreWithBoth = {
      availableOfficersWithOrWithoutCaseloads: [mockOfficer, otherOfficer],
    };
    const opportunity = {
      ...mockOpportunity,
      actionHistory: [
        { type: "APPROVAL", updateById: mockOfficer.stableStaffExternalId },
      ],
      setSupervisorResponse: vi.fn(),
    };

    render(
      <MemoryRouter initialEntries={["/workflows/some-opportunity"]}>
        <Routes>
          <Route
            path="/workflows/some-opportunity"
            element={
              <SubmitRevisionModal
                showModal
                onCloseFn={vi.fn()}
                opportunity={opportunity as any}
                workflowsStore={workflowsStoreWithBoth as any}
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    openDropdown();
    expect(
      screen.getByRole("menuitem", { name: mockOfficer.staffExternalId }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: otherOfficer.id }),
    ).not.toBeInTheDocument();
  });

  it("lists all available officers regardless of actionHistory in demo mode", () => {
    vi.mocked(isDemoMode).mockReturnValue(true);
    const otherOfficer = {
      staffExternalId: "officer2",
      recordType: "supervisionStaff" as const,
      surname: "Jones",
      givenNames: "Jane",
      stableStaffExternalId: "officer2",
    };
    const workflowsStoreWithBoth = {
      availableOfficersWithOrWithoutCaseloads: [mockOfficer, otherOfficer],
    };
    render(
      <MemoryRouter initialEntries={["/workflows/some-opportunity"]}>
        <Routes>
          <Route
            path="/workflows/some-opportunity"
            element={
              <SubmitRevisionModal
                showModal
                onCloseFn={vi.fn()}
                opportunity={
                  {
                    ...mockOpportunity,
                    actionHistory: [
                      {
                        type: "APPROVAL",
                        updateById: mockOfficer.stableStaffExternalId,
                      },
                    ],
                    setSupervisorResponse: vi.fn(),
                  } as any
                }
                workflowsStore={workflowsStoreWithBoth as any}
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    openDropdown();
    expect(
      screen.getByRole("menuitem", { name: mockOfficer.staffExternalId }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: otherOfficer.staffExternalId }),
    ).toBeInTheDocument();
  });

  it("lists all available officers regardless of actionHistory in offline mode", () => {
    vi.mocked(isOfflineMode).mockReturnValue(true);
    const otherOfficer = {
      staffExternalId: "officer2",
      recordType: "supervisionStaff" as const,
      surname: "Jones",
      givenNames: "Jane",
      stableStaffExternalId: "officer2",
    };
    const workflowsStoreWithBoth = {
      availableOfficersWithOrWithoutCaseloads: [mockOfficer, otherOfficer],
    };
    render(
      <MemoryRouter initialEntries={["/workflows/some-opportunity"]}>
        <Routes>
          <Route
            path="/workflows/some-opportunity"
            element={
              <SubmitRevisionModal
                showModal
                onCloseFn={vi.fn()}
                opportunity={
                  {
                    ...mockOpportunity,
                    actionHistory: [
                      {
                        type: "APPROVAL",
                        updateById: mockOfficer.stableStaffExternalId,
                      },
                    ],
                    setSupervisorResponse: vi.fn(),
                  } as any
                }
                workflowsStore={workflowsStoreWithBoth as any}
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    openDropdown();
    expect(
      screen.getByRole("menuitem", { name: mockOfficer.staffExternalId }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: otherOfficer.staffExternalId }),
    ).toBeInTheDocument();
  });
});

describe("CurrentReviewer display", () => {
  it("shows the current reviewer when currentReviewerId is set", () => {
    setup({ currentReviewerId: mockOfficer.stableStaffExternalId });
    expect(screen.getByText(/Current Reviewer/)).toBeInTheDocument();
  });

  it("does not show Current Reviewer section when currentReviewerId is undefined", () => {
    setup({ currentReviewerId: undefined });
    expect(screen.queryByText(/Current Reviewer/)).not.toBeInTheDocument();
  });
});
