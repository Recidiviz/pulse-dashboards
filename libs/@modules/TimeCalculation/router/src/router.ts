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

import { getModuleProcedures, router } from "~@modules-server/trpc-base";

import { stateResidentRouters } from "./stateResidentRouters";

const { publicProcedure } = getModuleProcedures("TimeCalculation");

/**
 * The Time Calculation module's router, which the Modules server mounts as
 * TimeCalculation from the manifest. Every procedure works on the state in
 * the TenantId header. Each state's resident procedures sit under its own
 * key, such as usNv.searchResidents, because each state's records have their
 * own shape; createResidentRouter builds them all the same way. stub stays
 * because the Modules server's test checks the mount with it.
 */
export const moduleRouter = router({
  stub: publicProcedure.query(() => "stubbed"),
  ...stateResidentRouters,
});
