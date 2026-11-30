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

import { residentDetailFixture } from "../fixtures";
import { ResidentPresenter } from "./ResidentPresenter";

describe("ResidentPresenter", () => {
  it("holds the resident once it loads", async () => {
    const getResident = vi.fn().mockResolvedValue(residentDetailFixture);
    const presenter = new ResidentPresenter({ getResident }, "fx-az-001");

    expect(presenter.hydrationState.status).toBe("needs hydration");
    await presenter.hydrate();

    expect(getResident).toHaveBeenCalledWith("fx-az-001");
    expect(presenter.resident).toEqual(residentDetailFixture);
    expect(presenter.hydrationState.status).toBe("hydrated");
  });

  it("reports a failed load", async () => {
    const getResident = vi.fn().mockRejectedValue(new Error("boom"));
    const presenter = new ResidentPresenter({ getResident }, "fx-az-001");

    await presenter.hydrate();

    expect(presenter.resident).toBeUndefined();
    expect(presenter.hydrationState).toEqual({
      status: "failed",
      error: new Error("boom"),
    });
  });
});
