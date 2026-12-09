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

import { captureException } from "@sentry/node";

import { residentRestrictedMiddleware } from "../../../middleware/residentRestrictedMiddleware";
import { firebaseAuthedResidentProcedure } from "../../../procedures/firebaseAuthedResidentProcedure";
import { router } from "../../../procedures/init";
import { getFacilities } from "./facilities/getFacilities";
import { getFlags } from "./getFlags";
import { fetchProgramsForState } from "./programs/fetchPrograms";
import {
  getProgramsInputSchema,
  setStarredProgramInputSchema,
} from "./programs/schema";
import { programList } from "./programs/v2/programList";
import { programStar, upsertProgramStar } from "./programs/v2/programStar";
import { getResident } from "./residents/getResident";
import { getResidentsInFacility } from "./residents/getResidentsInFacility";
import { resourcesRouter } from "./resources/router";

export const residentRouter = router({
  getResident,
  getFacilities,
  getResidentsInFacility,
  getFlags,

  getPrograms: firebaseAuthedResidentProcedure
    .input(getProgramsInputSchema)
    .use(residentRestrictedMiddleware)
    .query(async ({ ctx, input }) => {
      const [programs, starredPrograms] = await Promise.all([
        fetchProgramsForState(ctx.stateCode, input.language),
        ctx.prisma.starredProgram.findMany({
          where: {
            pseudonymizedId: input.pseudonymizedId,
          },
        }),
      ]);

      // Create a Set for efficient lookup
      const starredKeys = new Set(
        starredPrograms.map((p) => `${p.programId}:${p.title}`),
      );

      // Add isStarred field to each program
      return programs.map((program) => ({
        ...program,
        isStarred: starredKeys.has(`${program.programId}:${program.title}`),
      }));
    }),

  resources: resourcesRouter,
  programList,
  programStar,
  setStarredProgram: firebaseAuthedResidentProcedure
    .input(setStarredProgramInputSchema)
    .use(residentRestrictedMiddleware)
    .mutation(async ({ ctx, input }) => {
      const { pseudonymizedId, programId, title, isStarred } = input;

      if (isStarred) {
        // We use createMany+skipDuplicates here in case the frontend is out of
        // sync with the backend: if the user tries to add a star that already
        // exists, that's fine.
        await ctx.prisma.starredProgram.createMany({
          data: [{ pseudonymizedId, programId, title }],
          skipDuplicates: true,
        });
      } else {
        await ctx.prisma.starredProgram.deleteMany({
          where: { pseudonymizedId, programId, title },
        });
      }

      // double-writing to the new model
      if (ctx.stateCode === "US_AR") {
        try {
          // use title to find program ID, because old AR data has no IDs
          const v2Program = await ctx.prisma.program.findFirstOrThrow({
            where: {
              translations: { path: ["0", "title"], equals: title },
              deleted: false,
            },
            select: { id: true },
          });

          await upsertProgramStar({
            prisma: ctx.prisma,
            pseudonymizedId,
            isStarred,
            programId: v2Program.id,
          });
        } catch (e) {
          // don't fail the request. old model is still the source of truth
          captureException(e);
        }
      }

      return { success: true };
    }),
});
