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

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { Mock } from "vitest";

import { useFeatureVariants } from "../../../components/StoreProvider";
import { Resident } from "../../../WorkflowsStore/Resident";
import { usePastClassificationList } from "../api";
import { PastClassifications } from "../PastClassifications";

vi.mock("../../../components/StoreProvider");
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  usePastClassificationList: vi.fn(),
}));

const useFeatureVariantsMock = useFeatureVariants as Mock;
const usePastClassificationListMock = usePastClassificationList as Mock;

const resident = {
  stateCode: "US_MI",
  externalId: "000001",
  pseudonymizedId: "pseudo-000001",
} as Resident;

const otherResident = {
  stateCode: "US_MI",
  externalId: "000002",
  pseudonymizedId: "pseudo-000002",
} as Resident;

function makeRow(index: number) {
  return {
    id: `form-${index}`,
    opportunityType: "usMiAnnualClassificationReview2026Policy",
    classificationType: "ANNUAL",
    assessmentDate: new Date(Date.UTC(2026, 0, 10 - index)),
    actualLevel: "Level II",
    completedAt: new Date(Date.UTC(2026, 0, 10 - index, 15)),
  };
}

function section(person: Resident) {
  return (
    <MemoryRouter>
      <PastClassifications resident={person} />
    </MemoryRouter>
  );
}

function renderSection(person: Resident = resident) {
  return render(section(person));
}

describe("PastClassifications", () => {
  beforeEach(() => {
    useFeatureVariantsMock.mockReturnValue({ pastClassifications: {} });
    usePastClassificationListMock.mockReturnValue({ data: [] });
  });

  test("renders nothing without the feature variant", () => {
    useFeatureVariantsMock.mockReturnValue({});
    const { container } = renderSection();
    expect(container).toBeEmptyDOMElement();
    expect(usePastClassificationListMock).not.toHaveBeenCalled();
  });

  test("renders nothing in a state the module doesn't serve", () => {
    const { container } = renderSection({
      ...resident,
      stateCode: "US_TX",
    } as Resident);
    expect(container).toBeEmptyDOMElement();
    expect(usePastClassificationListMock).not.toHaveBeenCalled();
  });

  test("shows the empty state", () => {
    renderSection();
    expect(
      screen.getByText("No past pilot classifications"),
    ).toBeInTheDocument();
    expect(usePastClassificationListMock).toHaveBeenCalledWith("000001");
  });

  test("lists each classification with a link to its read-only view", () => {
    usePastClassificationListMock.mockReturnValue({ data: [makeRow(0)] });
    renderSection();

    // The date is a calendar date, so it reads the same in every time zone.
    expect(
      screen.getByText("Past Classifications [2026 Policy]"),
    ).toBeInTheDocument();
    expect(screen.getByText("Jan 10, 2026")).toBeInTheDocument();
    expect(screen.getByText("Annual")).toBeInTheDocument();
    expect(screen.getByText("Level II")).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: "View past classification from Jan 10, 2026",
      }),
    ).toHaveAttribute(
      "href",
      "/workflows/residents/pseudo-000001/classifications/form-0",
    );
  });

  test("collapses more than three rows to two", async () => {
    usePastClassificationListMock.mockReturnValue({
      data: [0, 1, 2, 3].map(makeRow),
    });
    renderSection();

    expect(screen.getAllByRole("link")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Show 2 more" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await userEvent.click(screen.getByRole("button", { name: "Show 2 more" }));
    expect(screen.getAllByRole("link")).toHaveLength(4);
    expect(screen.getByRole("button", { name: "Show fewer" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await userEvent.click(screen.getByRole("button", { name: "Show fewer" }));
    expect(screen.getAllByRole("link")).toHaveLength(2);
  });

  test("collapses again for the next resident", async () => {
    usePastClassificationListMock.mockReturnValue({
      data: [0, 1, 2, 3].map(makeRow),
    });
    const { rerender } = renderSection();
    await userEvent.click(screen.getByRole("button", { name: "Show 2 more" }));
    expect(screen.getAllByRole("link")).toHaveLength(4);

    rerender(section(otherResident));

    expect(screen.getAllByRole("link")).toHaveLength(2);
  });

  test("shows three rows without a toggle", () => {
    usePastClassificationListMock.mockReturnValue({
      data: [0, 1, 2].map(makeRow),
    });
    renderSection();

    expect(screen.getAllByRole("link")).toHaveLength(3);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  test("shows an error message when the list fails to load", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    usePastClassificationListMock.mockImplementation(() => {
      throw new Error("network");
    });
    renderSection();

    expect(
      screen.getByText(
        "Past Classifications [2026 Policy] could not be loaded.",
      ),
    ).toBeInTheDocument();
  });

  test("loads the next resident's list after an error", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    usePastClassificationListMock.mockImplementation((externalId: string) => {
      if (externalId === resident.externalId) throw new Error("network");
      return { data: [makeRow(0)] };
    });
    const { rerender } = renderSection();
    expect(
      screen.getByText(
        "Past Classifications [2026 Policy] could not be loaded.",
      ),
    ).toBeInTheDocument();

    rerender(section(otherResident));

    expect(usePastClassificationListMock).toHaveBeenLastCalledWith("000002");
    expect(
      screen.queryByText(
        "Past Classifications [2026 Policy] could not be loaded.",
      ),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Jan 10, 2026")).toBeInTheDocument();
  });

  test("tries again after an error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    let failing = true;
    usePastClassificationListMock.mockImplementation(() => {
      if (failing) throw new Error("network");
      return { data: [makeRow(0)] };
    });
    renderSection();

    failing = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(screen.getByText("Jan 10, 2026")).toBeInTheDocument();
  });
});
