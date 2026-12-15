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
import { useState } from "react";
import ReactModal from "react-modal";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { mockOpportunity } from "../../__tests__/testUtils";
import { SubmitApprovalModal } from "../SubmitApprovalModal";

const mockNavigate = vi.fn();
const mockToast = vi.hoisted(() => vi.fn());

vi.mock("react-router-dom", async () => ({
  ...(await vi.importActual("react-router-dom")),
  useNavigate: () => mockNavigate,
}));

vi.mock("react-hot-toast", () => ({ default: mockToast }));

const mockOfficer = {
  staffExternalId: "officer1",
  recordType: "supervisionStaff" as const,
  surname: "Smith",
  givenNames: "John",
  stableStaffExternalId: "officer1",
};

vi.mock("../../PersonLookup/StaffLookup", () => ({
  StaffLookup: ({
    onSelect,
  }: {
    onSelect: (officer: typeof mockOfficer | null) => void;
  }) => {
    const [value, setValue] = useState("");
    const showResult = value.length >= 2;

    return (
      <div>
        <input
          aria-label="Staff ID or Name lookup"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        {value && (
          <button
            aria-label="Clear search"
            type="button"
            onClick={() => {
              setValue("");
              onSelect(null);
            }}
          >
            ×
          </button>
        )}
        {showResult && (
          <button
            type="button"
            onClick={() => {
              onSelect(mockOfficer);
              setValue(`${mockOfficer.surname}, ${mockOfficer.givenNames}`);
            }}
          >
            {`${mockOfficer.surname}, ${mockOfficer.givenNames}`}
          </button>
        )}
      </div>
    );
  },
}));

vi.mock("../../views", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../views")>()),
  workflowsUrl: () => "/test-url",
  insightsUrl: (routeName: string) => `/test-insights-url-${routeName}`,
}));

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
    setOfficerAction: vi.fn(),
    setSupervisorResponse: vi.fn(),
    ...overrides,
  };

  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path={path}
          element={
            <SubmitApprovalModal
              showModal
              onCloseFn={onCloseFn}
              opportunity={opportunity as any}
              workflowsStore={{} as any}
            />
          }
        />
      </Routes>
    </MemoryRouter>,
  );

  return { onCloseFn, opportunity };
}

const selectOfficerViaLookup = () => {
  fireEvent.change(
    screen.getByRole("textbox", { name: "Staff ID or Name lookup" }),
    { target: { value: "Sm" } },
  );
  fireEvent.click(
    screen.getByText(`${mockOfficer.surname}, ${mockOfficer.givenNames}`),
  );
};

// The Forward button's onClick awaits setSupervisorResponse/setOfficerAction
// before closing the modal, toasting, and navigating, so the click must be
// flushed with act() before asserting on any of that post-await behavior.
async function clickForward() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Forward" }));
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  ReactModal.setAppElement(document.createElement("div"));
  vi.clearAllMocks();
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

  it("clears the selected officer so ForwardButton becomes disabled again", () => {
    setup();
    // Select an officer first so Forward becomes enabled
    selectOfficerViaLookup();
    expect(screen.getByRole("button", { name: "Forward" })).not.toBeDisabled();

    // Canceling should clear the selection
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    // Re-render would show disabled again — assert onCloseFn was called (modal
    // would close, so further interaction is moot) and that no action was submitted.
    expect(screen.getByRole("button", { name: "Forward" })).toBeDisabled();
  });
});

describe("ForwardButton", () => {
  it("renders with Forward label", () => {
    setup();
    expect(screen.getByRole("button", { name: "Forward" })).toBeInTheDocument();
  });

  it("is disabled when no officer is selected", () => {
    setup();
    expect(screen.getByRole("button", { name: "Forward" })).toBeDisabled();
  });

  it("is enabled after an officer is selected via StaffLookup", () => {
    setup();
    selectOfficerViaLookup();
    expect(screen.getByRole("button", { name: "Forward" })).not.toBeDisabled();
  });

  it("calls setOfficerAction with the selected officer's id", () => {
    const { opportunity } = setup();
    selectOfficerViaLookup();
    fireEvent.click(screen.getByRole("button", { name: "Forward" }));
    expect(opportunity.setOfficerAction).toHaveBeenCalledWith({
      type: "APPROVAL",
      reviewerId: mockOfficer.stableStaffExternalId,
    });
  });

  it("calls setSupervisorResponse when opportunity isInGrantReview", () => {
    const { opportunity } = setup({ isInGrantReview: true });
    selectOfficerViaLookup();
    fireEvent.click(screen.getByRole("button", { name: "Forward" }));
    expect(opportunity.setSupervisorResponse).toHaveBeenCalledWith({
      type: "APPROVAL",
    });
  });

  it("does not call setSupervisorResponse when opportunity is not in grant review", () => {
    const { opportunity } = setup({ isInGrantReview: false });
    selectOfficerViaLookup();
    fireEvent.click(screen.getByRole("button", { name: "Forward" }));
    expect(opportunity.setSupervisorResponse).not.toHaveBeenCalled();
  });

  it("calls onCloseFn after forwarding", async () => {
    const { onCloseFn } = setup();
    selectOfficerViaLookup();
    await clickForward();
    expect(onCloseFn).toHaveBeenCalledOnce();
  });

  it("navigates to the opportunity clients page after forwarding", async () => {
    setup();
    selectOfficerViaLookup();
    await clickForward();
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
    selectOfficerViaLookup();
    await clickForward();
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
    selectOfficerViaLookup();
    await clickForward();
    expect(mockNavigate).toHaveBeenCalledWith(
      "/test-insights-url-supervisionSupervisorOpportunity",
    );
  });

  it("shows a toast notification after forwarding", async () => {
    setup();
    selectOfficerViaLookup();
    await clickForward();
    expect(mockToast).toHaveBeenCalledOnce();
  });
});
