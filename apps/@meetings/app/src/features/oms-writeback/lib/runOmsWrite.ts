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

import { extractError } from "~@meetings/app/shared/lib/errors";

import type { OmsContactNoteRequest, WritebackClient } from "../api/types";
import type {
  OmsFormValues,
  OmsWritebackStateConfig,
  StartOmsWriteOutput,
} from "../model/types";
import { isConflictError } from "./isConflictError";

export type OmsWriteError =
  // Nothing was claimed or sent, so trying again is safe.
  | { kind: "start"; message: string }
  // The note is already being written or has been written.
  | { kind: "conflict" }
  // The OMS refused the note and the failure was recorded.
  | { kind: "send"; message: string }
  // The result couldn't be recorded. `written` says whether the OMS took the note.
  | { kind: "report"; written: boolean; message: string };

export type OmsWriteResult = { ok: true } | { ok: false; error: OmsWriteError };

export type OmsReport = {
  status: "SUCCESS" | "FAILURE";
  completedAt: Date;
};

type Claimed =
  | { ok: true; ctx: StartOmsWriteOutput }
  | { ok: false; error: OmsWriteError };

type Sent = { ok: true } | { ok: false; message: string };

async function claim(
  start: (values: OmsFormValues) => Promise<StartOmsWriteOutput>,
  values: OmsFormValues,
): Promise<Claimed> {
  try {
    return { ok: true, ctx: await start(values) };
  } catch (error) {
    return {
      ok: false,
      error: isConflictError(error)
        ? { kind: "conflict" }
        : { kind: "start", message: extractError(error) },
    };
  }
}

async function sendToOms(
  send: WritebackClient["postContactNote"],
  buildRequest: () => OmsContactNoteRequest,
): Promise<Sent> {
  try {
    await send(buildRequest());
    return { ok: true };
  } catch (error) {
    return { ok: false, message: extractError(error) };
  }
}

async function recordResult(
  report: (result: OmsReport) => Promise<unknown>,
  sent: Sent,
): Promise<OmsWriteResult> {
  try {
    await report({
      status: sent.ok ? "SUCCESS" : "FAILURE",
      completedAt: new Date(),
    });
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: { kind: "report", written: sent.ok, message: extractError(error) },
    };
  }
}

export async function runOmsWrite({
  values,
  config,
  meetingId,
  meetingStartedAt,
  start,
  send,
  report,
}: {
  values: OmsFormValues;
  config: OmsWritebackStateConfig;
  meetingId: string;
  meetingStartedAt: Date;
  start: (values: OmsFormValues) => Promise<StartOmsWriteOutput>;
  send: WritebackClient["postContactNote"];
  report: (result: OmsReport) => Promise<unknown>;
}): Promise<OmsWriteResult> {
  const claimed = await claim(start, values);
  if (!claimed.ok) return claimed;

  const sent = await sendToOms(send, () =>
    config.buildRequest(
      { ...claimed.ctx, meetingId, meetingStartedAt },
      values,
    ),
  );

  const reported = await recordResult(report, sent);
  if (!reported.ok) return reported;

  return sent.ok
    ? { ok: true }
    : { ok: false, error: { kind: "send", message: sent.message } };
}
