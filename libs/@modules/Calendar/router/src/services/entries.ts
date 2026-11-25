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
import assertNever from "assert-never";

import type { CalendarPrismaClient, Prisma } from "~@modules/Calendar/prisma";
import {
  assertCancellable,
  assertEntryShape,
  entrySlotKey,
  InvalidEntryError,
  isDateInMonth,
  todayIn,
  weekdayOf,
} from "~@modules/Calendar/rules";

import {
  dateInPastError,
  dateOutsideMonthError,
  duplicateEntryError,
  entriesInSeveralMonthsError,
  entryNotCancellableError,
  entryNotDeletableError,
  entryNotFoundError,
  entryVersionConflictError,
  monthNotFoundError,
  weekdayNotAllowedError,
} from "../calendar.errors";
import { fromDbDate, toDbDate } from "../db/dates";
import { isPrismaErrorCode } from "../errors";
import type { ResolvedCalendar } from "../procedures";
import type {
  DeleteEntriesResult,
  EntriesMutationResult,
  EntryDto,
  EntryMutationResult,
  MonthDetail,
} from "../types";
import {
  assertMonthIsDraft,
  classifyEntryMutationError,
  runMonthMutation,
} from "./entryMutations";
import { entryInclude, entryLabel, kindOf, kindsById } from "./helpers";
import { getMonth } from "./reads";

/**
 * The entry with entryId in the month runMonthMutation read back after the
 * write. That read shares the write's transaction, so a missing entry is a
 * bug. This throws rather than build the entry another way, though the write
 * has already committed by then.
 */
function entryInMonth<Kind extends string>(
  month: MonthDetail<Kind>,
  entryId: string,
): EntryDto<Kind> {
  const entry = month.entries.find(({ id }) => id === entryId);
  if (!entry) {
    throw new Error(
      `Entry ${entryId} is missing from the month it was written to`,
    );
  }
  return entry;
}

/** The "YYYY-MM-" prefix every date in the month starts with. */
function monthDatePrefix(month: { year: number; month: number }): string {
  return `${month.year}-${String(month.month).padStart(2, "0")}-`;
}

/**
 * Throws BAD_REQUEST when date is before today in the calendar's timezone, so
 * editors can't add or move entries onto a day that has passed. Today stays
 * open. "YYYY-MM-DD" strings sort in date order, so they compare directly.
 */
function assertNotInPast(
  calendar: Pick<ResolvedCalendar, "rules">,
  date: string,
): void {
  if (date < todayIn(calendar.rules.settings.timezone)) {
    throw dateInPastError(date);
  }
}

/**
 * The month as it is now, for a move or cancel that changes nothing and so
 * never reaches runMonthMutation, which reads the month after a write.
 */
async function readUnchangedMonth<Kind extends string>(
  prisma: CalendarPrismaClient,
  calendar: ResolvedCalendar<Kind>,
  month: { year: number; month: number },
): Promise<MonthDetail<Kind>> {
  const current = await getMonth(prisma, calendar, month);
  if (!current) throw monthNotFoundError();
  return current;
}

/**
 * The entry with entryId in a month readUnchangedMonth read, for a move or
 * cancel that changed nothing. Another editor may have deleted it since the
 * service read it, which is NOT_FOUND like any missing entry.
 */
function unchangedEntryInMonth<Kind extends string>(
  month: MonthDetail<Kind>,
  entryId: string,
): EntryDto<Kind> {
  const entry = month.entries.find(({ id }) => id === entryId);
  if (!entry) throw entryNotFoundError();
  return entry;
}

/** The month fields an entry write reads. */
const entryMonthSelect = {
  select: { id: true, status: true, year: true, month: true, revision: true },
} as const;

/**
 * Loads entries with their kind, resource and month, by id, through the
 * caller's calendar. An id that is missing or in another calendar has no key
 * in the map, so another calendar's entry is NOT_FOUND like a missing one.
 */
async function findEntriesForWrite(
  prisma: CalendarPrismaClient,
  calendarId: string,
  entryIds: readonly string[],
) {
  const rows = await prisma.calendarEntry.findMany({
    where: { id: { in: [...entryIds] }, month: { calendarId } },
    include: { ...entryInclude, month: entryMonthSelect },
  });
  return new Map(rows.map((row) => [row.id, row]));
}

/** An entry a list write targets, with the version the editor saw. */
interface EntryVersion {
  entryId: string;
  expectedVersion: number;
}

