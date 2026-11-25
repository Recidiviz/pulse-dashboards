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

import { useQuery } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";

import { calendarApiError, monthDetail } from "../../fixtures";
import {
  createFakeCalendarTrpc,
  createFakeHost,
  FakeCalendarProcedures,
  renderWithHost,
} from "../../testing";
import type { CalendarErrorCode } from "../errors";
import { useMonthQueryOptions } from "../queries";

const NOVEMBER = { year: 2026, month: 11 };

function setup(procedures: FakeCalendarProcedures) {
  const calendarTrpc = createFakeCalendarTrpc({ procedures });
  const reportError = vi.fn<(error: unknown) => void>();
  const host = createFakeHost({ calendarTrpc, reportError });
  const { queryClient, querier } = calendarTrpc;
  const monthOptions = querier.admin.months.get.queryOptions(NOVEMBER);
  return { host, reportError, queryClient, monthOptions };
}

function MonthStatus({ label }: { label: string }) {
  const { status } = useQuery(useMonthQueryOptions(NOVEMBER));
  return (
    <p>
      {label}: {status}
    </p>
  );
}

describe("ParoleBoardHostProvider's query error reporting", () => {
  test("reports a failed query once, however many components read it", async () => {
    const error = calendarApiError(
      "INTERNAL_SERVER_ERROR",
      "Calendar settings are invalid",
    );
    const { host, reportError } = setup({
      "admin.months.get": () => {
        throw error;
      },
    });

    renderWithHost(
      <>
        <MonthStatus label="Header" />
        <MonthStatus label="Grid" />
      </>,
      { host },
    );

    expect(await screen.findByText("Header: error")).toBeInTheDocument();
    expect(screen.getByText("Grid: error")).toBeInTheDocument();
    expect(reportError).toHaveBeenCalledTimes(1);
    expect(reportError).toHaveBeenCalledWith(error);
  });

  test("reports a failure with no response, such as a network error", async () => {
    const { host, reportError, queryClient, monthOptions } = setup({
      "admin.months.get": () => {
        throw new Error("Failed to fetch");
      },
    });
    renderWithHost(<p>Calendar</p>, { host });

    await queryClient.prefetchQuery(monthOptions);

    expect(reportError).toHaveBeenCalledTimes(1);
    expect(reportError.mock.calls[0]?.[0]).toMatchObject({
      message: "Failed to fetch",
    });
  });

  test.each<CalendarErrorCode>([
    "NOT_FOUND",
    "CONFLICT",
    "PRECONDITION_FAILED",
  ])("doesn't report %s, which the server wrote for editors", async (code) => {
    const { host, reportError, queryClient, monthOptions } = setup({
      "admin.months.get": () => {
        throw calendarApiError(code, "This month changed since you opened it.");
      },
    });
    renderWithHost(<p>Calendar</p>, { host });

    await queryClient.prefetchQuery(monthOptions);

    expect(queryClient.getQueryState(monthOptions.queryKey)?.status).toBe(
      "error",
    );
    expect(reportError).not.toHaveBeenCalled();
  });

  test("reports a failed background refetch of a month already on screen", async () => {
    const error = calendarApiError("INTERNAL_SERVER_ERROR", "Database error");
    const get = vi
      .fn()
      .mockReturnValueOnce(monthDetail())
      .mockImplementationOnce(() => {
        throw error;
      });
    const { host, reportError, queryClient, monthOptions } = setup({
      "admin.months.get": get,
    });
    renderWithHost(<MonthStatus label="Grid" />, { host });
    expect(await screen.findByText("Grid: success")).toBeInTheDocument();

    await queryClient.refetchQueries({ queryKey: monthOptions.queryKey });

    await waitFor(() => expect(reportError).toHaveBeenCalledWith(error));
    expect(queryClient.getQueryData(monthOptions.queryKey)).toEqual(
      monthDetail(),
    );
  });

  test("doesn't report a cancelled fetch", async () => {
    const { host, reportError, queryClient, monthOptions } = setup({
      "admin.months.get": () => new Promise(() => undefined),
    });
    renderWithHost(<p>Calendar</p>, { host });

    void queryClient.prefetchQuery(monthOptions);
    await queryClient.cancelQueries(
      { queryKey: monthOptions.queryKey },
      { revert: false },
    );

    expect(queryClient.getQueryState(monthOptions.queryKey)?.status).toBe(
      "error",
    );
    expect(reportError).not.toHaveBeenCalled();
  });

  test("ignores queries outside the calendar's admin path", async () => {
    const { host, reportError, queryClient } = setup({});
    renderWithHost(<p>Calendar</p>, { host });

    await queryClient.prefetchQuery({
      queryKey: [["workflows", "clients"], { type: "query" }],
      queryFn: () => Promise.reject(new Error("Not a calendar query")),
    });

    expect(reportError).not.toHaveBeenCalled();
  });

  test("stops reporting once the provider unmounts", async () => {
    const { host, reportError, queryClient, monthOptions } = setup({
      "admin.months.get": () => {
        throw new Error("Failed to fetch");
      },
    });
    const { unmount } = renderWithHost(<p>Calendar</p>, { host });
    unmount();

    await queryClient.prefetchQuery(monthOptions);

    expect(reportError).not.toHaveBeenCalled();
  });
});
