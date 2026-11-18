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

import { z } from "zod";

import { residentRestrictedMiddleware } from "../../../../../middleware/residentRestrictedMiddleware";
import { firebaseAuthedResidentProcedure } from "../../../../../procedures/firebaseAuthedResidentProcedure";

export const programStar = firebaseAuthedResidentProcedure
  .input(
    z.object({
      pseudonymizedId: z.string(),
      programId: z.string(),
      isStarred: z.boolean(),
    }),
  )
  .use(residentRestrictedMiddleware)
  .mutation(
    async ({ ctx, input: { pseudonymizedId, programId, isStarred } }) => {
      return ctx.prisma.programStar.upsert({
        where: {
          residentAndProgram: {
            pseudonymizedId,
            programId,
          },
        },
        update: {
          starred: isStarred,
        },
        create: {
          pseudonymizedId,
          programId,
          starred: isStarred,
        },
        select: {
          pseudonymizedId: true,
          programId: true,
          starred: true,
        },
      });
    },
  );
