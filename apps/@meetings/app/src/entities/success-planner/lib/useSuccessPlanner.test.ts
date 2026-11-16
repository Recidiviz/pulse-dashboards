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

import * as Sentry from "@sentry/react-native";
import { renderHook } from "@testing-library/react-native";
import { addDays } from "date-fns";

import {
  COMPLETED_PLANNER,
  IN_PROGRESS_PLANNER,
  NOT_STARTED_PLANNER,
} from "../api/mockSuccessPlanner";
import {
  canResendSuccessPlanner,
  useSuccessPlanner,
} from "./useSuccessPlanner";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("@sentry/react-native", () => ({
  captureException: jest.fn(),
}));

jest.mock("./useIsSuccessPlannerVisible", () => ({
  useIsSuccessPlannerVisible: () => true,
}));

const mockGetCheckInUseQuery = jest.fn();
jest.mock("~@meetings/app/shared/api", () => ({
  jiiTrpc: {
    meetingsStaff: {
      usNe: {
        getCheckIn: {
          useQuery: (...args: unknown[]) => mockGetCheckInUseQuery(...args),
        },
      },
    },
  },
}));

describe("canResendSuccessPlanner", () => {
  const sentAt = COMPLETED_PLANNER.createdAt;

  test("a completed planner can't be resent until 90 days after it was sent", () => {
    expect(
      canResendSuccessPlanner(COMPLETED_PLANNER, addDays(sentAt, 89)),
    ).toBe(false);
  });

  test("a completed planner can be resent 90 days after it was sent", () => {
    expect(
      canResendSuccessPlanner(COMPLETED_PLANNER, addDays(sentAt, 90)),
    ).toBe(true);
  });

  test("an unfinished planner can never be resent", () => {
    const longAfter = addDays(sentAt, 365);
    expect(canResendSuccessPlanner(NOT_STARTED_PLANNER, longAfter)).toBe(false);
    expect(canResendSuccessPlanner(IN_PROGRESS_PLANNER, longAfter)).toBe(false);
  });
});

describe("useSuccessPlanner", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("returns the planner for a known version", () => {
    mockGetCheckInUseQuery.mockReturnValue({
      data: COMPLETED_PLANNER,
      isLoading: false,
      isError: false,
    });

    const { result } = renderHook(() => useSuccessPlanner("pseudo-1", true));

    expect(result.current.planner).toEqual(COMPLETED_PLANNER);
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  // A getCheckIn result persisted before the version field existed hydrates
  // without one, and rendering it would throw.
  test("hides and reports a check-in with no version", () => {
    const { version: _version, ...checkInWithoutVersion } = COMPLETED_PLANNER;
    mockGetCheckInUseQuery.mockReturnValue({
      data: checkInWithoutVersion,
      isLoading: false,
      isError: false,
    });

    const { result } = renderHook(() => useSuccessPlanner("pseudo-1", true));

    expect(result.current.planner).toBeNull();
    expect(result.current.isError).toBe(true);
    expect(Sentry.captureException).toHaveBeenCalledTimes(1);
  });
});