/**
 * Loads the entries a list write targets, in input order, each with its
 * expectedVersion, and the one month they're in. A missing entry is
 * NOT_FOUND, and entries in several months are BAD_REQUEST. The caller then
 * checks the month's status and the entries' kinds and versions.
 */
async function findEntriesInOneMonth(
  prisma: CalendarPrismaClient,
  calendarId: string,
  input: readonly EntryVersion[],
) {
  const found = await findEntriesForWrite(
    prisma,
    calendarId,
    input.map(({ entryId }) => entryId),
  );
  const targets = input.map(({ entryId, expectedVersion }) => {
    const entry = found.get(entryId);
    if (!entry) throw entryNotFoundError();
    return { entry, expectedVersion };
  });
  const { month } = targets[0].entry;
  if (targets.some(({ entry }) => entry.month.id !== month.id)) {
    throw entriesInSeveralMonthsError();
  }
  return { targets, month };
}

/** Throws CONFLICT when any entry's version isn't the one the editor saw. */
function assertVersions(
  targets: readonly { entry: { version: number }; expectedVersion: number }[],
): void {
  if (
    targets.some(
      ({ entry, expectedVersion }) => entry.version !== expectedVersion,
    )
  ) {
    throw entryVersionConflictError();
  }
}

/**
 * Inside a list write's transaction, throws NOT_FOUND when another editor
 * has deleted one of the entries the write leaves as they are, so the write
 * rolls back. The month row is locked by then, so none can go before the
 * month is read.
 */
async function assertEntriesRemain(
  tx: Prisma.TransactionClient,
  monthId: string,
  ids: readonly string[],
): Promise<void> {
  if (ids.length === 0) return;
  const remaining = await tx.calendarEntry.count({
    where: { id: { in: [...ids] }, monthId },
  });
  if (remaining !== ids.length) throw entryNotFoundError();
}

/**
 * The entry classifyEntryMutationError names after a list write failed: one
 * that another editor deleted, so NOT_FOUND, or else the first one written,
 * which is still there with a new version, so CONFLICT.
 */
async function failedEntryId(
  prisma: CalendarPrismaClient,
  calendarId: string,
  e: unknown,
  ids: readonly string[],
): Promise<string> {
  const remaining = isPrismaErrorCode(e, "P2025")
    ? await findEntriesForWrite(prisma, calendarId, ids)
    : null;
  return ids.find((id) => remaining && !remaining.has(id)) ?? ids[0];
}

/**
 * Returns the label of the first moving entry whose slot newDate already has
 * or that shares a slot with another moving entry, or null when every entry
 * fits. A day holds one entry per slot.
 */
async function findSlotClash(
  prisma: CalendarPrismaClient,
  monthId: string,
  newDate: string,
  moving: {
    entry: Parameters<typeof entryLabel>[0] & { id: string; slotKey: string };
  }[],
): Promise<string | null> {
  const ids = moving.map(({ entry }) => entry.id);
  const taken = new Set(
    (
      await prisma.calendarEntry.findMany({
        where: {
          monthId,
          date: toDbDate(newDate),
          id: { notIn: ids },
          slotKey: { in: moving.map(({ entry }) => entry.slotKey) },
        },
        select: { slotKey: true },
      })
    ).map(({ slotKey }) => slotKey),
  );
  for (const { entry } of moving) {
    if (taken.has(entry.slotKey)) return entryLabel(entry);
    taken.add(entry.slotKey);
  }
  return null;
}

/**
 * Maps a failed assertEntryShape or entrySlotKey to a tRPC error. A kind or
 * resource from another calendar is NOT_FOUND, like any other id outside the
 * caller's calendar. An invalid kind or resource code is INTERNAL_SERVER_ERROR,
 * not BAD_REQUEST, because the codes come from the calendar's stored
 * configuration rather than the caller's input. Every other reason is a bad
 * request. A new reason fails typecheck until it has a case here.
 */
function invalidEntryToTrpc(
  e: InvalidEntryError,
  kindLabel: string,
  label: string,
): TRPCError {
  switch (e.reason) {
    case "CALENDAR_MISMATCH":
      return new TRPCError({
        code: "NOT_FOUND",
        message: "That kind or location doesn't exist.",
      });
    case "RESOURCE_REQUIRED":
      return new TRPCError({
        code: "BAD_REQUEST",
        message: `Pick a location for ${kindLabel}.`,
      });
    case "RESOURCE_NOT_ALLOWED":
      return new TRPCError({
        code: "BAD_REQUEST",
        message: `${kindLabel} doesn't take a location.`,
      });
    case "INACTIVE_RESOURCE":
      return new TRPCError({
        code: "BAD_REQUEST",
        message: `${label} is no longer an active location.`,
      });
    case "INVALID_CODE":
      return new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: e.message,
        cause: e,
      });
    case "NOT_CANCELLABLE":
      return new TRPCError({
        code: "BAD_REQUEST",
        message: e.message,
        cause: e,
      });
  }
  return assertNever(e.reason);
}

