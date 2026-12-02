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
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { useTrackEvent } from "~@jii/data";

import { ResourceSummary } from "../../types";
import { useResourceFilters } from "../useResourceFilters";
import { makeResource } from "./testUtils";

vi.mock("~@jii/data", async (importOriginal) => ({
  ...(await importOriginal()),
  useTrackEvent: vi.fn(),
}));

const trackEvent = vi.fn();

beforeEach(() => {
  vi.mocked(useTrackEvent).mockReturnValue(trackEvent);
});

const resources: ResourceSummary[] = [
  makeResource(
    1,
    [{ category: "Housing", subcategory: "Emergency Shelter" }],
    ["spanish"],
  ),
  makeResource(
    2,
    [
      { category: "Housing", subcategory: "Emergency Shelter" },
      { category: "Housing", subcategory: "Transitional Housing" },
    ],
    ["spanish", "english"],
  ),
  makeResource(
    3,
    [{ category: "Legal", subcategory: "Expungement" }],
    ["english"],
  ),
];

function wrapper(initialSearch = "") {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <MemoryRouter
        initialEntries={[
          `/new-york-city/abc/resources/categories/Housing${initialSearch}`,
        ]}
      >
        <Routes>
          <Route
            path="/new-york-city/:personPseudoId/resources/categories/:category"
            element={<>{children}</>}
          />
        </Routes>
      </MemoryRouter>
    );
  };
}

describe("filteredCategoryResources", () => {
  test("returns only resources in the given category when no filters are active", () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper(),
    });

    expect(result.current.filteredCategoryResources).toHaveLength(2);
    expect(
      result.current.filteredCategoryResources.map((r) => r.organizationId),
    ).toEqual([1, 2]);
  });

  test("excludes resources from other categories even when they match active filters", () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?subcategories=Expungement"),
    });

    // "Expungement" is a Legal subcategory, so no Housing resource can match
    expect(result.current.filteredCategoryResources).toHaveLength(0);
  });

  test("filters by a single subcategory within the category", () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?subcategories=Emergency+Shelter"),
    });

    expect(result.current.filteredCategoryResources).toHaveLength(2);
    expect(
      result.current.filteredCategoryResources.map((r) => r.organizationId),
    ).toEqual([1, 2]);
  });

  test("AND-within subcategories: returns only resources that carry all selected subcategories", () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper(
        "?subcategories=Emergency+Shelter&subcategories=Transitional+Housing",
      ),
    });

    expect(result.current.filteredCategoryResources).toHaveLength(1);
    expect(result.current.filteredCategoryResources[0].organizationId).toBe(2);
  });

  test("filters by a single tag", () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?tags=spanish"),
    });

    expect(result.current.filteredCategoryResources).toHaveLength(2);
    expect(
      result.current.filteredCategoryResources.map((r) => r.organizationId),
    ).toEqual([1, 2]);
  });

  test("AND-within tags: returns only resources that carry all selected tags", () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?tags=spanish&tags=english"),
    });

    expect(result.current.filteredCategoryResources).toHaveLength(1);
    expect(result.current.filteredCategoryResources[0].organizationId).toBe(2);
  });

  test("AND-across: resource must satisfy both subcategory and tag filters", () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?subcategories=Emergency+Shelter&tags=english"),
    });

    expect(result.current.filteredCategoryResources).toHaveLength(1);
    expect(result.current.filteredCategoryResources[0].organizationId).toBe(2);
  });

  test("returns empty array when no resources match the active filters", () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?subcategories=Nonsense"),
    });

    expect(result.current.filteredCategoryResources).toHaveLength(0);
  });
});

