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

import Fuse from "fuse.js";

import { SEARCH_OPTIONS, searchResources } from "../searchUtils";
import { makeResource } from "./testUtils";

describe("searchResources", () => {
  const resources = [
    makeResource(1, { name: "Hilltop House - Boise #1" }),
    makeResource(2, { name: "Hilltop House - Boise #2" }),
    makeResource(3, { name: "Riverside House - Nampa #1" }),
  ];
  const fuseIndex = new Fuse(resources, SEARCH_OPTIONS);

  const searchLocationIds = (query: string) =>
    searchResources(resources, query, fuseIndex).map(
      (resource) => resource.locationId,
    );

  test("returns an empty array for a blank query", () => {
    expect(searchLocationIds("   ")).toEqual([]);
  });

  test("short queries match by substring, keeping list order", () => {
    expect(searchLocationIds("hi")).toEqual([1, 2]);
  });

  test("matches by name, tolerating a typo", () => {
    expect(searchLocationIds("Hiltop")).toEqual([1, 2]);
  });

  test("matches the city in a house's name", () => {
    expect(searchLocationIds("Nampa")).toEqual([3]);
  });
});
