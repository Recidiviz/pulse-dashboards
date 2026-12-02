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

import { US_NYC_CONTACT_LABELS } from "../../constants";
import {
  buildCategoryGrid,
  buildCategoryLinks,
  buildContactInformation,
  getSimilarResources,
  groupResourcesBySubcategory,
  resourceChips,
  SEARCH_OPTIONS,
  searchResources,
  toggleFilterSelection,
} from "../utils";
import { makeAddress, makePhone, makeResource, makeWebsite } from "./testUtils";

describe("buildContactInformation", () => {
  const labels = US_NYC_CONTACT_LABELS;

  test("returns empty arrays for empty input", () => {
    expect(buildContactInformation([], [], [], labels)).toEqual({
      generalContactRows: [],
      locationGroups: [],
    });
  });

  test("standalone phone with no address goes into generalContactRows", () => {
    const result = buildContactInformation(
      [],
      [makePhone(1, "555-1234")],
      [],
      labels,
    );

    expect(result.generalContactRows).toEqual([
      { key: "phone-1", label: labels.phone, value: "555-1234" },
    ]);
    expect(result.locationGroups).toEqual([]);
  });

  test("standalone website with no address goes into generalContactRows", () => {
    const result = buildContactInformation(
      [],
      [],
      [makeWebsite(1, "https://example.com")],
      labels,
    );

    expect(result.generalContactRows).toEqual([
      { key: "website-1", label: labels.website, value: "https://example.com" },
    ]);
    expect(result.locationGroups).toEqual([]);
  });

  test("standalone phones appear before standalone websites in generalContactRows", () => {
    const result = buildContactInformation(
      [],
      [makePhone(1, "555-1234")],
      [makeWebsite(2, "https://example.com")],
      labels,
    );

    expect(result.generalContactRows.map((row) => row.key)).toEqual([
      "phone-1",
      "website-2",
    ]);
  });

  test("single address with no phones or websites creates one location group", () => {
    const result = buildContactInformation(
      [makeAddress(1, "123 Main St")],
      [],
      [],
      labels,
    );

    expect(result.locationGroups).toHaveLength(1);
    expect(result.locationGroups[0].rows).toEqual([
      { key: "address-1", label: labels.address, value: "123 Main St" },
    ]);
    expect(result.generalContactRows).toEqual([]);
  });

  test("phone tied to an address goes into that location group", () => {
    const result = buildContactInformation(
      [makeAddress(1, "123 Main St")],
      [makePhone(2, "555-1234", { addressId: 1 })],
      [],
      labels,
    );

    expect(result.locationGroups).toHaveLength(1);
    expect(result.locationGroups[0].rows).toEqual([
      { key: "address-1", label: labels.address, value: "123 Main St" },
      { key: "phone-2", label: labels.phone, value: "555-1234" },
    ]);
    expect(result.generalContactRows).toEqual([]);
  });

  test("website tied to an address goes into that location group", () => {
    const result = buildContactInformation(
      [makeAddress(1, "123 Main St")],
      [],
      [makeWebsite(2, "https://example.com", { addressId: 1 })],
      labels,
    );

    expect(result.locationGroups).toHaveLength(1);
    expect(result.locationGroups[0].rows).toEqual([
      { key: "address-1", label: labels.address, value: "123 Main St" },
      { key: "website-2", label: labels.website, value: "https://example.com" },
    ]);
    expect(result.generalContactRows).toEqual([]);
  });

  test("row order within a location group is address, then phones, then websites", () => {
    const result = buildContactInformation(
      [makeAddress(1, "123 Main St")],
      [makePhone(2, "555-1234", { addressId: 1 })],
      [makeWebsite(3, "https://example.com", { addressId: 1 })],
      labels,
    );

    expect(result.locationGroups).toHaveLength(1);
    expect(result.locationGroups[0].rows.map((r) => r.key)).toEqual([
      "address-1",
      "phone-2",
      "website-3",
    ]);
  });

  test("multiple addresses produce multiple location groups", () => {
    const result = buildContactInformation(
      [makeAddress(1, "123 Main St"), makeAddress(2, "456 Oak Ave")],
      [],
      [],
      labels,
    );

    expect(result.locationGroups).toHaveLength(2);
    expect(result.locationGroups[0].rows[0].value).toBe("123 Main St");
    expect(result.locationGroups[1].rows[0].value).toBe("456 Oak Ave");
  });

  test("phone with no addressId is treated as standalone alongside an address", () => {
    const result = buildContactInformation(
      [makeAddress(1, "123 Main St")],
      [makePhone(2, "555-0000")],
      [],
      labels,
    );

    expect(result.generalContactRows).toEqual([
      { key: "phone-2", label: labels.phone, value: "555-0000" },
    ]);
    expect(result.locationGroups).toHaveLength(1);
    expect(result.locationGroups[0].rows).toHaveLength(1);
  });

  test("phone whose addressId references a non-existent address is treated as standalone", () => {
    const result = buildContactInformation(
      [],
      [makePhone(1, "555-9999", { addressId: 999 })],
      [],
      labels,
    );

    expect(result.generalContactRows).toHaveLength(1);
    expect(result.locationGroups).toHaveLength(0);
  });

  test("address label is used as the location group label", () => {
    const result = buildContactInformation(
      [makeAddress(1, "123 Main St", { label: "Bronx Office" })],
      [],
      [],
      labels,
    );

    expect(result.locationGroups).toHaveLength(1);
    expect(result.locationGroups[0].label).toBe("Bronx Office");
  });

  test("location group label is undefined when address has no label", () => {
    const result = buildContactInformation(
      [makeAddress(1, "123 Main St")],
      [],
      [],
      labels,
    );

    expect(result.locationGroups).toHaveLength(1);
    expect(result.locationGroups[0].label).toBeUndefined();
  });

  test("phone uses its own label when set, falls back to 'Phone'", () => {
    const result = buildContactInformation(
      [makeAddress(1, "123 Main St")],
      [
        makePhone(2, "555-0001", { label: "Main Line", addressId: 1 }),
        makePhone(3, "555-0002", { addressId: 1 }),
      ],
      [],
      labels,
    );

    expect(result.locationGroups).toHaveLength(1);
    expect(result.locationGroups[0].rows[1].label).toBe("Main Line");
    expect(result.locationGroups[0].rows[2].label).toBe(labels.phone);
  });
});

