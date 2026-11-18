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
import { isEqual } from "lodash-es";

import { Prisma } from "~@modules/Classification/prisma";
import { router } from "~@modules-server/trpc-base";

import { logClassificationAccess } from "./audit";
import { classificationProcedure } from "./procedures";
import { completeInput, getByIdInput, listForResidentInput } from "./schema";
import { validateCompletion } from "./validateCompletion";

/**
 * The Classification module's router, mounted as Classification. Every
 * procedure works on the database of the state in the StateCode header.
 */
export const moduleRouter = router({
  /** A resident's completed classifications for the list, newest first. */
  listForResident: classificationProcedure
    .input(listForResidentInput)
    .query(async ({ ctx, input }) => {
      const rows = await ctx.prisma.classificationForm.findMany({
        where: { personExternalId: input.personExternalId },
        orderBy: [{ assessmentDate: "desc" }, { completedAt: "desc" }],
        select: {
          id: true,
          opportunityType: true,
          classificationType: true,
          assessmentDate: true,
          actualLevel: true,
          completedAt: true,
        },
      });
      logClassificationAccess({
        action: "list",
        stateCode: ctx.stateCode,
        actorEmail: ctx.user.email,
        formIds: rows.map(({ id }) => id),
      });
      return rows;
    }),

  /** One completed classification with its formData, for the read-only view. */
  getById: classificationProcedure
    .input(getByIdInput)
    .query(async ({ ctx, input }) => {
      const row = await ctx.prisma.classificationForm.findUnique({
        where: { id: input.id },
        omit: { idempotencyKey: true },
      });
      if (!row) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Classification not found",
        });
      }
      logClassificationAccess({
        action: "get",
        stateCode: ctx.stateCode,
        actorEmail: ctx.user.email,
        formIds: [row.id],
      });
      return row;
    }),

  /**
   * Saves a completed classification. Rows are final, so this only inserts.
   * Retrying with the same idempotencyKey and form returns the first row's id;
   * reusing a key for anything else, or from another user, is a CONFLICT.
   */
  complete: classificationProcedure
    .input(completeInput)
    .mutation(async ({ ctx, input }) => {
      const validated = validateCompletion(ctx.config, input, new Date());
      const completedByEmail = ctx.user.email;
      const totalScore = input.totalScore ?? null;

      let id: string;
      try {
        ({ id } = await ctx.prisma.classificationForm.create({
          data: {
            personExternalId: input.personExternalId,
            opportunityType: input.opportunityType,
            classificationType: validated.classificationType,
            assessmentDate: input.assessmentDate,
            calculatedLevel: input.calculatedLevel,
            actualLevel: input.actualLevel,
            totalScore,
            formSchemaVersion: input.formSchemaVersion,
            formData: validated.formData as Prisma.InputJsonObject,
            completedByEmail,
            idempotencyKey: input.idempotencyKey,
          },
          select: { id: true },
        }));
      } catch (e) {
        if (
          !(e instanceof Prisma.PrismaClientKnownRequestError) ||
          e.code !== "P2002"
        ) {
          throw e;
        }
        const existing = await ctx.prisma.classificationForm.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
          select: {
            id: true,
            personExternalId: true,
            opportunityType: true,
            assessmentDate: true,
            calculatedLevel: true,
            actualLevel: true,
            totalScore: true,
            formSchemaVersion: true,
            formData: true,
            completedByEmail: true,
          },
        });
        if (!existing) throw e;
        if (
          existing.personExternalId !== input.personExternalId ||
          existing.opportunityType !== input.opportunityType ||
          existing.assessmentDate.getTime() !==
            input.assessmentDate.getTime() ||
          existing.calculatedLevel !== input.calculatedLevel ||
          existing.actualLevel !== input.actualLevel ||
          existing.totalScore !== totalScore ||
          existing.formSchemaVersion !== input.formSchemaVersion ||
          !isEqual(existing.formData, validated.formData) ||
          existing.completedByEmail !== completedByEmail
        ) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "This idempotency key was already used for another form",
          });
        }
        id = existing.id;
      }

      logClassificationAccess({
        action: "complete",
        stateCode: ctx.stateCode,
        actorEmail: completedByEmail,
        formIds: [id],
      });
      return { id };
    }),
});