export interface AddEntryInput<Kind extends string = string> {
  monthId: string;
  date: string;
  kindCode: Kind;
  resourceId: string | null;
}

/**
 * Adds a MANUAL entry to a DRAFT month, on today or a later day in the
 * calendar's timezone and on one of the weekdays the calendar's settings
 * allow. Holidays never block it; the returned entry carries holidayName. It
 * copies startTime and endTime from the slot's current pattern, or leaves
 * them null without one. A PUBLISHED month is locked, so the add is
 * PRECONDITION_FAILED until an editor clicks Edit month. It returns the
 * month after the add along with the new entry.
 */
export async function addEntry<Kind extends string>(
  prisma: CalendarPrismaClient,
  calendar: ResolvedCalendar<Kind>,
  email: string,
  input: AddEntryInput<Kind>,
): Promise<EntryMutationResult<Kind>> {
  const calendarId = calendar.id;
  const month = await prisma.calendarMonth.findFirst({
    where: { id: input.monthId, calendarId },
  });
  if (!month) throw monthNotFoundError();
  assertMonthIsDraft(month);
  if (!isDateInMonth(input.date, month)) {
    throw dateOutsideMonthError(month.year, month.month);
  }
  assertNotInPast(calendar, input.date);
  if (
    !calendar.rules.settings.allowedWeekdays.includes(weekdayOf(input.date))
  ) {
    throw weekdayNotAllowedError(input.date);
  }

  const kind = calendar.kinds.find((k) => k.code === input.kindCode);
  if (!kind) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "That kind doesn't exist.",
    });
  }
  const resource =
    input.resourceId === null
      ? null
      : await prisma.calendarResource.findFirst({
          where: { id: input.resourceId, calendarId },
        });
  if (input.resourceId !== null && !resource) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "That location doesn't exist.",
    });
  }
  const label = entryLabel({ kind, resource });
  let slotKey: string;
  try {
    assertEntryShape({ calendarId, kind, resource, isNew: true });
    slotKey = entrySlotKey({
      kindCode: kind.code,
      resourceCode: resource?.code ?? null,
    });
  } catch (e) {
    if (e instanceof InvalidEntryError) {
      throw invalidEntryToTrpc(e, kind.label, label);
    }
    throw e;
  }

  const pattern = await prisma.calendarEntryPattern.findFirst({
    where: { calendarId, slotKey },
    orderBy: { version: "desc" },
    select: { startTime: true, endTime: true },
  });

  try {
    const {
      result: entry,
      monthRevision,
      month: updatedMonth,
    } = await runMonthMutation(
      prisma,
      { calendar, monthId: month.id, email },
      (tx) =>
        tx.calendarEntry.create({
          data: {
            calendarId,
            monthId: month.id,
            date: toDbDate(input.date),
            kindId: kind.id,
            resourceId: resource?.id ?? null,
            slotKey,
            startTime: pattern?.startTime ?? null,
            endTime: pattern?.endTime ?? null,
            source: "MANUAL",
            version: 1,
            createdByEmail: email,
            updatedByEmail: email,
          },
          include: entryInclude,
        }),
    );
    return {
      entry: entryInMonth(updatedMonth, entry.id),
      monthRevision,
      month: updatedMonth,
    };
  } catch (e) {
    return classifyEntryMutationError(prisma, e, {
      calendarId,
      monthId: month.id,
      duplicate: { label, date: input.date },
    });
  }
}

/**
 * Hard-deletes one entry, or several the editor selected, from a DRAFT month,
 * in one transaction with one revision bump: every entry is deleted or none
 * is. The entries must be in one month, each expectedVersion must be its
 * entry's version, and each entry's type must be deletable; an entry whose
 * type isn't can only be cancelled. The first entry that fails a check names
 * the error. A PUBLISHED month is locked, so the delete is
 * PRECONDITION_FAILED until an editor clicks Edit month. It returns the
 * entries' month after the delete.
 */
