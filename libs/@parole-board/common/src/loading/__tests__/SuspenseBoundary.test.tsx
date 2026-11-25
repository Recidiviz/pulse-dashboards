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

import { useSuspenseQuery } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { calendarApiError } from "../../fixtures";
import {
  createFakeCalendarTrpc,
  createFakeHost,
  renderWithHost,
} from "../../testing";
import { SuspenseBoundary } from "../SuspenseBoundary";

function Months({ queryFn }: { queryFn: () => Promise<string[]> }) {
  const { data } = useSuspenseQuery({ queryKey: ["months"], queryFn });
  return <p>{data.join(", ")}</p>;
}

function Thrower({ fail }: { fail: boolean }) {
  if (fail) throw new Error("boom");
  return <p>Rendered</p>;
}

const fallback = <div data-testid="months-skeleton" />;

describe("SuspenseBoundary", () => {
  beforeEach(() => {
    // React logs every error a boundary catches.
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  test("shows the skeleton while the query loads, then the content", async () => {
    let resolve: (months: string[]) => void = () => undefined;
    const queryFn = () =>
      new Promise<string[]>((r) => {
        resolve = r;
      });

    renderWithHost(
      <SuspenseBoundary fallback={fallback}>
        <Months queryFn={queryFn} />
      </SuspenseBoundary>,
    );

    expect(screen.getByTestId("months-skeleton")).toBeInTheDocument();
    resolve(["2026-09"]);
    expect(await screen.findByText("2026-09")).toBeInTheDocument();
    expect(screen.queryByTestId("months-skeleton")).not.toBeInTheDocument();
  });

  test("shows the error when the query fails, and Try again refetches", async () => {
    const queryFn = vi
      .fn<() => Promise<string[]>>()
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce(["2026-10"]);

    renderWithHost(
      <SuspenseBoundary fallback={fallback} errorTitle="The month didn't load.">
        <Months queryFn={queryFn} />
      </SuspenseBoundary>,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The month didn't load.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("2026-10")).toBeInTheDocument();
    expect(queryFn).toHaveBeenCalledTimes(2);
  });

  test("reports the error it catches to the host", async () => {
    const error = new Error("Network error");
    const host = createFakeHost({ reportError: vi.fn() });

    renderWithHost(
      <SuspenseBoundary fallback={fallback}>
        <Months queryFn={() => Promise.reject(error)} />
      </SuspenseBoundary>,
      { host },
    );

    await screen.findByRole("alert");
    expect(host.reportError).toHaveBeenCalledWith(error);
  });

  test("reports a render error it catches to the host", async () => {
    const host = createFakeHost({ reportError: vi.fn() });

    renderWithHost(
      <SuspenseBoundary fallback={fallback}>
        <Thrower fail />
      </SuspenseBoundary>,
      { host },
    );

    await screen.findByRole("alert");
    expect(host.reportError).toHaveBeenCalledWith(
      expect.objectContaining({ message: "boom" }),
    );
  });

  function hostWithFailingMonth(error: Error) {
    const calendarTrpc = createFakeCalendarTrpc({
      procedures: {
        "admin.months.get": () => {
          throw error;
        },
      },
    });
    const host = createFakeHost({ calendarTrpc, reportError: vi.fn() });
    function Month() {
      const { data } = useSuspenseQuery(
        calendarTrpc.querier.admin.months.get.queryOptions({
          year: 2026,
          month: 11,
        }),
      );
      return <p>{data?.month}</p>;
    }
    return { host, Month };
  }

  test("leaves a failed calendar query to the provider, so it's reported once", async () => {
    const error = calendarApiError("INTERNAL_SERVER_ERROR", "Database error");
    const { host, Month } = hostWithFailingMonth(error);

    renderWithHost(
      <SuspenseBoundary fallback={fallback}>
        <Month />
      </SuspenseBoundary>,
      { host },
    );

    await screen.findByRole("alert");
    expect(host.reportError).toHaveBeenCalledTimes(1);
    expect(host.reportError).toHaveBeenCalledWith(error);
  });

  test("doesn't report a calendar query error the server wrote for editors", async () => {
    const { host, Month } = hostWithFailingMonth(
      calendarApiError("PRECONDITION_FAILED", "This month is published."),
    );

    renderWithHost(
      <SuspenseBoundary fallback={fallback}>
        <Month />
      </SuspenseBoundary>,
      { host },
    );

    await screen.findByRole("alert");
    expect(host.reportError).not.toHaveBeenCalled();
  });

  test("reports an API error from a query outside the calendar's admin path", async () => {
    const error = calendarApiError("INTERNAL_SERVER_ERROR", "Database error");
    const host = createFakeHost({ reportError: vi.fn() });

    renderWithHost(
      <SuspenseBoundary fallback={fallback}>
        <Months queryFn={() => Promise.reject(error)} />
      </SuspenseBoundary>,
      { host },
    );

    await screen.findByRole("alert");
    expect(host.reportError).toHaveBeenCalledTimes(1);
    expect(host.reportError).toHaveBeenCalledWith(error);
  });

  test("passes the caught error to renderError, which replaces LoadError", async () => {
    const error = new Error("Not allowed");
    const renderError = vi.fn((caught: unknown) =>
      caught === error ? <p>You don't have access.</p> : undefined,
    );

    renderWithHost(
      <SuspenseBoundary fallback={fallback} renderError={renderError}>
        <Months queryFn={() => Promise.reject(error)} />
      </SuspenseBoundary>,
    );

    expect(
      await screen.findByText("You don't have access."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(renderError).toHaveBeenCalledWith(error, expect.any(Function));
  });

  test("shows LoadError when renderError returns undefined", async () => {
    renderWithHost(
      <SuspenseBoundary
        fallback={fallback}
        errorTitle="The month didn't load."
        renderError={() => undefined}
      >
        <Months queryFn={() => Promise.reject(new Error("Network error"))} />
      </SuspenseBoundary>,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The month didn't load.",
    );
  });

  test("renderError's retry refetches", async () => {
    const queryFn = vi
      .fn<() => Promise<string[]>>()
      .mockRejectedValueOnce(new Error("Not allowed"))
      .mockResolvedValueOnce(["2026-10"]);

    renderWithHost(
      <SuspenseBoundary
        fallback={fallback}
        renderError={(_, retry) => (
          <button type="button" onClick={retry}>
            Check again
          </button>
        )}
      >
        <Months queryFn={queryFn} />
      </SuspenseBoundary>,
    );

    await userEvent.click(
      await screen.findByRole("button", { name: "Check again" }),
    );

    expect(await screen.findByText("2026-10")).toBeInTheDocument();
  });

  // These two render without renderWithHost, whose rerender would drop its
  // providers and remount the boundary.
  test("clears the error when a reset key changes", () => {
    const { rerender } = render(
      <SuspenseBoundary fallback={fallback} resetKeys={["/2026-09"]}>
        <Thrower fail />
      </SuspenseBoundary>,
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();

    rerender(
      <SuspenseBoundary fallback={fallback} resetKeys={["/2026-10"]}>
        <Thrower fail={false} />
      </SuspenseBoundary>,
    );

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText("Rendered")).toBeInTheDocument();
  });

  test("keeps the error while the reset keys stay the same", () => {
    const { rerender } = render(
      <SuspenseBoundary fallback={fallback} resetKeys={["/2026-09"]}>
        <Thrower fail />
      </SuspenseBoundary>,
    );

    rerender(
      <SuspenseBoundary fallback={fallback} resetKeys={["/2026-09"]}>
        <Thrower fail={false} />
      </SuspenseBoundary>,
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});