describe("buildCategoryGrid", () => {
  test("returns empty arrays for empty input", () => {
    const { helpCategories, demographicCategories } = buildCategoryGrid([]);

    expect(helpCategories).toEqual([]);
    expect(demographicCategories).toEqual([]);
  });

  test("returns empty arrays when resources have no categories", () => {
    const resources = [makeResource(1), makeResource(2)];

    const { helpCategories, demographicCategories } =
      buildCategoryGrid(resources);

    expect(helpCategories).toEqual([]);
    expect(demographicCategories).toEqual([]);
  });

  test("demographic categories appear in the defined constant order", () => {
    const resources = [
      makeResource(1, [{ category: "Youth", subcategory: "" }]),
      makeResource(2, [{ category: "Immigrants", subcategory: "" }]),
      makeResource(3, [{ category: "Veterans", subcategory: "" }]),
    ];

    const { demographicCategories } = buildCategoryGrid(resources);

    const names = demographicCategories.map((c) => c.name);
    expect(names).toEqual(["Immigrants", "Veterans", "Youth"]);
  });

  test("help categories are sorted alphabetically", () => {
    const resources = [
      makeResource(1, [{ category: "Housing", subcategory: "" }]),
      makeResource(2, [{ category: "Education", subcategory: "" }]),
      makeResource(3, [{ category: "Addiction", subcategory: "" }]),
      makeResource(4, [{ category: "Legal", subcategory: "" }]),
    ];

    const { helpCategories } = buildCategoryGrid(resources);

    expect(helpCategories.map((c) => c.name)).toEqual([
      "Addiction",
      "Education",
      "Housing",
      "Legal",
    ]);
  });

  test("counts resources correctly across categories", () => {
    const resources = [
      makeResource(1, [{ category: "Housing", subcategory: "" }]),
      makeResource(2, [{ category: "Housing", subcategory: "" }]),
      makeResource(3, [{ category: "Housing", subcategory: "" }]),
      makeResource(4, [{ category: "Education", subcategory: "" }]),
    ];

    const { helpCategories } = buildCategoryGrid(resources);

    expect(helpCategories).toEqual([
      { name: "Education", resourceCount: 1 },
      { name: "Housing", resourceCount: 3 },
    ]);
  });

  test("a resource with multiple categories is counted in each", () => {
    const resources = [
      makeResource(1, [
        { category: "Housing", subcategory: "" },
        { category: "Legal", subcategory: "" },
        { category: "Veterans", subcategory: "" },
      ]),
    ];

    const { helpCategories, demographicCategories } =
      buildCategoryGrid(resources);

    expect(helpCategories).toContainEqual({
      name: "Housing",
      resourceCount: 1,
    });
    expect(helpCategories).toContainEqual({ name: "Legal", resourceCount: 1 });
    expect(
      demographicCategories.find((c) => c.name === "Veterans")?.resourceCount,
    ).toBe(1);
  });

  test("demographic categories with no matching resources are excluded", () => {
    const resources = [
      makeResource(1, [{ category: "Housing", subcategory: "" }]),
    ];

    const { demographicCategories } = buildCategoryGrid(resources);

    expect(demographicCategories).toHaveLength(0);
  });

  // This is the case when a resource has multiple subcategories within one category
  test("a resource with duplicate categories is counted once per category", () => {
    const resources = [
      makeResource(1, [
        { category: "Housing", subcategory: "" },
        { category: "Housing", subcategory: "" },
      ]),
    ];

    const { helpCategories } = buildCategoryGrid(resources);

    expect(helpCategories).toEqual([{ name: "Housing", resourceCount: 1 }]);
  });

  test("a resource with both a help and demographic category appears in both grids", () => {
    const resources = [
      makeResource(1, [
        { category: "Housing", subcategory: "" },
        { category: "Veterans", subcategory: "" },
      ]),
    ];

    const { helpCategories, demographicCategories } =
      buildCategoryGrid(resources);

    expect(helpCategories).toContainEqual({
      name: "Housing",
      resourceCount: 1,
    });
    expect(helpCategories.map((c) => c.name)).not.toContain("Veterans");
    expect(demographicCategories).toContainEqual({
      name: "Veterans",
      resourceCount: 1,
    });
  });

  test("a resource with two demographic categories contributes to two demographic tiles and no help tiles", () => {
    const resources = [
      makeResource(1, [
        { category: "Older People", subcategory: "" },
        { category: "LGBTQI+", subcategory: "" },
      ]),
    ];

    const { helpCategories, demographicCategories } =
      buildCategoryGrid(resources);

    expect(helpCategories).toHaveLength(0);
    expect(demographicCategories).toContainEqual({
      name: "Older People",
      resourceCount: 1,
    });
    expect(demographicCategories).toContainEqual({
      name: "LGBTQI+",
      resourceCount: 1,
    });
  });

  test("a resource with two help categories contributes to two help tiles and no demographic tiles", () => {
    const resources = [
      makeResource(1, [
        { category: "Housing", subcategory: "" },
        { category: "Legal", subcategory: "" },
      ]),
    ];

    const { helpCategories, demographicCategories } =
      buildCategoryGrid(resources);

    expect(demographicCategories).toHaveLength(0);
    expect(helpCategories).toContainEqual({
      name: "Housing",
      resourceCount: 1,
    });
    expect(helpCategories).toContainEqual({ name: "Legal", resourceCount: 1 });
  });
});

