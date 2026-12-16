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

import { TRPCClientError } from "@trpc/client";

import { usAzConfig } from "../config/usAz";
import type { UsAzFormValues } from "../config/usAz/schema";
import { buildUsAzRequest } from "../config/usAz/usAzWriteback";
import { runOmsWrite } from "./runOmsWrite";

jest.mock("../config/usAz/UsAzForm", () => ({ UsAzForm: () => null }));

const meetingId = "meeting-1";
const meetingStartedAt = new Date(2026, 10, 12, 10, 0, 0);
const values: UsAzFormValues = {
  contactCodes: ["Office"],
  noteType: "Office Visit",
};
const startOutput = {
  caseNote: "Met at the office.",
  personType: "client" as const,
  person: {
    stableExternalId: { id: "stable-1", type: "US_AZ_PERSON_ID" },
    displayExternalId: { id: "A123456", type: null },
  },
  staffExternalId: "STAFF-42",
};

function conflictError() {
  return new TRPCClientError("Already being written", {
    result: { error: { data: { code: "CONFLICT" } } },
  } as never);
}

function setup() {
  const start = jest.fn().mockResolvedValue(startOutput);
  const send = jest.fn().mockResolvedValue(undefined);
  const report = jest.fn().mockResolvedValue(undefined);
  const run = (formValues: UsAzFormValues = values) =>
    runOmsWrite({
      values: formValues,
      config: usAzConfig,
      meetingId,
      meetingStartedAt,
      start,
      send,
      report,
    });
  return { start, send, report, run };
}

describe("runOmsWrite", () => {
  test("starts, sends the state's request, and reports success", async () => {
    const { start, send, report, run } = setup();

    await expect(run()).resolves.toEqual({ ok: true });

    expect(start).toHaveBeenCalledWith(values);
    expect(send).toHaveBeenCalledWith(
      buildUsAzRequest({ ...startOutput, meetingId, meetingStartedAt }, values),
    );
    expect(report).toHaveBeenCalledWith({
      status: "SUCCESS",
      completedAt: expect.any(Date),
    });
  });

  test("stops after a failed start without sending or reporting", async () => {
    const { start, send, report, run } = setup();
    start.mockRejectedValue(new Error("No OMS staff ID"));

    await expect(run()).resolves.toEqual({
      ok: false,
      error: { kind: "start", message: "No OMS staff ID" },
    });
    expect(send).not.toHaveBeenCalled();
    expect(report).not.toHaveBeenCalled();
  });

  test("tells a conflict apart from other start failures", async () => {
    const { start, send, run } = setup();
    start.mockRejectedValue(conflictError());

    await expect(run()).resolves.toEqual({
      ok: false,
      error: { kind: "conflict" },
    });
    expect(send).not.toHaveBeenCalled();
  });

  test("reports a failed send and returns its message", async () => {
    const { send, report, run } = setup();
    send.mockRejectedValue(new Error("ACIS rejected it"));

    await expect(run()).resolves.toEqual({
      ok: false,
      error: { kind: "send", message: "ACIS rejected it" },
    });
    expect(report).toHaveBeenCalledWith({
      status: "FAILURE",
      completedAt: expect.any(Date),
    });
  });

  test("reports a request that can't be built as a failed send", async () => {
    const { send, report, run } = setup();

    const result = await run({ contactCodes: ["Office"], noteType: null });

    expect(send).not.toHaveBeenCalled();
    expect(report).toHaveBeenCalledWith({
      status: "FAILURE",
      completedAt: expect.any(Date),
    });
    expect(result).toEqual({
      ok: false,
      error: {
        kind: "send",
        message: "A US_AZ contact note needs a note type",
      },
    });
  });

  test("says the note was written when only the report fails", async () => {
    const { report, run } = setup();
    report.mockRejectedValue(new Error("Network error"));

    await expect(run()).resolves.toEqual({
      ok: false,
      error: { kind: "report", written: true, message: "Network error" },
    });
  });

  test("says the note wasn't written when the send and the report fail", async () => {
    const { send, report, run } = setup();
    send.mockRejectedValue(new Error("ACIS rejected it"));
    report.mockRejectedValue(new Error("Network error"));

    await expect(run()).resolves.toEqual({
      ok: false,
      error: { kind: "report", written: false, message: "Network error" },
    });
  });
});