describe("borough filter", () => {
  const boroughResources: ResourceSummary[] = [
    makeResource(
      10,
      [{ category: "Housing", subcategory: "Emergency Shelter" }],
      ["spanish"],
      { boroughs: ["Manhattan"] },
    ),
    makeResource(
      11,
      [{ category: "Housing", subcategory: "Transitional Housing" }],
      [],
      { boroughs: ["Brooklyn", "Manhattan"] },
    ),
    makeResource(
      12,
      [{ category: "Housing", subcategory: "Emergency Shelter" }],
      [],
    ),
    makeResource(
      13,
      [{ category: "Housing", subcategory: "Emergency Shelter" }],
      ["spanish"],
      { boroughs: ["Bronx"] },
    ),
    makeResource(14, [{ category: "Legal", subcategory: "Expungement" }], [], {
      boroughs: ["Queens"],
    }),
  ];

  function filteredIds(initialSearch: string) {
    const { result } = renderHook(() => useResourceFilters(boroughResources), {
      wrapper: wrapper(initialSearch),
    });
    return result.current.filteredCategoryResources.map(
      (r) => r.organizationId,
    );
  }

  test("includes every category resource when no borough is selected", () => {
    expect(filteredIds("")).toEqual([10, 11, 12, 13]);
  });

  test("returns only resources that serve the selected borough", () => {
    expect(filteredIds("?boroughs=Manhattan")).toEqual([10, 11]);
  });

  test("OR-within boroughs: returns resources that serve at least one selected borough", () => {
    expect(filteredIds("?boroughs=Brooklyn&boroughs=Bronx")).toEqual([11, 13]);
  });

  test("matches a resource that serves several boroughs under each one", () => {
    expect(filteredIds("?boroughs=Brooklyn")).toContain(11);
    expect(filteredIds("?boroughs=Manhattan")).toContain(11);
  });

  test("excludes resources that serve no borough once one is selected", () => {
    expect(filteredIds("?boroughs=Manhattan")).not.toContain(12);
  });

  test("AND-across: resource must satisfy both borough and tag filters", () => {
    expect(filteredIds("?boroughs=Manhattan&tags=spanish")).toEqual([10]);
  });

  test("availableBoroughs lists the category's boroughs regardless of active filters", () => {
    const { result } = renderHook(() => useResourceFilters(boroughResources), {
      wrapper: wrapper("?boroughs=Brooklyn"),
    });

    // Queens only appears on a Legal resource
    expect(result.current.availableBoroughs).toEqual([
      "Bronx",
      "Brooklyn",
      "Manhattan",
    ]);
  });
});

describe("availableSubcategories and availableTags", () => {
  test("reflects all subcategories in the category regardless of active filters", () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?subcategories=Emergency+Shelter"),
    });

    expect(result.current.availableSubcategories).toEqual([
      "Emergency Shelter",
      "Transitional Housing",
    ]);
  });

  test("reflects all tags on category resources regardless of active filters", () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?tags=spanish"),
    });

    expect(result.current.availableTags).toEqual(["english", "spanish"]);
  });

  test("does not include subcategories from other categories", () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper(),
    });

    expect(result.current.availableSubcategories).not.toContain("Expungement");
  });
});

describe("selectedSubcategories and selectedTags", () => {
  test("reflects active subcategory selections from the URL", () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper(
        "?subcategories=Emergency+Shelter&subcategories=Transitional+Housing",
      ),
    });

    expect(result.current.selectedSubcategories).toEqual([
      "Emergency Shelter",
      "Transitional Housing",
    ]);
  });

  test("reflects active tag selections from the URL", () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?tags=spanish"),
    });

    expect(result.current.selectedTags).toEqual(["spanish"]);
  });
});

describe("hasActiveFilters", () => {
  test("is false when no filters are selected", () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper(),
    });

    expect(result.current.hasActiveFilters).toBe(false);
  });

  test("is true when subcategories are selected", () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?subcategories=Emergency+Shelter"),
    });

    expect(result.current.hasActiveFilters).toBe(true);
  });

  test("is true when tags are selected", () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?tags=spanish"),
    });

    expect(result.current.hasActiveFilters).toBe(true);
  });

  test("is true when boroughs are selected", () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?boroughs=Manhattan"),
    });

    expect(result.current.hasActiveFilters).toBe(true);
  });
});

describe("activeFilterCount", () => {
  test("counts every selected subcategory, tag, and borough", () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper(
        "?subcategories=Emergency+Shelter&tags=spanish&boroughs=Manhattan&boroughs=Bronx",
      ),
    });

    expect(result.current.activeFilterCount).toBe(4);
  });
});

describe("toggleSubcategory", () => {
  test("adds a subcategory to the URL when toggled on", async () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper(),
    });

    await act(async () => {
      result.current.toggleSubcategory("Emergency Shelter");
    });

    expect(result.current.selectedSubcategories).toEqual(["Emergency Shelter"]);
  });

  test("removes a subcategory from the URL when toggled off", async () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?subcategories=Emergency+Shelter"),
    });

    await act(async () => {
      result.current.toggleSubcategory("Emergency Shelter");
    });

    expect(result.current.selectedSubcategories).toEqual([]);
  });

  test("keeps the selected boroughs", async () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?boroughs=Manhattan&boroughs=Bronx"),
    });

    await act(async () => {
      result.current.toggleSubcategory("Emergency Shelter");
    });

    expect(result.current.selectedBoroughs).toEqual(["Manhattan", "Bronx"]);
  });

  test("tracks the resulting filter state", async () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?tags=spanish"),
    });

    await act(async () => {
      result.current.toggleSubcategory("Emergency Shelter");
    });

    expect(trackEvent).toHaveBeenCalledExactlyOnceWith(
      "frontend_cre_filters_updated",
      {
        category: "Housing",
        subcategories: ["Emergency Shelter"],
        tags: ["spanish"],
        boroughs: [],
      },
    );
  });
});

