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

import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TRPCClientError } from "@trpc/client";
import React from "react";
import {
  MemoryRouter,
  NavigateFunction,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";
import { Mock } from "vitest";

import { usMiMaleLevelBreakdowns } from "~datatypes";

import {
  useFeatureVariants,
  useRootStore,
} from "../../../components/StoreProvider";
import { Resident } from "../../../WorkflowsStore/Resident";
import { usePastClassification } from "../api";
import { PastClassificationPage } from "../PastClassificationPage";

vi.mock("../../../components/StoreProvider");
vi.mock("../../WorkflowsLayouts", () => ({
  WorkflowsNavLayout: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  usePastClassification: vi.fn(),
}));

const useFeatureVariantsMock = useFeatureVariants as Mock;
const useRootStoreMock = useRootStore as Mock;
const usePastClassificationMock = usePastClassification as Mock;

// A real Resident instance, so the page's instanceof check passes.
const resident = Object.create(Resident.prototype, {
  stateCode: { value: "US_MI" },
  externalId: { value: "000001" },
  pseudonymizedId: { value: "pseudo-000001" },
  displayId: { value: "000001" },
  displayName: { value: "Synthetic Resident" },
  fullName: { value: { surname: "Resident" } },
}) as Resident;

// A snapshot that holds everything the printed form shows.
const printedFormData = {
  formTitle: "Initial",
  workUnit: "Unit 4",
  levelBreakdowns: usMiMaleLevelBreakdowns,
  questions: [
    {
      id: "s1q1",
      section: "Background factors",
      prompt: "Age",
      answer: "26-30",
      points: 21.5,
      type: "SINGLE",
      note: null,
      noteInfo: { header: "Date of Birth", notfound: "No age found" },
    },
  ],
  sectionScores: [{ section: "Background factors", points: 21.5 }],
  currentLevel: "Level II",
  trueSecurityLevel: "Level IV",
  actualPlacementLevel: "Level IV",
  summary: [],
};

const form = {
  id: "form-1",
  personExternalId: "000001",
  opportunityType: "usMiInitialClassificationReview2026Policy",
  classificationType: "INITIAL",
  assessmentDate: new Date(Date.UTC(2026, 2, 1)),
  calculatedLevel: "Level II",
  actualLevel: "Level IV",
  totalScore: 21.5,
  formSchemaVersion: "US_MI_2026_V1",
  formData: {},
  completedByEmail: "staff@example.com",
  completedAt: new Date(2026, 2, 2, 12),
};

let navigate: NavigateFunction;

function CaptureNavigate() {
  navigate = useNavigate();
  return null;
}

function renderPage() {
  return render(
    <MemoryRouter
      initialEntries={[
        "/workflows/residents/pseudo-000001/classifications/form-1",
      ]}
    >
      <CaptureNavigate />
      <Routes>
        <Route
          path="/workflows/residents/:justiceInvolvedPersonId/classifications/:classificationId"
          element={<PastClassificationPage />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("PastClassificationPage", () => {
  beforeEach(() => {
    useFeatureVariantsMock.mockReturnValue({ pastClassifications: {} });
    useRootStoreMock.mockReturnValue({
      workflowsStore: { selectedPerson: resident },
    });
    usePastClassificationMock.mockReturnValue({ data: form });
  });

  test("shows the saved summary as read-only", () => {
    renderPage();

    expect(usePastClassificationMock).toHaveBeenCalledWith("form-1");
    expect(screen.getByRole("heading")).toHaveTextContent(
      "Initial classification",
    );
    expect(
      screen.getByText("Completed Mar 2, 2026. This form is read-only."),
    ).toBeInTheDocument();
    expect(screen.getByText("Mar 1, 2026")).toBeInTheDocument();
    expect(screen.getByText("Level II")).toBeInTheDocument();
    expect(screen.getByText("Level IV")).toBeInTheDocument();
    expect(screen.getByText("21.5")).toBeInTheDocument();
  });

  test("shows a Michigan form as its read-only final screen", () => {
    usePastClassificationMock.mockReturnValue({
      data: { ...form, formData: printedFormData },
    });
    renderPage();

    expect(screen.getByText("Read Only")).toBeInTheDocument();
    expect(screen.getByText(/Completed Mar 2, 2026 by/)).toBeInTheDocument();
    expect(screen.getByText("Final Classification")).toBeInTheDocument();
    expect(screen.getByText("Printed Form")).toBeInTheDocument();
    expect(screen.getAllByText("Age").length).toBeGreaterThan(0);
    expect(screen.getAllByText("No age found").length).toBeGreaterThan(0);
    expect(
      screen.queryByText("Completed Mar 2, 2026. This form is read-only."),
    ).not.toBeInTheDocument();
  });

  test("doesn't show another resident's form", () => {
    usePastClassificationMock.mockReturnValue({
      data: { ...form, personExternalId: "000002" },
    });
    renderPage();

    expect(
      screen.getByText("This classification could not be found."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Level IV")).not.toBeInTheDocument();
  });

  test("waits while another resident is still selected", () => {
    const otherResident = Object.create(Resident.prototype, {
      stateCode: { value: "US_MI" },
      externalId: { value: "000001" },
      pseudonymizedId: { value: "pseudo-000002" },
    }) as Resident;
    useRootStoreMock.mockReturnValue({
      workflowsStore: { selectedPerson: otherResident },
    });
    renderPage();

    expect(usePastClassificationMock).not.toHaveBeenCalled();
    expect(screen.queryByText("Level IV")).not.toBeInTheDocument();
  });

  test("shows an error message when the form fails to load", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    usePastClassificationMock.mockImplementation(() => {
      throw new Error("NOT_FOUND");
    });
    renderPage();

    expect(
      screen.getByText("This classification could not be loaded."),
    ).toBeInTheDocument();
  });

  test("shows not found when the module has no such form", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    usePastClassificationMock.mockImplementation(() => {
      throw new TRPCClientError("Classification not found", {
        result: {
          error: {
            code: -32004,
            message: "Classification not found",
            data: { code: "NOT_FOUND", httpStatus: 404 },
          },
        },
      });
    });
    renderPage();

    expect(
      screen.getByText("This classification could not be found."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Try again" }),
    ).not.toBeInTheDocument();
  });

  test("tries again after an error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    let failing = true;
    usePastClassificationMock.mockImplementation(() => {
      if (failing) throw new Error("network");
      return { data: form };
    });
    renderPage();

    failing = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(screen.getByText("Level IV")).toBeInTheDocument();
  });

  test("loads the next form after an error", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    usePastClassificationMock.mockImplementation((id: string) => {
      if (id === "form-1") throw new Error("network");
      return { data: { ...form, id } };
    });
    renderPage();
    expect(
      screen.getByText("This classification could not be loaded."),
    ).toBeInTheDocument();

    act(() =>
      navigate("/workflows/residents/pseudo-000001/classifications/form-2"),
    );

    expect(usePastClassificationMock).toHaveBeenLastCalledWith("form-2");
    expect(screen.getByText("Level IV")).toBeInTheDocument();
  });

  test("is not found without the feature variant", () => {
    useFeatureVariantsMock.mockReturnValue({});
    renderPage();

    expect(usePastClassificationMock).not.toHaveBeenCalled();
  });
});
