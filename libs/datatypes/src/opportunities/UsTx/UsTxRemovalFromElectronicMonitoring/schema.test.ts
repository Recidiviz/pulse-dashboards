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

import { usTxRemovalFromElectronicMonitoringFixtures } from "./fixtures";
import { usTxRemovalFromElectronicMonitoringSchema } from "./schema";

test.each(
  Object.keys(usTxRemovalFromElectronicMonitoringFixtures) as Array<
    keyof typeof usTxRemovalFromElectronicMonitoringFixtures
  >,
)("schema for %s", (key) => {
  expect(
    usTxRemovalFromElectronicMonitoringSchema.parse(
      usTxRemovalFromElectronicMonitoringFixtures[key].input,
    ),
  ).toMatchSnapshot();
});

test("rejects an unknown Board decision", () => {
  expect(() =>
    usTxRemovalFromElectronicMonitoringSchema.parse({
      ...usTxRemovalFromElectronicMonitoringFixtures.eligible.input,
      metadata: { recentBoardDecision: "TABLED" },
    }),
  ).toThrow();
});