describe("toggleTag", () => {
  test("adds a tag to the URL when toggled on", async () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper(),
    });

    await act(async () => {
      result.current.toggleTag("spanish");
    });

    expect(result.current.selectedTags).toEqual(["spanish"]);
  });

  test("removes a tag from the URL when toggled off", async () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?tags=spanish"),
    });

    await act(async () => {
      result.current.toggleTag("spanish");
    });

    expect(result.current.selectedTags).toEqual([]);
  });

  test("keeps the selected boroughs", async () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?boroughs=Manhattan&boroughs=Bronx"),
    });

    await act(async () => {
      result.current.toggleTag("spanish");
    });

    expect(result.current.selectedBoroughs).toEqual(["Manhattan", "Bronx"]);
  });

  test("tracks the resulting filter state", async () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?subcategories=Emergency+Shelter&boroughs=Manhattan"),
    });

    await act(async () => {
      result.current.toggleTag("spanish");
    });

    expect(trackEvent).toHaveBeenCalledExactlyOnceWith(
      "frontend_cre_filters_updated",
      {
        category: "Housing",
        subcategories: ["Emergency Shelter"],
        tags: ["spanish"],
        boroughs: ["Manhattan"],
      },
    );
  });
});

describe("toggleBorough", () => {
  test("adds a borough to the URL when toggled on", async () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper(),
    });

    await act(async () => {
      result.current.toggleBorough("Manhattan");
    });

    expect(result.current.selectedBoroughs).toEqual(["Manhattan"]);
  });

  test("keeps other selected boroughs when toggling one on", async () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?boroughs=Manhattan"),
    });

    await act(async () => {
      result.current.toggleBorough("Bronx");
    });

    expect(result.current.selectedBoroughs).toEqual(["Manhattan", "Bronx"]);
  });

  test("removes a borough from the URL when toggled off", async () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?boroughs=Manhattan&boroughs=Bronx"),
    });

    await act(async () => {
      result.current.toggleBorough("Manhattan");
    });

    expect(result.current.selectedBoroughs).toEqual(["Bronx"]);
  });

  test("keeps the selected subcategories and tags", async () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?subcategories=Emergency+Shelter&tags=spanish"),
    });

    await act(async () => {
      result.current.toggleBorough("Manhattan");
    });

    expect(result.current.selectedSubcategories).toEqual(["Emergency Shelter"]);
    expect(result.current.selectedTags).toEqual(["spanish"]);
  });

  test("tracks the resulting filter state", async () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?tags=spanish"),
    });

    await act(async () => {
      result.current.toggleBorough("Manhattan");
    });

    expect(trackEvent).toHaveBeenCalledExactlyOnceWith(
      "frontend_cre_filters_updated",
      {
        category: "Housing",
        subcategories: [],
        tags: ["spanish"],
        boroughs: ["Manhattan"],
      },
    );
  });
});

describe("clearFilters", () => {
  test("removes all subcategories, tags, and boroughs from the URL", async () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper(
        "?subcategories=Emergency+Shelter&tags=spanish&boroughs=Manhattan",
      ),
    });

    await act(async () => {
      result.current.clearFilters();
    });

    expect(result.current.selectedSubcategories).toEqual([]);
    expect(result.current.selectedTags).toEqual([]);
    expect(result.current.selectedBoroughs).toEqual([]);
    expect(result.current.hasActiveFilters).toBe(false);
  });

  test("tracks the category as cleared", async () => {
    const { result } = renderHook(() => useResourceFilters(resources), {
      wrapper: wrapper("?subcategories=Emergency+Shelter&tags=spanish"),
    });

    await act(async () => {
      result.current.clearFilters();
    });

    expect(trackEvent).toHaveBeenCalledExactlyOnceWith(
      "frontend_cre_filter_cleared",
      { category: "Housing" },
    );
  });
});