export async function deleteEntries<Kind extends string>(
  prisma: CalendarPrismaClient,
  calendar: ResolvedCalendar<Kind>,
  email: string,
  input: { entries: readonly EntryVersion[] },
): Promise<DeleteEntriesResult<Kind>> {
  const calendarId = calendar.id;
  const kinds = kindsById(calendar.kinds);
  const { targets, month } = await findEntriesInOneMonth(
    prisma,
    calendarId,
    input.entries,
  );
  assertMonthIsDraft(month);
  for (const { entry } of targets) {
    const kind = kindOf(kinds, entry.kindId);
    if (!kind.deletable) {
      throw entryNotDeletableError(
        entryLabel({ kind, resource: entry.resource }),
      );
    }
  }
  assertVersions(targets);

  const ids = targets.map(({ entry }) => entry.id);
  try {
    const { monthRevision, month: updatedMonth } = await runMonthMutation(
      prisma,
      { calendar, monthId: month.id, email },
      (tx) =>
        // Prisma runs a transaction's queries one after another on its
        // connection, so these deletes don't race each other.
        Promise.all(
          targets.map(({ entry, expectedVersion }) =>
            tx.calendarEntry.delete({
              where: {
                id: entry.id,
                monthId: month.id,
                version: expectedVersion,
              },
            }),
          ),
        ),
    );
    return { deletedEntryIds: ids, monthRevision, month: updatedMonth };
  } catch (e) {
    return classifyEntryMutationError(prisma, e, {
      calendarId,
      monthId: month.id,
      entryId: await failedEntryId(prisma, calendarId, e, ids),
    });
  }
}

/**
 * Moves one entry, or several the editor selected, to newDate in their month,
 * in one transaction: every entry moves or none does. Each
 * expectedVersion must be its entry's version. Everything but the date
 * stays as it was, including source and cancellation. newDate must be today
 * or a later day in the calendar's timezone, and one of the weekdays the
 * calendar's settings allow. Holidays never block a move; the returned
 * entries carry holidayName. Entries already on newDate are returned
 * unchanged, and a move that changes nothing writes nothing. The month must
 * be DRAFT: a move in a PUBLISHED month is PRECONDITION_FAILED, even one
 * that would change nothing. It returns the month after the move, or as it
 * is when nothing moved.
 */
export async function moveEntries<Kind extends string>(
  prisma: CalendarPrismaClient,
  calendar: ResolvedCalendar<Kind>,
  email: string,
  input: { entries: readonly EntryVersion[]; newDate: string },
): Promise<EntriesMutationResult<Kind>> {
  const calendarId = calendar.id;
  const { newDate } = input;
  const { targets: entries, month } = await findEntriesInOneMonth(
    prisma,
    calendarId,
    input.entries,
  );
  assertMonthIsDraft(month);
  assertVersions(entries);
  if (!newDate.startsWith(monthDatePrefix(month))) {
    throw dateOutsideMonthError(month.year, month.month);
  }
  const toMove = entries
    .map(({ entry }) => entry)
    .filter((entry) => fromDbDate(entry.date) !== newDate);
  if (toMove.length === 0) {
    const current = await readUnchangedMonth(prisma, calendar, month);
    return {
      entries: entries.map(({ entry }) =>
        unchangedEntryInMonth(current, entry.id),
      ),
      monthRevision: current.revision,
      month: current,
    };
  }
  // Checked before anything is written, so a multi-entry move to a past or
  // disallowed day moves none of them. A move that changes nothing returns
  // above, so entries already on such a day aren't refused.
  assertNotInPast(calendar, newDate);
  if (!calendar.rules.settings.allowedWeekdays.includes(weekdayOf(newDate))) {
    throw weekdayNotAllowedError(newDate);
  }
  // Checked before the write so the message names the entry that clashes; the
  // unique key on (month, date, slot) still guards a concurrent add.
  const clash = await findSlotClash(prisma, month.id, newDate, entries);
  if (clash) throw duplicateEntryError(clash, newDate);
  const stayingIds = entries
    .map(({ entry }) => entry.id)
    .filter((id) => !toMove.some((entry) => entry.id === id));

  try {
    const { monthRevision, month: updatedMonth } = await runMonthMutation(
      prisma,
      { calendar, monthId: month.id, email },
      async (tx) => {
        // Prisma runs a transaction's queries one after another on its
        // connection, so these updates don't race each other.
        await Promise.all(
          toMove.map((entry) =>
            tx.calendarEntry.update({
              where: {
                id: entry.id,
                monthId: month.id,
                version: entry.version,
              },
              data: {
                date: toDbDate(newDate),
                version: { increment: 1 },
                updatedByEmail: email,
              },
            }),
          ),
        );
        // Entries already on newDate aren't written, so check that another
        // editor hasn't deleted one since the read.
        await assertEntriesRemain(tx, month.id, stayingIds);
      },
    );
    return {
      entries: entries.map(({ entry }) => entryInMonth(updatedMonth, entry.id)),
      monthRevision,
      month: updatedMonth,
    };
  } catch (e) {
    // A concurrent write made the move fail. Name the entry it's about: the
    // one whose slot is now taken, or one that was deleted.
    const ids = toMove.map(({ id }) => id);
    const label = isPrismaErrorCode(e, "P2002")
      ? await findSlotClash(prisma, month.id, newDate, entries)
      : null;
    return classifyEntryMutationError(prisma, e, {
      calendarId,
      monthId: month.id,
      entryId: await failedEntryId(prisma, calendarId, e, ids),
      duplicate: { label: label ?? entryLabel(toMove[0]), date: newDate },
    });
  }
}

