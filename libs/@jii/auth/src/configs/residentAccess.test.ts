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

import { canWriteResidentData } from "./residentAccess";

describe("canWriteResidentData", () => {
  test("residents can write their own data", () => {
    expect(
      canWriteResidentData(
        {
          stateCode: "US_MA",
          pseudonymizedId: "resident-pid",
          permissions: ["live_data"],
        },
        "resident-pid",
      ),
    ).toBeTrue();
  });

  test("residents cannot write another resident's data", () => {
    expect(
      canWriteResidentData(
        {
          stateCode: "US_MA",
          pseudonymizedId: "resident-pid",
          permissions: ["live_data"],
        },
        "other-pid",
      ),
    ).toBeFalse();
  });

  test("staff without global_write cannot write resident data", () => {
    expect(
      canWriteResidentData(
        { stateCode: "US_MA", permissions: ["enhanced", "live_data"] },
        "resident-pid",
      ),
    ).toBeFalse();
  });

  test("staff with global_write can write resident data", () => {
    expect(
      canWriteResidentData(
        {
          stateCode: "RECIDIVIZ",
          permissions: ["enhanced", "live_data", "global_write"],
        },
        "resident-pid",
      ),
    ).toBeTrue();
  });

  test("users with no permissions cannot write resident data", () => {
    expect(
      canWriteResidentData({ stateCode: "US_MA" }, "resident-pid"),
    ).toBeFalse();
  });
});
