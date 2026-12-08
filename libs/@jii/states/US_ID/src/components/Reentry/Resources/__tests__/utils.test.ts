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

import { createI18nInstance, UsIdTFunction } from "~@jii/translation";

import { getResourceChips, groupResourcesBySubcategory } from "../utils";
import { makeResource } from "./testUtils";

let t: UsIdTFunction;

beforeAll(async () => {
  const i18n = createI18nInstance([]);
  await i18n.changeLanguage("en");
  await i18n.loadNamespaces("US_ID");
  t = i18n.getFixedT("en", "US_ID") as unknown as UsIdTFunction;
});

describe("groupResourcesBySubcategory", () => {
  test("groups by subcategory in name order, matching the category case-insensitively", () => {
    const shelter = makeResource(1, {
      categories: [{ category: "Housing", subcategory: "Shelter" }],
    });
    const both = makeResource(2, {
      categories: [
        { category: "Housing", subcategory: "Shelter" },
        { category: "Housing", subcategory: "Transitional House" },
      ],
    });
    const employment = makeResource(3, {
      categories: [{ category: "Employment", subcategory: "Job training" }],
    });

    const resourcesBySubcategory = groupResourcesBySubcategory(
      [shelter, both, employment],
      "housing",
    );

    expect(resourcesBySubcategory).toEqual([
      ["Shelter", [shelter, both]],
      ["Transitional House", [both]],
    ]);
  });
});

describe("getResourceChips", () => {
  test("shows a chip for each tag a house has, in a fixed order", () => {
    const tags = [
      "Faith-based",
      "Violence history accepted",
      "Sex Offenders Accepted",
      "Riders Accepted",
      "Men",
    ];

    const chips = getResourceChips(tags, t);

    expect(chips).toEqual([
      "Men",
      "Riders accepted",
      "Sex offenses accepted",
      "Violence history accepted",
      "Faith-based",
    ]);
  });

  test("matches tags regardless of their casing", () => {
    const chips = getResourceChips(["WOMEN", "riders accepted"], t);

    expect(chips).toEqual(["Women", "Riders accepted"]);
  });

  test("only shows chips for known tags", () => {
    const chips = getResourceChips(["Co-ed", "Pets allowed"], t);

    expect(chips).toEqual(["Co-ed"]);
  });
});
