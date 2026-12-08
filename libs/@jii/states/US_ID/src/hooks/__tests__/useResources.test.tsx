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
import { renderHook } from "@testing-library/react";
import { Suspense } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { useRootStore } from "~@jii/data";
import { State } from "~@jii/paths";

import { makeResource } from "../../components/Reentry/Resources/__tests__/testUtils";
import { ResourceSummary } from "../../components/Reentry/Resources/types";
import { useResources } from "../useResources";

vi.mock("~@jii/data", async (importOriginal) => ({
  ...(await importOriginal()),
  useRootStore: vi.fn(),
}));

const QUERY_KEY = ["resources"];

function renderResources(resources: ResourceSummary[]) {
  const queryClient = new QueryClient();
  queryClient.setQueryData(QUERY_KEY, resources);

  vi.mocked(useRootStore).mockReturnValue({
    apiClient: {
      trpcQuerier: {
        resident: {
          resources: {
            getCityOnlyResources: {
              queryOptions: vi.fn().mockReturnValue({
                queryKey: QUERY_KEY,
                queryFn: vi.fn(),
              }),
            },
          },
        },
      },
    },
  } as unknown as ReturnType<typeof useRootStore>);

  return renderHook(() => useResources(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter
          initialEntries={["/idaho/abc/reentry/resources/categories/housing"]}
        >
          <Routes>
            <Route
              path={State.Resident.UsIdReentry.Resources.CategoryResults.path}
              element={<Suspense fallback={null}>{children}</Suspense>}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    ),
  }).result.current;
}

const shelter = [{ category: "Housing", subcategory: "Shelter" }];

test("sorts houses A to Z, with numbered houses in number order", () => {
  const { resourcesBySubcategory } = renderResources([
    makeResource(1, { name: "Hilltop House - Boise #10", categories: shelter }),
    makeResource(2, { name: "Hilltop House - Boise #2", categories: shelter }),
    makeResource(3, { name: "Aspen House - Nampa", categories: shelter }),
  ]);

  const [[, shelterResources]] = resourcesBySubcategory;

  expect(shelterResources.map((resource) => resource.name)).toEqual([
    "Aspen House - Nampa",
    "Hilltop House - Boise #2",
    "Hilltop House - Boise #10",
  ]);
});

test("groups houses in the route's category and counts each house once", () => {
  const { resourcesBySubcategory, resourceCount } = renderResources([
    makeResource(1, { name: "Hilltop House", categories: shelter }),
    makeResource(2, {
      name: "Riverside House",
      categories: [
        ...shelter,
        { category: "Housing", subcategory: "Transitional House" },
      ],
    }),
    makeResource(3, {
      name: "Job Training Center",
      categories: [{ category: "Employment", subcategory: "Job training" }],
    }),
  ]);

  expect(
    resourcesBySubcategory.map(([subcategory, subcategoryResources]) => [
      subcategory,
      subcategoryResources.map((resource) => resource.name),
    ]),
  ).toEqual([
    ["Shelter", ["Hilltop House", "Riverside House"]],
    ["Transitional House", ["Riverside House"]],
  ]);
  expect(resourceCount).toBe(2);
});
