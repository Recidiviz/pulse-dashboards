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
  baseServerProcedures,
  getModuleProcedures,
  router,
} from "~@modules-server/trpc-base";

import { registerModuleRouters } from "./manifestRegistry";

const { publicProcedure: settingsProcedure } =
  getModuleProcedures("UserSettings");

const { publicProcedure: classificationProcedure } =
  getModuleProcedures("Classification");

const ROUTERS = {
  UserSettings: router({
    somePig: settingsProcedure.query(async () => "Bah Ram Ewe"),
  }),
  Classification: router({
    shouldINap: classificationProcedure.query(async () => "yes"),
  }),
};

describe("registerManifests", () => {
  it("adds all supplied manifests to the base set of procedures under the name of the module", () => {
    const res = registerModuleRouters(baseServerProcedures, ROUTERS);

    expect(res["hello"]).toBeDefined();
    expect(res["howdy"]).toBeDefined();
    expect(res["UserSettings"]).toBeDefined();
    expect(res["Classification"]).toBeDefined();
  });
  it("does not mutate the supplied base procedures", () => {
    registerModuleRouters(baseServerProcedures, ROUTERS);

    expect(baseServerProcedures["hello"]).toBeDefined();
    expect(baseServerProcedures["howdy"]).toBeDefined();
    expect(baseServerProcedures["UserSettings"]).toBeUndefined();
    expect(baseServerProcedures["Classification"]).toBeUndefined();
  });
  it("throws if a module name already exists on the base procedures", () => {
    const repeatedRouters = {
      UserSettings: router({
        somePig: settingsProcedure.query(async () => "Bah Ram Ewe"),
      }),
      howdy: router({
        shouldINap: classificationProcedure.query(async () => "yes"),
      }),
    };

    expect(() =>
      registerModuleRouters(baseServerProcedures, repeatedRouters),
    ).toThrowError();
  });
});
