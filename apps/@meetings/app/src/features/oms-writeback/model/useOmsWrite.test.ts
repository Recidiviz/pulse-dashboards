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

import { act, renderHook } from "@testing-library/react-native";

import type { WritebackClient } from "../api/types";
import { usAzConfig } from "../config/usAz";
import type { UsAzFormValues } from "../config/usAz/schema";
import { useOmsWrite } from "./useOmsWrite";

const mockStart = jest.fn();
const mockReport = jest.fn();
const mockInvalidate = jest.fn();

jest.mock("../config/usAz/UsAzForm", () => ({ UsAzForm: () => null }));

jest.mock("~@meetings/app/shared/api", () => ({
  trpc: {
    useUtils: () => ({
      v1: {
        meeting: { getDetails: { invalidate: mockInvalidate } },
        client: { getMeetings: { invalidate: mockInvalidate } },
        resident: { getMeetings: { invalidate: mockInvalidate } },
      },
    }),
    v1: {
      meeting: {
        startOmsWrite: { useMutation: () => ({ mutateAsync: mockStart }) },
        reportOmsWriteResult: {
          useMutation: () => ({ mutateAsync: mockReport }),
        },
      },
    },
  },
}));

const MEETING_ID = "meeting-1";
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

function renderUseOmsWrite(send: WritebackClient["postContactNote"]) {
  return renderHook(() =>
    useOmsWrite({
      meetingId: MEETING_ID,
      meetingStartedAt,
      config: usAzConfig,
      send,
    }),
  );
}

describe("useOmsWrite", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStart.mockResolvedValue(startOutput);
    mockReport.mockResolvedValue(undefined);
  });

  test("writes with the meeting's ID and refreshes the meeting", async () => {
    const { result } = renderUseOmsWrite(
      jest.fn().mockResolvedValue(undefined),
    );

    await act(() => result.current.write(values));

    expect(mockStart).toHaveBeenCalledWith({
      meetingId: MEETING_ID,
      submittedFields: values,
    });
    expect(mockReport).toHaveBeenCalledWith({
      meetingId: MEETING_ID,
      status: "SUCCESS",
      completedAt: expect.any(Date),
    });
    expect(mockInvalidate).toHaveBeenCalledWith({ meetingId: MEETING_ID });
    expect(result.current.status).toBe("succeeded");
    expect(result.current.error).toBeNull();
  });

  test("keeps the error and still refreshes the meeting when the write fails", async () => {
    mockStart.mockRejectedValue(new Error("Server error"));
    const { result } = renderUseOmsWrite(jest.fn());

    await act(() => result.current.write(values));

    expect(result.current.status).toBe("failed");
    expect(result.current.error).toEqual({
      kind: "start",
      message: "Server error",
    });
    expect(mockInvalidate).toHaveBeenCalledWith({ meetingId: MEETING_ID });
  });

  test("makes no calls when the form isn't valid", async () => {
    const send = jest.fn();
    const { result } = renderUseOmsWrite(send);

    await act(() =>
      result.current.write({ contactCodes: [], noteType: "Office Visit" }),
    );

    expect(mockStart).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
    expect(result.current.status).toBe("idle");
  });

  test("ignores a second write while one is in flight", async () => {
    let finishSend: () => void = () => undefined;
    const send = jest.fn(
      () => new Promise<void>((resolve) => (finishSend = resolve)),
    );
    const { result } = renderUseOmsWrite(send);

    let first: Promise<void> = Promise.resolve();
    await act(async () => {
      first = result.current.write(values);
    });
    expect(result.current.status).toBe("writing");

    await act(() => result.current.write(values));
    expect(mockStart).toHaveBeenCalledTimes(1);

    await act(async () => {
      finishSend();
      await first;
    });
    expect(result.current.status).toBe("succeeded");
  });

  test("reset clears a failure", async () => {
    mockStart.mockRejectedValue(new Error("Server error"));
    const { result } = renderUseOmsWrite(jest.fn());

    await act(() => result.current.write(values));
    act(() => result.current.reset());

    expect(result.current.status).toBe("idle");
    expect(result.current.error).toBeNull();
  });
});
