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

import {
  type CalendarPrismaClient,
  getPrismaClient,
} from "~@modules/Calendar/prisma";
import type {
  CalendarEntryType,
  CalendarRules,
} from "~@modules/Calendar/rules";
import { getModuleProcedures } from "~@modules-server/trpc-base";
import { resolveHasRouteAccess } from "~@modules-server/trpc-base";
import { protectedModuleRouteMiddleware } from "~@modules-server/trpc-base/middleware";

import { auditCalendarAuthDenial } from "./audit";
import {
  CalendarNotFoundError,
  CalendarWithConfig,
  findCalendarByCode,
} from "./db/calendar";
import { cacheControl } from "./middleware";

const { publicProcedure: basePublicProcedure } =
  getModuleProcedures("Calendar");

/**
 * A calendar a state's API is fixed to: the state whose Calendar database
 * holds it, the Calendar row's code, and the rules its state's code gives the
 * engine. Each state's procedures build on one, so no request
 * names a state or a calendar.
 */
export interface FixedCalendar<Code extends string = string> {
  stateCode: string;
  code: string;
  rules: CalendarRules<Code>;
}

/** A CalendarEntryKind row with its entry type's behaviour from the rules. */
export type CalendarKind<Code extends string = string> = Omit<
  CalendarWithConfig["kinds"][number],
  "code"
> &
  CalendarEntryType<Code>;

/**
 * The calendar a handler works on: the row's id and identity, its rules and
 * settings, and its kinds with their behaviour, in sortOrder. Handlers scope
 * every query to its id.
 */
export interface ResolvedCalendar<Code extends string = string> {
  id: string;
  stateCode: string;
  code: string;
  name: string;
  rules: CalendarRules<Code>;
  kinds: CalendarKind<Code>[];
}

const CALENDAR_NOT_FOUND = "Calendar not found";

/**
 * Loads the fixed calendar's row and gives each kind row its entry type.
 * INTERNAL_SERVER_ERROR when the row is missing, because the seed hasn't run,
 * or when a kind row has no entry type in the rules, because then the code and
 * the data disagree. Neither is something the caller can fix.
 */
async function resolveCalendar<Code extends string>(
  prisma: CalendarPrismaClient,
  fixed: FixedCalendar<Code>,
): Promise<ResolvedCalendar<Code>> {
  let row: CalendarWithConfig;
  try {
    row = await findCalendarByCode(prisma, fixed.code);
  } catch (e) {
    if (e instanceof CalendarNotFoundError) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: CALENDAR_NOT_FOUND,
      });
    }
    throw e;
  }
  const entryTypes = new Map<string, CalendarEntryType<Code>>(
    fixed.rules.entryTypes.map((type) => [type.code, type]),
  );
  const kinds = row.kinds.map((kind) => {
    const type = entryTypes.get(kind.code);
    if (!type) {
      // The kind's code only: the row holds no person data.
      console.error("Calendar kind has no entry type", {
        calendarId: row.id,
        kindCode: kind.code,
      });
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Calendar settings are invalid",
      });
    }
    return { ...kind, ...type };
  });
  return {
    id: row.id,
    stateCode: fixed.stateCode,
    code: row.code,
    name: row.name,
    rules: fixed.rules,
    kinds,
  };
}

/**
 * Writes an audit entry, with the route's state, for every call the steps
 * after it deny with FORBIDDEN or UNAUTHORIZED (see auditCalendarAuthDenial).
 * It builds on the Calendar module's public procedure, which carries the
 * module's registry metadata, so the registry's middleware can run after it.
 */
function auditedProcedure(stateCode: string) {
  return basePublicProcedure.use(async ({ ctx, path, next }) => {
    const result = await next();
    if (!result.ok) {
      auditCalendarAuthDenial({
        path,
        stateCode,
        email: ctx.isAuth0Authorized ? ctx.user?.email : undefined,
        error: result.error,
      });
    }
    return result;
  });
}

/**
 * A signed-in staff user who may act in the given state, which comes from the
 * route the procedure serves. It runs the same middleware as the Calendar
 * module's protected procedure from getModuleProcedures, which reads the
 * TenantId header into ctx.tenantId and applies the module registry's tenant
 * and feature-variant gating, with the audit step in front of it. The header
 * must also name the given state, so a Recidiviz user acting in another state
 * is refused too. ctx.stateCode is the given state. Every denial, the
 * registry's included, writes an audit entry.
 *
 * It applies protectedModuleRouteMiddleware itself rather than building on
 * protectedProcedure, because the audit step must run before the registry's
 * checks to record a call with no valid token or another tenant.
 */
export function calendarAuthedProcedure(stateCode: string) {
  return auditedProcedure(stateCode)
    .use(protectedModuleRouteMiddleware)
    .use(async ({ ctx, next }) => {
      if (ctx.tenantId !== stateCode) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: `This calendar belongs to ${stateCode}`,
        });
      }
      return next({ ctx: { stateCode } });
    });
}

/**
 * Builds the editor procedure for one fixed calendar. The caller must be
 * allowed in the calendar's state, which calendarAuthedProcedure checks, and
 * have the editor route from the calendar's settings, unless they're a
 * Recidiviz user. Both checks run before any query; only then does it open
 * the calendar's own state's Calendar database. ctx.prisma is that database's
 * client and ctx.calendar the resolved calendar.
 */
export function createCalendarEditorProcedure<Code extends string>(
  fixed: FixedCalendar<Code>,
) {
  return calendarAuthedProcedure(fixed.stateCode).use(async ({ ctx, next }) => {
    if (
      !ctx.user.isRecidivizUser &&
      !resolveHasRouteAccess(ctx.user.routes, fixed.rules.settings.editorRoute)
    ) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Calendar access required",
      });
    }
    const prisma = getPrismaClient(fixed.stateCode);
    const calendar = await resolveCalendar(prisma, fixed);
    return next({ ctx: { prisma, calendar } });
  });
}

/**
 * What every public procedure shares. cacheControl marks a successful read
 * cacheable for 30 seconds and sends "no-store" on every rejected call. 30
 * seconds is short enough that a publish or an Edit month reaches readers
 * within half a minute.
 */
const publicProcedure = basePublicProcedure.concat(
  cacheControl({ maxAgeS: 30 }),
);

/**
 * Builds the anonymous public read procedure for one fixed calendar. It reads
 * no token and no TenantId header and gives handlers no user, so a result
 * never depends on who asks. Mutations fail with METHOD_NOT_SUPPORTED. It
 * builds on publicProcedure, so every call gets its Cache-Control.
 */
export function createCalendarPublicProcedure<Code extends string>(
  fixed: FixedCalendar<Code>,
) {
  return publicProcedure.use(async ({ type, next }) => {
    if (type !== "query") {
      throw new TRPCError({ code: "METHOD_NOT_SUPPORTED" });
    }
    const prisma = getPrismaClient(fixed.stateCode);
    const calendar = await resolveCalendar(prisma, fixed);
    return next({
      ctx: { prisma, calendar, user: undefined, isAuth0Authorized: false },
    });
  });
}
