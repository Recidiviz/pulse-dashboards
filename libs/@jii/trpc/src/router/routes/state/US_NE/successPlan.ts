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

import { residentRestrictedMiddleware } from "../../../../middleware/residentRestrictedMiddleware";
import { nebraskaProcedure } from "./nebraskaProcedure";

/**
 * Return the checklist items that this resident has edited,
 * as an array with no particular order guarantee.
 */
export const getSuccessPlanCheckedItems = nebraskaProcedure
  .input(z.object({ pseudonymizedId: z.string() }))
  .use(residentRestrictedMiddleware)
  .query(async ({ ctx, input }) => {
    const checklistItems =
      await ctx.prisma.usNeSuccessPlanChecklistItemState.findMany({
        where: {
          pseudonymizedId: input.pseudonymizedId,
        },
        select: {
          focusArea: true,
          item: true,
          checked: true,
        },
      });

    return checklistItems;
  });

/**
 * Updates the `checked` state of a Success Plan checklist item for this
 * resident.
 */
export const updateSuccessPlanChecklistItem = nebraskaProcedure
  .input(
    z.object({
      pseudonymizedId: z.string(),
      focusArea: z.string(),
      item: z.string(),
      checked: z.boolean(),
    }),
  )
  .use(residentRestrictedMiddleware)
  .mutation(async ({ ctx, input }) => {
    return await ctx.prisma.usNeSuccessPlanChecklistItemState.upsert({
      where: {
        pseudonymizedId_focusArea_item: {
          pseudonymizedId: input.pseudonymizedId,
          focusArea: input.focusArea,
          item: input.item,
        },
      },
      update: { checked: input.checked },
      create: {
        ...input,
      },
    });
  });