describe("buildCategoryLinks", () => {
  const categoryPath = (name: string) => `/categories/${name}`;
  const grid = {
    helpCategories: [{ name: "Housing", resourceCount: 1 }],
    demographicCategories: [{ name: "Veterans", resourceCount: 1 }],
  };

  test("returns an empty array for an empty grid", () => {
    const emptyGrid = { helpCategories: [], demographicCategories: [] };

    expect(buildCategoryLinks(emptyGrid, categoryPath)).toEqual([]);
  });

  test("maps help and demographic categories to labeled links", () => {
    expect(buildCategoryLinks(grid, categoryPath)).toEqual([
      { label: "Housing", to: "/categories/Housing" },
      { label: "Veterans", to: "/categories/Veterans" },
    ]);
  });

  test("excludes the given category", () => {
    expect(buildCategoryLinks(grid, categoryPath, "Housing")).toEqual([
      { label: "Veterans", to: "/categories/Veterans" },
    ]);
  });
});

describe("getSimilarResources", () => {
  const resources = [
    makeResource(1, [
      { category: "Housing", subcategory: "" },
      { category: "Veterans", subcategory: "" },
    ]),
    makeResource(2, [{ category: "Housing", subcategory: "" }]),
    makeResource(3, [{ category: "Legal", subcategory: "" }]),
    makeResource(4, [
      { category: "Education", subcategory: "" },
      { category: "Youth", subcategory: "" },
    ]),
  ];

  test("returns all resources that have the given category", () => {
    const result = getSimilarResources(resources, "Housing", 0);

    expect(result).toHaveLength(2);
    expect(result[0]).toBe(resources[0]);
    expect(result[1]).toBe(resources[1]);
  });

  test("matches a resource when the category is one of several", () => {
    const result = getSimilarResources(resources, "Veterans", 0);

    expect(result).toHaveLength(1);
    expect(result[0]).toBe(resources[0]);
  });

  test("excludes the resource matching currentOrganizationId", () => {
    const result = getSimilarResources(resources, "Housing", 1);

    expect(result).toHaveLength(1);
    expect(result[0].organizationId).toBe(2);
  });

  test("returns empty array when no resources match", () => {
    expect(getSimilarResources(resources, "Addiction", 0)).toEqual([]);
  });

  test("returns empty array for empty input", () => {
    expect(getSimilarResources([], "Housing", 0)).toEqual([]);
  });

  test("match is exact and case-sensitive", () => {
    expect(getSimilarResources(resources, "housing", 0)).toEqual([]);
    expect(getSimilarResources(resources, "HOUSING", 0)).toEqual([]);
  });

  test("preserves the original resource object reference", () => {
    const result = getSimilarResources(resources, "Legal", 0);

    expect(result[0]).toBe(resources[2]);
  });
});

