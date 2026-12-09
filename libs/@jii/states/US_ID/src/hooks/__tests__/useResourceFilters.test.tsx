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

import { act, renderHook } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import { useTrackEvent } from "~@jii/data";
import { State } from "~@jii/paths";

import { HOUSES } from "../../components/Reentry/Resources/__tests__/testUtils";
import { EMPTY_FILTER_SELECTION } from "../../components/Reentry/Resources/constants";
import { useResourceFilters } from "../useResourceFilters";

vi.mock("~@jii/data", async (importOriginal) => ({
  ...(await importOriginal()),
  useTrackEvent: vi.fn(),
}));

const trackEvent = vi.fn();

beforeEach(() => {
  vi.mocked(useTrackEvent).mockReturnValue(trackEvent);
});

// Also returns the URL's search params, to check what applyFilterSelection writes
function renderFilters(search = "") {
  return renderHook(
    () => ({
      ...useResourceFilters(HOUSES, "housing"),
      searchParams: new URLSearchParams(useLocation().search),
    }),
    {
      wrapper: ({ children }) => (
        <MemoryRouter
          initialEntries={[
            `/idaho/abc/reentry/resources/categories/housing${search}`,
          ]}
        >
          <Routes>
            <Route
              path={State.Resident.UsIdReentry.Resources.CategoryResults.path}
              element={children}
            />
          </Routes>
        </MemoryRouter>
      ),
    },
  );
}

test("reads the selection from the URL, ignoring ids that aren't options", () => {
  const { result } = renderFilters("?cities=Boise&cities=Atlantis");

  expect(result.current.filterSelection.cities).toEqual(["Boise"]);
  expect(result.current.filteredResources.map(({ name }) => name)).toEqual([
    "Hilltop House",
    "Aspen Shelter",
  ]);
});

test("applyFilterSelection replaces the whole filter selection", () => {
  const { result } = renderFilters("?cities=Boise");

  // The resident unselected Boise and selected two Accepts options
  act(() =>
    result.current.applyFilterSelection({
      ...EMPTY_FILTER_SELECTION,
      accepts: ["riders", "sexOffenses"],
    }),
  );

  const { searchParams } = result.current;
  expect(searchParams.getAll("cities")).toEqual([]);
  expect(searchParams.getAll("accepts")).toEqual(["riders", "sexOffenses"]);
  expect(result.current.filteredResources.map(({ name }) => name)).toEqual([
    "Riverside House",
  ]);
});

test("applyFilterSelection tracks the category and selected ids", () => {
  const { result } = renderFilters();
  const selection = { ...EMPTY_FILTER_SELECTION, cities: ["Nampa"] };

  act(() => result.current.applyFilterSelection(selection));

  expect(trackEvent).toHaveBeenCalledExactlyOnceWith(
    "frontend_cre_filters_updated",
    { category: "housing", filters: selection },
  );
});

test("applyFilterSelection tracks an empty selection as cleared", () => {
  const { result } = renderFilters("?cities=Boise");

  act(() => result.current.applyFilterSelection(EMPTY_FILTER_SELECTION));

  expect(trackEvent).toHaveBeenCalledExactlyOnceWith(
    "frontend_cre_filter_cleared",
    { category: "housing" },
  );
});

test("lists selected options in the sheet's order with their count", () => {
  const { result } = renderFilters("?faithBased=faithBased&cities=Nampa");

  expect(
    result.current.selectedOptions.map(({ filterKey, option }) => [
      filterKey,
      option.id,
    ]),
  ).toEqual([
    ["cities", "Nampa"],
    ["faithBased", "faithBased"],
  ]);
  expect(result.current.selectedOptionCount).toBe(2);
});

test("removeFilter removes only that option", () => {
  const { result } = renderFilters("?gender=men&gender=women&cities=Boise");

  act(() => result.current.removeFilter("gender", "men"));

  expect(result.current.searchParams.getAll("gender")).toEqual(["women"]);
  expect(result.current.searchParams.getAll("cities")).toEqual(["Boise"]);
});

test("removeFilter leaves an option that isn't selected unselected", () => {
  const { result } = renderFilters("?cities=Boise");

  act(() => result.current.removeFilter("cities", "Nampa"));

  expect(result.current.searchParams.getAll("cities")).toEqual(["Boise"]);
});

test("clearFilters clears every filter", () => {
  const { result } = renderFilters("?cities=Boise&gender=men");

  act(() => result.current.clearFilters());

  const { searchParams } = result.current;
  expect(searchParams.getAll("cities")).toEqual([]);
  expect(searchParams.getAll("gender")).toEqual([]);
});
