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
  providerProcedureBase,
  router,
  staffProcedure,
} from "~@idaho-th/trpc/init";
import {
  getProviderMessengerAuth,
  getStaffMessengerAuth,
} from "~@idaho-th/trpc/routes/intercom/intercom.service";

// Mutations, not queries: when no contact is stored yet these run the same
// lookup login does and write the result, so they must not be cached or
// re-run by React Query the way a GET is. One per role so each stays behind
// its own role procedure.
export const intercomRouter = router({
  resolveMessengerIdentityForStaff: staffProcedure.mutation(({ ctx }) =>
    getStaffMessengerAuth(ctx.prisma, ctx.staffPseudonymizedId),
  ),

  // The contact is the person, not the organization, so this needs no active
  // organization: the Messenger loads before a multi-org provider has picked
  // one, and is not asked again after.
  resolveMessengerIdentityForProvider: providerProcedureBase.mutation(
    ({ ctx }) => getProviderMessengerAuth(ctx.prisma, ctx.providerUserId),
  ),
});
