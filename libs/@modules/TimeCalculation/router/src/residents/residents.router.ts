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

import { router } from "~@modules-server/trpc-base";

import { timeCalculationAccessProcedure } from "../procedures";
import { logResidentAccess, ResidentAccessAction } from "./audit";
import {
  getResidentInputSchema,
  RecordSchema,
  residentDetailResponseSchema,
  residentSearchInputSchema,
  ResidentSearchRequest,
  residentSearchResponseSchema,
} from "./residents.schema";
import type { ResidentRecord, ResidentSource } from "./residents.types";

/**
 * Returns response parsed with schema, which drops any field the schema
 * doesn't name. The resolvers parse here rather than with .output(), which
 * runs after them, so the access log never calls a response served when it
 * failed its schema.
 *
 * A response that fails is a server bug. The error names only the failing
 * fields, never their values, which may be a resident's data.
 */
function parseResponse<T>(schema: RecordSchema<T>, response: T): T {
  const result = schema.safeParse(response);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join("."));
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: `Output validation failed at ${fields.join(", ")}`,
    });
  }
  return result.data;
}

export type ResidentRouterOptions<
  TSortKey extends string,
  TSummary extends ResidentRecord,
  TDetail extends ResidentRecord,
> = {
  /** The state whose residents the router serves, such as "US_NV". */
  stateCode: string;
  /** The columns the state's list sorts by. */
  sortKeys: readonly [TSortKey, ...TSortKey[]];
  /** A row of the state's resident list. */
  summarySchema: RecordSchema<TSummary>;
  /** Everything the state's resident page shows. */
  detailSchema: RecordSchema<TDetail>;
  source: ResidentSource<TSortKey, TSummary, TDetail>;
};

/**
 * Returns the searchResidents and getResident procedures for one state's
 * residents. Every state's router checks access, input, and output the same
 * way and logs each read, refusal, and miss; only the records' shape and
 * source differ.
 *
 * A request whose TenantId header names another state is refused, so a
 * Recidiviz user acting in one state never reads another state's residents.
 * Responses are parsed with the state's schemas, which drop any field the
 * schemas don't name.
 */
export function createResidentRouter<
  TSortKey extends string,
  TSummary extends ResidentRecord,
  TDetail extends ResidentRecord,
>({
  stateCode,
  sortKeys,
  summarySchema,
  detailSchema,
  source,
}: ResidentRouterOptions<TSortKey, TSummary, TDetail>) {
  /** The access procedure for action, refusing and logging other states. */
  function sameStateProcedure(action: ResidentAccessAction) {
    return timeCalculationAccessProcedure.use(({ ctx, next }) => {
      if (ctx.tenantId !== stateCode) {
        logResidentAccess(ctx.req.log, {
          action,
          outcome: "denied",
          stateCode,
          requestedStateCode: ctx.tenantId,
          actorEmail: ctx.user.email,
          pseudonymizedIds: [],
        });
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "These residents belong to another state",
        });
      }
      return next();
    });
  }

  const searchResponseSchema = residentSearchResponseSchema(summarySchema);
  const detailResponseSchema = residentDetailResponseSchema(detailSchema);

  return router({
    /** One page of the residents matching a search, sorted. */
    searchResidents: sameStateProcedure("search")
      .input(residentSearchInputSchema(sortKeys))
      .query(async ({ ctx, input }) => {
        // The schema's inferred type can't be resolved for a generic TSortKey.
        const request = input as ResidentSearchRequest<TSortKey>;
        const response = parseResponse(
          searchResponseSchema,
          await source.searchResidents(request),
        );
        logResidentAccess(ctx.req.log, {
          action: "search",
          outcome: "served",
          stateCode,
          requestedStateCode: ctx.tenantId,
          actorEmail: ctx.user.email,
          pseudonymizedIds: response.residents.map((r) => r.pseudonymizedId),
        });
        return response;
      }),

    /** Everything the resident page shows for one resident. */
    getResident: sameStateProcedure("get")
      .input(getResidentInputSchema)
      .query(async ({ ctx, input }) => {
        const found = await source.getResident(input.pseudonymizedId);
        const response = found && parseResponse(detailResponseSchema, found);
        logResidentAccess(ctx.req.log, {
          action: "get",
          outcome: response ? "served" : "not_found",
          stateCode,
          requestedStateCode: ctx.tenantId,
          actorEmail: ctx.user.email,
          pseudonymizedIds: [input.pseudonymizedId],
        });
        if (!response) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "No resident with that ID exists in this state",
          });
        }
        return response;
      }),
  });
}