describe("groupResourcesBySubcategory", () => {
  test("returns an empty map for empty input", () => {
    expect(groupResourcesBySubcategory([], "Housing")).toEqual(new Map());
  });

  test("returns an empty map when no resources match the category", () => {
    const resources = [
      makeResource(1, [{ category: "Legal", subcategory: "Civil Rights" }]),
    ];

    expect(groupResourcesBySubcategory(resources, "Housing")).toEqual(
      new Map(),
    );
  });

  test("groups multiple resources by their subcategory", () => {
    const resource1 = makeResource(1, [
      { category: "Housing", subcategory: "Emergency Shelter" },
    ]);
    const resource2 = makeResource(2, [
      { category: "Housing", subcategory: "Transitional Housing" },
    ]);
    const resource3 = makeResource(3, [
      { category: "Housing", subcategory: "Emergency Shelter" },
    ]);

    const groups = groupResourcesBySubcategory(
      [resource1, resource2, resource3],
      "Housing",
    );

    expect(groups.get("Emergency Shelter")).toEqual([resource1, resource3]);
    expect(groups.get("Transitional Housing")).toEqual([resource2]);
  });

  test("a resource with two subcategories in the same category appears in both groups", () => {
    const resource = makeResource(1, [
      { category: "Housing", subcategory: "Emergency Shelter" },
      { category: "Housing", subcategory: "Transitional Housing" },
    ]);

    const groups = groupResourcesBySubcategory([resource], "Housing");

    expect(groups.get("Emergency Shelter")).toContain(resource);
    expect(groups.get("Transitional Housing")).toContain(resource);
  });

  test("only uses subcategories from the matching category", () => {
    const resource = makeResource(1, [
      { category: "Housing", subcategory: "Emergency Shelter" },
      { category: "Legal", subcategory: "Civil Rights" },
    ]);

    const groups = groupResourcesBySubcategory([resource], "Housing");

    expect(groups.size).toBe(1);
    expect(groups.has("Civil Rights")).toBe(false);
  });

  test("preserves the original resource object reference", () => {
    const resource = makeResource(1, [
      { category: "Housing", subcategory: "Emergency Shelter" },
    ]);

    const groups = groupResourcesBySubcategory([resource], "Housing");

    expect(groups.get("Emergency Shelter")?.[0]).toBe(resource);
  });
});

