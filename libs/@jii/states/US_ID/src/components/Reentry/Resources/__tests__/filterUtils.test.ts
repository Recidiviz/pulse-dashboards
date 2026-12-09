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

import { EMPTY_FILTER_SELECTION } from "../constants";
import {
  countSelectedOptions,
  getFilterSelectionFromSearchParams,
  getSelectedOptions,
  hasFilterSelectionChanged,
  toggleFilterOption,
} from "../filterUtils";
import { FilterGroup, FilterKey } from "../types";

function makeGroup(filterKey: FilterKey, optionIds: string[]): FilterGroup {
  const options = optionIds.map((id) => ({ id, label: () => id }));
  return {
    filterKey,
    heading: () => filterKey,
    getOptions: () => options,
    matchesSelection: () => true,
    options,
  };
}

const filterGroups = [
  makeGroup("cities", ["Boise", "Nampa"]),
  makeGroup("faithBased", ["faithBased", "notFaithBased"]),
];

test("getFilterSelectionFromSearchParams drops ids that aren't options", () => {
  const selection = getFilterSelectionFromSearchParams(filterGroups, {
    ...EMPTY_FILTER_SELECTION,
    cities: ["Boise", "Atlantis"],
  });

  expect(selection.cities).toEqual(["Boise"]);
});

test("toggleFilterOption adds an option, then removes it", () => {
  const withBoise = toggleFilterOption(
    EMPTY_FILTER_SELECTION,
    "cities",
    "Boise",
  );

  expect(withBoise.cities).toEqual(["Boise"]);
  expect(toggleFilterOption(withBoise, "cities", "Boise")).toEqual(
    EMPTY_FILTER_SELECTION,
  );
});

test("countSelectedOptions counts across filters", () => {
  expect(
    countSelectedOptions({
      ...EMPTY_FILTER_SELECTION,
      cities: ["Boise"],
      gender: ["men", "women"],
    }),
  ).toBe(3);
});

test("hasFilterSelectionChanged ignores order", () => {
  const menThenWomen = { ...EMPTY_FILTER_SELECTION, gender: ["men", "women"] };
  const womenThenMen = { ...EMPTY_FILTER_SELECTION, gender: ["women", "men"] };

  expect(hasFilterSelectionChanged(menThenWomen, womenThenMen)).toBe(false);
});

test("hasFilterSelectionChanged counts clearing applied filters as a change", () => {
  const applied = { ...EMPTY_FILTER_SELECTION, cities: ["Boise"] };

  expect(hasFilterSelectionChanged(applied, EMPTY_FILTER_SELECTION)).toBe(true);
});

test("getSelectedOptions lists selected options in the sheet's order", () => {
  const selectedOptions = getSelectedOptions(filterGroups, {
    ...EMPTY_FILTER_SELECTION,
    faithBased: ["faithBased"],
    cities: ["Nampa"],
  });

  expect(
    selectedOptions.map(({ filterKey, option }) => [filterKey, option.id]),
  ).toEqual([
    ["cities", "Nampa"],
    ["faithBased", "faithBased"],
  ]);
});
