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

import { toCityOnlyLocations } from "./helpers";
import { organizationApiSchema } from "./types";

describe("toCityOnlyLocations", () => {
  test("flattens every organization's locations into records with only resident-safe fields", () => {
    const organizations = [
      organizationApiSchema.parse({
        id: 1,
        name: "Grace House",
        attributes: {},
        primary_contact_value: "208-555-0100",
        addresses: [
          {
            id: 10,
            address: "10 Example St, Boise, ID 83702",
            localities: { city: "Boise" },
          },
          {
            id: 11,
            address: "11 Example St, Nampa, ID 83651",
            localities: { city: "Nampa" },
          },
        ],
      }),
      organizationApiSchema.parse({
        id: 2,
        name: "New Hope",
        attributes: {},
        addresses: [
          {
            id: 20,
            address: "20 Example St, Caldwell, ID 83605",
            localities: { city: "Caldwell" },
          },
        ],
      }),
    ];

    expect(toCityOnlyLocations(organizations)).toEqual([
      {
        locationId: 10,
        organizationId: 1,
        name: "Grace House - Boise",
        city: "Boise",
        tags: [],
        categories: [],
      },
      {
        locationId: 11,
        organizationId: 1,
        name: "Grace House - Nampa",
        city: "Nampa",
        tags: [],
        categories: [],
      },
      {
        locationId: 20,
        organizationId: 2,
        name: "New Hope - Caldwell",
        city: "Caldwell",
        tags: [],
        categories: [],
      },
    ]);
  });

  test("names a location with no city after its provider alone", () => {
    const organization = organizationApiSchema.parse({
      id: 1,
      name: "Grace House",
      attributes: {},
      addresses: [
        {
          id: 10,
          address: "10 Example St, Boise, ID 83702",
          localities: {},
        },
      ],
    });

    const [location] = toCityOnlyLocations([organization]);

    expect(location?.name).toBe("Grace House");
  });

  test("adds the location number only when a provider has more than one location in a city", () => {
    const organizations = [
      organizationApiSchema.parse({
        id: 1,
        name: "Mountain Top",
        attributes: {},
        addresses: [
          // Listed out of order to show the number comes from location_number, not position
          {
            id: 10,
            address: "10 Example St, Post Falls, ID 83854",
            localities: { city: "Post Falls" },
            attributes: { location_number: 2 },
          },
          {
            id: 11,
            address: "11 Example St, Post Falls, ID 83854",
            localities: { city: "Post Falls" },
            attributes: { location_number: 1 },
          },
          {
            id: 12,
            address: "12 Example St, Hayden, ID 83835",
            localities: { city: "Hayden" },
            attributes: { location_number: 1 },
          },
        ],
      }),
      organizationApiSchema.parse({
        id: 2,
        name: "New Hope",
        attributes: {},
        addresses: [
          {
            id: 20,
            address: "20 Example St, Post Falls, ID 83854",
            localities: { city: "Post Falls" },
            attributes: { location_number: 1 },
          },
        ],
      }),
    ];

    const names = toCityOnlyLocations(organizations).map(({ name }) => name);

    expect(names).toEqual([
      "Mountain Top - Post Falls #2",
      "Mountain Top - Post Falls #1",
      "Mountain Top - Hayden",
      "New Hope - Post Falls",
    ]);
  });

  test("uses a location's own tags over its organization's, capitalized and sorted", () => {
    const organization = organizationApiSchema.parse({
      id: 1,
      name: "Grace House",
      attributes: { tags: ["Spanish"] },
      addresses: [
        {
          id: 10,
          address: "10 Example St, Boise, ID 83702",
          localities: { city: "Boise" },
          attributes: { tags: ["women", "Faith-based"] },
        },
      ],
    });

    const [location] = toCityOnlyLocations([organization]);

    expect(location?.tags).toEqual(["Faith-based", "Women"]);
  });

  test("falls back to the organization's tags when a location has none", () => {
    const organization = organizationApiSchema.parse({
      id: 1,
      name: "Grace House",
      attributes: { tags: ["spanish"] },
      addresses: [
        {
          id: 10,
          address: "10 Example St, Boise, ID 83702",
          localities: { city: "Boise" },
          attributes: {},
        },
      ],
    });

    const [location] = toCityOnlyLocations([organization]);

    expect(location?.tags).toEqual(["Spanish"]);
  });

  test("uses a location's own categories over its organization's", () => {
    const organization = organizationApiSchema.parse({
      id: 1,
      name: "Grace House",
      attributes: {
        categorizations: [
          { section: "Employment", subsection: "Job Training" },
        ],
      },
      addresses: [
        {
          id: 10,
          address: "10 Example St, Boise, ID 83702",
          localities: { city: "Boise" },
          attributes: {
            categorizations: [
              { section: "Housing", subsection: "Transitional House" },
            ],
          },
        },
      ],
    });

    const [location] = toCityOnlyLocations([organization]);

    expect(location?.categories).toEqual([
      { category: "Housing", subcategory: "Transitional House" },
    ]);
  });

  test("falls back to the organization's categories for data that keeps them on the organization", () => {
    const organization = organizationApiSchema.parse({
      id: 1,
      name: "Grace House",
      attributes: {
        categorizations: [
          { section: "Employment", subsection: "Job Training" },
        ],
      },
      addresses: [
        {
          id: 10,
          address: "10 Example St, Boise, ID 83702",
          localities: { city: "Boise" },
          attributes: {},
        },
      ],
    });

    const [location] = toCityOnlyLocations([organization]);

    expect(location?.categories).toEqual([
      { category: "Employment", subcategory: "Job Training" },
    ]);
  });
});
