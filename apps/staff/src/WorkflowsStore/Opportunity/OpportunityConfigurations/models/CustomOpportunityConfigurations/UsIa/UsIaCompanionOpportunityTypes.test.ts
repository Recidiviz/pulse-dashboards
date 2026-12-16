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

import UserStore from "../../../../../../RootStore/UserStore";
import { IApiOpportunityConfiguration } from "../../../interfaces";
import { UsIaEarlyDischargeConfiguration } from "./UsIaEarlyDischargeConfiguration";
import { UsIaSupervisionLevelDowngradeConfiguration } from "./UsIaSupervisionLevelDischargeConfiguration";

// Each opportunity reads the other's record, so a list of one must load both.
describe("Iowa early discharge and supervision level downgrade companions", () => {
  const userStore = new UserStore({});
  const configObject = {} as IApiOpportunityConfiguration;

  test("supervision level downgrade loads early discharge", () => {
    const config = new UsIaSupervisionLevelDowngradeConfiguration(
      configObject,
      userStore,
    );
    expect(config.companionOpportunityTypes).toEqual(["usIaEarlyDischarge"]);
  });

  test("early discharge loads supervision level downgrade", () => {
    const config = new UsIaEarlyDischargeConfiguration(configObject, userStore);
    expect(config.companionOpportunityTypes).toEqual([
      "usIaCompleteSupervisionLevelDowngrade",
    ]);
  });
});
