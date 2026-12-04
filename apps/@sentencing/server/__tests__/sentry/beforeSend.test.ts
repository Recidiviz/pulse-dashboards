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

import type { ErrorEvent } from "@sentry/node";
import { TRPCError } from "@trpc/server";
import { describe, expect, test } from "vitest";

import { beforeSend } from "~@sentencing/server/sentry/beforeSend";
import { SAR_LOCKED_ERROR_MESSAGE } from "~@sentencing/trpc/routes/sar/constants";

function eventForProcedure(procedurePath: string): ErrorEvent {
  return {
    type: undefined,
    contexts: { trpc: { procedure_path: procedurePath } },
  };
}

describe("beforeSend", () => {
  test("fingerprints FORBIDDEN errors by procedure path, not message", () => {
    const first = beforeSend(eventForProcedure("sar.deleteEmploymentHistory"), {
      originalException: new TRPCError({
        code: "FORBIDDEN",
        message:
          "You do not have access to edit this employment history record",
      }),
    });
    const reworded = beforeSend(
      eventForProcedure("sar.deleteEmploymentHistory"),
      {
        originalException: new TRPCError({
          code: "FORBIDDEN",
          message: "Not allowed",
        }),
      },
    );

    expect(first.fingerprint).toEqual([
      "trpc-forbidden",
      "sar.deleteEmploymentHistory",
    ]);
    expect(reworded.fingerprint).toEqual(first.fingerprint);
  });

  test("leaves the fingerprint alone for other error codes", () => {
    const event = beforeSend(eventForProcedure("sar.getSAR"), {
      originalException: new TRPCError({ code: "NOT_FOUND" }),
    });

    expect(event.fingerprint).toBeUndefined();
  });

  test("leaves the fingerprint alone when the event has no procedure path", () => {
    const event = beforeSend(
      { type: undefined },
      { originalException: new TRPCError({ code: "FORBIDDEN" }) },
    );

    expect(event.fingerprint).toBeUndefined();
  });

  test("downgrades a locked-SAR CONFLICT to a warning", () => {
    const event = beforeSend(eventForProcedure("sar.updateSAR"), {
      originalException: new TRPCError({
        code: "CONFLICT",
        message: SAR_LOCKED_ERROR_MESSAGE,
      }),
    });

    expect(event.level).toBe("warning");
    expect(event.fingerprint).toBeUndefined();
  });
});
