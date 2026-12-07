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

import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { stateCodes } from "~@jii/configs";

import { segment } from "../../../../analytics/segment";
import { firebaseAuthedResidentProcedure } from "../../../../procedures/firebaseAuthedResidentProcedure";
import { router } from "../../../../procedures/init";
import { usMaProcedure } from "../../state/US_MA/usMaProcedure";
import { resourceApiClient } from "./resourceApiClient";

export const resourcesRouter = router({
  getResources: firebaseAuthedResidentProcedure
    // The stateCode input keeps each state's list in its own client cache entry.
    // The header still decides which state's data is returned.
    .input(z.object({ stateCode: stateCodes }))
    .query(({ ctx, input }) => {
      if (input.stateCode !== ctx.stateCode) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "stateCode input does not match the request's state",
        });
      }
      return resourceApiClient.getOrganizations(ctx.stateCode);
    }),

  // One record per location (for states that list each location separately).
  getCityOnlyResources: firebaseAuthedResidentProcedure
    // The stateCode input keeps each state's list in its own client cache entry.
    // The header still decides which state's data is returned.
    .input(z.object({ stateCode: stateCodes }))
    .query(({ ctx, input }) => {
      if (input.stateCode !== ctx.stateCode) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "stateCode input does not match the request's state",
        });
      }
      return resourceApiClient.getCityOnlyLocations(ctx.stateCode);
    }),

  getResource: firebaseAuthedResidentProcedure
    .input(z.object({ organizationId: z.number() }))
    .query(({ ctx, input }) =>
      resourceApiClient.getOrganization(ctx.stateCode, input.organizationId),
    ),

  // For now, fact sheets are MADOC content, so only US_MA residents can read them
  getFactSheet: usMaProcedure
    .input(z.object({ organizationId: z.number() }))
    .query(({ input }) => resourceApiClient.getFactSheet(input.organizationId)),

  logSearchQueryAnonymously: firebaseAuthedResidentProcedure
    .input(
      z.object({
        query: z.string().transform((q) => q.slice(0, 500)),
        resultCount: z.number().int().nonnegative(),
        searchSessionId: z.string().uuid(),
      }),
    )
    .mutation(({ ctx, input }) => {
      const isRecidivizUser = ctx.userProfile.stateCode === "RECIDIVIZ";

      segment.trackAnonymousEvent(
        "backend_cre_search_query",
        input.searchSessionId,
        {
          query: input.query,
          resultCount: input.resultCount,
          stateCode: ctx.stateCode,
        },
        { isRecidivizUser },
      );
      return { success: true };
    }),
});