/**
 * Cancels (cancelled true) or uncancels one entry, or several the editor
 * selected, in one transaction with one revision bump: every entry changes
 * or none does. The entries must be in one month, each expectedVersion must
 * be its entry's version, and each entry's type must be cancellable. The
 * first entry that fails a check names the error. An entry already in the
 * requested state comes back unchanged with no write, and a call that
 * changes nothing writes nothing, so the call is safe to repeat; that's why
 * cancel and uncancel are two procedures, not a toggle. The month must be
 * DRAFT: either call on a PUBLISHED month is PRECONDITION_FAILED, even a
 * repeat that would change nothing. It returns the entries' month after the
 * write, or as it is when nothing changed.
 */
export async function setEntriesCancelled<Kind extends string>(
  prisma: CalendarPrismaClient,
  calendar: ResolvedCalendar<Kind>,
  email: string,
  input: { entries: readonly EntryVersion[] },
  cancelled: boolean,
): Promise<EntriesMutationResult<Kind>> {
  const calendarId = calendar.id;
  const kinds = kindsById(calendar.kinds);
  const { targets, month } = await findEntriesInOneMonth(
    prisma,
    calendarId,
    input.entries,
  );
  assertMonthIsDraft(month);
  // Uncancel checks the kind too, so both procedures refuse a kind that can't
  // be cancelled with the same error; only cancellable kinds are ever
  // cancelled.
  for (const { entry } of targets) {
    try {
      assertCancellable(kindOf(kinds, entry.kindId));
    } catch (e) {
      if (e instanceof InvalidEntryError) {
        throw entryNotCancellableError(entryLabel(entry));
      }
      throw e;
    }
  }
  assertVersions(targets);
  const toChange = targets.filter(
    ({ entry }) => (entry.cancelledAt !== null) !== cancelled,
  );
  if (toChange.length === 0) {
    const current = await readUnchangedMonth(prisma, calendar, month);
    return {
      entries: targets.map(({ entry }) =>
        unchangedEntryInMonth(current, entry.id),
      ),
      monthRevision: current.revision,
      month: current,
    };
  }
  const unchangedIds = targets
    .filter((target) => !toChange.includes(target))
    .map(({ entry }) => entry.id);

  const ids = toChange.map(({ entry }) => entry.id);
  try {
    const { monthRevision, month: updatedMonth } = await runMonthMutation(
      prisma,
      { calendar, monthId: month.id, email },
      async (tx) => {
        // Prisma runs a transaction's queries one after another on its
        // connection, so these updates don't race each other.
        await Promise.all(
          toChange.map(({ entry, expectedVersion }) =>
            tx.calendarEntry.update({
              where: {
                id: entry.id,
                monthId: month.id,
                version: expectedVersion,
              },
              data: {
                cancelledAt: cancelled ? new Date() : null,
                cancelledByEmail: cancelled ? email : null,
                version: { increment: 1 },
                updatedByEmail: email,
              },
            }),
          ),
        );
        // Entries already in the requested state aren't written, so check
        // that another editor hasn't deleted one since the read.
        await assertEntriesRemain(tx, month.id, unchangedIds);
      },
    );
    return {
      entries: targets.map(({ entry }) => entryInMonth(updatedMonth, entry.id)),
      monthRevision,
      month: updatedMonth,
    };
  } catch (e) {
    return classifyEntryMutationError(prisma, e, {
      calendarId,
      monthId: month.id,
      entryId: await failedEntryId(prisma, calendarId, e, ids),
    });
  }
}
