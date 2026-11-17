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

import { ErrorBoundary } from "@sentry/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { Suspense } from "react";

import { useRootStore } from "~@jii/data";

import { useFactSheet } from "../useFactSheet";

vi.mock("~@jii/data", async (importOriginal) => ({
  ...(await importOriginal()),
  useRootStore: vi.fn(),
}));

const queryFn = vi.fn();
const queryOptions = vi.fn();

let queryClient: QueryClient;

beforeEach(() => {
  // No delay between retries, so the retry test doesn't wait
  queryClient = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  });
  queryOptions.mockImplementation(({ organizationId }) => ({
    queryKey: ["factSheet", organizationId],
    queryFn,
  }));

  vi.mocked(useRootStore).mockReturnValue({
    apiClient: {
      trpcQuerier: {
        resident: {
          resources: { getFactSheet: { queryOptions } },
        },
      },
    },
  } as unknown as ReturnType<typeof useRootStore>);
});

function renderFactSheetHook(resourceId: number) {
  return renderHook(() => useFactSheet(resourceId), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>
        <ErrorBoundary fallback={<p>error</p>}>
          <Suspense fallback={null}>{children}</Suspense>
        </ErrorBoundary>
      </QueryClientProvider>
    ),
  });
}

describe("useFactSheet", () => {
  test("returns the base64-encoded PDF for the resource", async () => {
    queryFn.mockResolvedValue("JVBERi0=");

    const { result } = renderFactSheetHook(42);

    await waitFor(() => expect(result.current).toBe("JVBERi0="));
    expect(queryOptions).toHaveBeenCalledWith({ organizationId: 42 });
  });

  test("retries a failed request once before giving up", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    queryFn.mockRejectedValue(new Error("Resource API request failed"));

    renderFactSheetHook(42);

    await waitFor(() =>
      expect(queryClient.getQueryState(["factSheet", 42])?.status).toBe(
        "error",
      ),
    );
    expect(queryFn).toHaveBeenCalledTimes(2);
  });
});
