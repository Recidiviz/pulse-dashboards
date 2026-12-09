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
import { RESOURCE_FILTERS } from "../filterConfig";
import { matchesFilterSelection } from "../filterUtils";
import { FilterKey, FilterSelection } from "../types";
import { HOUSES, makeResource } from "./testUtils";

// Runs the real filters on the test houses and returns the names that match
function filteredHouseNames(selection: Partial<FilterSelection>) {
  return HOUSES.filter((house) =>
    matchesFilterSelection(
      house,
      { ...EMPTY_FILTER_SELECTION, ...selection },
      RESOURCE_FILTERS,
    ),
  ).map((house) => house.name);
}

function optionIds(filterKey: FilterKey, resources = HOUSES) {
  return RESOURCE_FILTERS.find((filter) => filter.filterKey === filterKey)
    ?.getOptions(resources, "housing")
    .map((option) => option.id);
}

test("lists the filters in display order", () => {
  expect(RESOURCE_FILTERS.map((filter) => filter.filterKey)).toEqual([
    "subcategories",
    "cities",
    "gender",
    "accepts",
    "faithBased",
  ]);
});

describe("building filter options from the list of resources", () => {
  test("builds housing types and cities from the data, deduplicated and sorted", () => {
    expect(optionIds("subcategories")).toEqual([
      "Shelter",
      "Transitional House",
    ]);
    expect(optionIds("cities")).toEqual(["Boise", "Nampa"]);
  });

  test("only lists housing types in the target category", () => {
    const employment = makeResource(4, {
      categories: [{ category: "Employment", subcategory: "Job training" }],
    });

    expect(optionIds("subcategories", [...HOUSES, employment])).not.toContain(
      "Job training",
    );
  });
});

describe("filtering resources by the selection", () => {
  test("matches every house when nothing is selected", () => {
    expect(filteredHouseNames({})).toEqual([
      "Hilltop House",
      "Riverside House",
      "Aspen Shelter",
    ]);
  });

  test("matches any selected type of housing", () => {
    expect(filteredHouseNames({ subcategories: ["Shelter"] })).toEqual([
      "Aspen Shelter",
    ]);
  });

  test("matches any selected city", () => {
    expect(filteredHouseNames({ cities: ["Boise"] })).toEqual([
      "Hilltop House",
      "Aspen Shelter",
    ]);
  });

  test("matches any selected population served", () => {
    expect(filteredHouseNames({ gender: ["men", "women"] })).toEqual([
      "Hilltop House",
      "Riverside House",
    ]);
  });

  test("matches only houses that accept everything selected", () => {
    expect(filteredHouseNames({ accepts: ["riders"] })).toEqual([
      "Hilltop House",
      "Riverside House",
      "Aspen Shelter",
    ]);
    expect(filteredHouseNames({ accepts: ["riders", "sexOffenses"] })).toEqual([
      "Riverside House",
    ]);
  });

  test("matches faith-based and not faith-based houses by the faith-based tag", () => {
    expect(filteredHouseNames({ faithBased: ["faithBased"] })).toEqual([
      "Riverside House",
    ]);
    expect(filteredHouseNames({ faithBased: ["notFaithBased"] })).toEqual([
      "Hilltop House",
      "Aspen Shelter",
    ]);
  });

  test("matches only houses that match every filter with a selection", () => {
    expect(filteredHouseNames({ cities: ["Boise"], gender: ["coEd"] })).toEqual(
      ["Aspen Shelter"],
    );
  });
});
