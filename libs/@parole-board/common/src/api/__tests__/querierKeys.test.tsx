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

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createTRPCClient, TRPCClientError, TRPCLink } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { ReactNode, Suspense } from "react";

import type { RouterByModule } from "~@modules-server/trpc-types";

import { monthDetail } from "../../fixtures";
import { ParoleBoardHostProvider } from "../../host";
import { createFakeHost } from "../../testing";
import { useMoveEntries } from "../mutations";
import { useMonth } from "../queries";
import type { MonthDetail } from "../types";

type CalendarRouter = RouterByModule["Calendar"];

const MONTH = { year: 2026, month: 11 };
const openMonth = monthDetail(MONTH);
const writtenMonth: MonthDetail = {
  ...openMonth,
  revision: 2,
  entries: [{ ...openMonth.entries[0], date: "2026-11-04", version: 2 }],
};

/** Answers each call by its full path under the Calendar module's router. */
function stubLink(
  answers: Record<string, () => unknown>,
): TRPCLink<CalendarRouter> {
  return () =>
    ({ op }) =>
      observable((observer) => {
        const answer = answers[op.path];
        if (!answer) {
          observer.error(new TRPCClientError(`No answer for ${op.path}`));
          return;
        }
        observer.next({ result: { type: "data", data: answer() } });
        observer.complete();
      });
}

describe("the module querier's prefixed keys", () => {
  it("lets a write's setQueryData reach the month useMonth reads", async () => {
    const get = vi.fn(() => openMonth);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    // Built the way useModuleTrpcQuerier("Calendar") builds the staff host's.
    const querier = createTRPCOptionsProxy<CalendarRouter, { keyPrefix: true }>(
      {
        client: createTRPCClient<CalendarRouter>({
          links: [
            stubLink({
              "usCo.paroleBoard.admin.months.get": get,
              "usCo.paroleBoard.admin.entries.move": () => ({
                month: writtenMonth,
              }),
            }),
          ],
        }),
        queryClient,
        keyPrefix: "Calendar",
      },
    ).usCo.paroleBoard;
    const host = createFakeHost({ calendarTrpc: { querier, queryClient } });
    function wrapper({ children }: { children: ReactNode }) {
      return (
        <ParoleBoardHostProvider host={host}>
          <QueryClientProvider client={queryClient}>
            <Suspense fallback={null}>{children}</Suspense>
          </QueryClientProvider>
        </ParoleBoardHostProvider>
      );
    }

    const { result } = renderHook(
      () => ({ month: useMonth(MONTH), move: useMoveEntries() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current?.month.data?.revision).toBe(1));
    await act(() =>
      result.current.move.mutateAsync({
        entries: [{ entryId: openMonth.entries[0].id, expectedVersion: 1 }],
        newDate: "2026-11-04",
      }),
    );

    await waitFor(() =>
      expect(result.current.month.data).toEqual(writtenMonth),
    );
    expect(get).toHaveBeenCalledOnce();
    expect(
      queryClient
        .getQueryCache()
        .getAll()
        .map(({ queryKey }) => queryKey),
    ).toEqual([querier.admin.months.get.queryKey(MONTH)]);
    expect(querier.admin.months.get.queryKey(MONTH)[0]).toEqual(["Calendar"]);
  });
});
