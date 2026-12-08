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
import { US_TX_RECENT_BOARD_DECISIONS_TAB_TITLE } from "../../../../UsTx/UsTxRemovalFromElectronicMonitoringOpportunity/constants";
import { IApiOpportunityConfiguration } from "../../../interfaces";
import { UsTxRemovalFromElectronicMonitoringConfiguration } from "./UsTxRemovalFromElectronicMonitoringConfiguration";

describe("countFromTabCounts", () => {
  const config = new UsTxRemovalFromElectronicMonitoringConfiguration(
    {} as unknown as IApiOpportunityConfiguration,
    new UserStore({}),
  );

  test("counts only eligible clients, not almost eligible or decided ones", () => {
    expect(
      config.countFromTabCounts({
        "Ready for Review": 31,
        "Almost Eligible": 30,
        [US_TX_RECENT_BOARD_DECISIONS_TAB_TITLE]: 4,
        "Marked Ineligible": 2,
      }),
    ).toEqual(31);
  });

  test("counts the Eligible Now tab when a tab group names it that way", () => {
    expect(
      config.countFromTabCounts({
        "Eligible Now": 12,
        "Almost Eligible": 5,
      }),
    ).toEqual(12);
  });
});