describe("toggleFilterSelection", () => {
  test("adds a value when it is not in the current selection", () => {
    expect(toggleFilterSelection([], "Housing")).toEqual(["Housing"]);
    expect(toggleFilterSelection(["Legal"], "Housing")).toEqual([
      "Legal",
      "Housing",
    ]);
  });

  test("removes a value when it is already in the current selection", () => {
    expect(toggleFilterSelection(["Housing"], "Housing")).toEqual([]);
    expect(toggleFilterSelection(["Housing", "Legal"], "Housing")).toEqual([
      "Legal",
    ]);
  });

  test("does not mutate the original array", () => {
    const original = ["Housing"];
    toggleFilterSelection(original, "Legal");
    expect(original).toEqual(["Housing"]);
  });
});

describe("resourceChips", () => {
  test("lists boroughs before tags", () => {
    const resource = makeResource(1, [], ["Spanish", "Veterans"], {
      boroughs: ["Bronx", "Manhattan"],
    });

    expect(resourceChips(resource)).toEqual([
      "Bronx",
      "Manhattan",
      "Spanish",
      "Veterans",
    ]);
  });

  test("returns only tags for a resource that serves no borough", () => {
    expect(resourceChips(makeResource(1, [], ["Spanish"]))).toEqual([
      "Spanish",
    ]);
  });

  test("lists a value once when it is both a borough and a tag", () => {
    const resource = makeResource(1, [], ["Bronx", "Spanish"], {
      boroughs: ["Bronx"],
    });

    expect(resourceChips(resource)).toEqual(["Bronx", "Spanish"]);
  });
});

describe("searchResources", () => {
  const resources = [
    makeResource(1, [], [], {
      name: "Goodwill Industries",
      description: "Job training and secondhand clothing store",
    }),
    makeResource(2, [], [], {
      name: "Housing Works",
      description: "Transitional housing for people living with HIV/AIDS",
    }),
    makeResource(3, [], [], {
      name: "Legal Aid Society",
      description: "Free legal services including housing court help",
    }),
  ];
  const fuseIndex = new Fuse(resources, SEARCH_OPTIONS);

  test("returns an empty array for an empty query", () => {
    expect(searchResources(resources, "", fuseIndex)).toEqual([]);
  });

  test("returns an empty array for a whitespace-only query", () => {
    expect(searchResources(resources, "   ", fuseIndex)).toEqual([]);
  });

  test("matches by plain substring for a query shorter than 3 characters", () => {
    // Fuse's fuzzy scoring is erratic for 1-2 character patterns which is not
    // enough signal to score against - so short queries use a plain case-insensitive
    // substring match instead of fuzzy matching.
    const results = searchResources(resources, "Go", fuseIndex);

    expect(results.map((r) => r.organizationId)).toEqual([1]);
  });

  test("short-query substring match is case-insensitive", () => {
    const results = searchResources(resources, "go", fuseIndex);

    expect(results.map((r) => r.organizationId)).toEqual([1]);
  });

  test("short-query substring match ranks a name match above a description-only match", () => {
    // "ho" is in Housing Works' NAME and in Legal Aid Society's DESCRIPTION ("...including housing court help")
    const results = searchResources(resources, "ho", fuseIndex);

    expect(results.map((r) => r.organizationId)).toEqual([2, 3]);
  });

  test("returns an empty array for empty input", () => {
    const emptyIndex = new Fuse([], SEARCH_OPTIONS);
    expect(searchResources([], "Goodwill", emptyIndex)).toEqual([]);
  });

  test("matches by name", () => {
    const results = searchResources(resources, "Goodwill", fuseIndex);

    expect(results.map((r) => r.organizationId)).toEqual([1]);
  });

  test("matches by description when the name doesn't match", () => {
    const results = searchResources(resources, "HIV", fuseIndex);

    expect(results.map((r) => r.organizationId)).toEqual([2]);
  });

  test("tolerates a typo in the name", () => {
    const results = searchResources(resources, "Godwill", fuseIndex);

    expect(results.map((r) => r.organizationId)).toContain(1);
  });

  test("ranks a name match above a description-only match", () => {
    // "Housing" is in Housing Works' NAME and in Legal Aid Society's DESCRIPTION
    const results = searchResources(resources, "Housing", fuseIndex);

    expect(results[0].organizationId).toBe(2);
  });

  test("returns an empty array when nothing matches", () => {
    expect(
      searchResources(resources, "xyznonexistentquery", fuseIndex),
    ).toEqual([]);
  });
});
