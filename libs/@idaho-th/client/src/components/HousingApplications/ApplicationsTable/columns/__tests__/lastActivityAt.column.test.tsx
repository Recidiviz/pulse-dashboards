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

import type { CellContext } from "@tanstack/react-table";
import { act, render, screen } from "@testing-library/react";

import { APPLICATION_LAST_UPDATED_STATUS } from "~@idaho-th/shared";

import type { HousingApplication } from "../../../../../interfaces/common";
import { LastActivityCell } from "../lastActivityAt.column";

const BASE_APPLICATION: HousingApplication = {
  id: "app-1",
  clientName: "Jane Doe",
  expectedReleaseDate: null,
  stage: "APPLICATION",
  subStage: "PROVIDER_REVIEW",
  status: "ACTION_NEEDED",
  idocNumber: "12345",
  releaseTaskProgress: null,
  lastUpdatedAt: new Date("2026-11-19T19:25:00.000Z"),
  lastUpdatedStatus: null,
  hasUnreadMessages: false,
};

const renderCell = (application: HousingApplication) =>
  render(
    <table>
      <tbody>
        <tr>
          <LastActivityCell
            {...({
              row: { original: application },
              table: { options: {} },
            } as unknown as CellContext<HousingApplication, unknown>)}
          />
        </tr>
      </tbody>
    </table>,
  );

describe("LastActivityCell", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-19T19:30:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the relative label, and the absolute time on hover or focus", () => {
    renderCell(BASE_APPLICATION);

    const label = screen.getByText("5 minutes ago");
    expect(label).toHaveAccessibleName("Last updated Nov 19, 2026, 2:25 PM");

    act(() => {
      label.focus();
    });
    expect(label).toHaveFocus();
  });

  it("shows both the No Updates (30d) marker and the absolute-fallback date", () => {
    renderCell({
      ...BASE_APPLICATION,
      lastUpdatedAt: new Date("2026-09-01T19:25:00.000Z"),
      lastUpdatedStatus: APPLICATION_LAST_UPDATED_STATUS.NO_UPDATES_30D,
    });

    expect(screen.getByText("No Updates (30d)")).toBeInTheDocument();
    expect(screen.getByText("Sep 1, 2026")).toBeInTheDocument();
  });

  it("refreshes the label as time passes, without the row data changing", () => {
    renderCell(BASE_APPLICATION);

    expect(screen.getByText("5 minutes ago")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    expect(screen.getByText("6 minutes ago")).toBeInTheDocument();
  });
});
