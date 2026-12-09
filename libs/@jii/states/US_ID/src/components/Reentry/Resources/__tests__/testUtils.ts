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

import { ResourceSummary } from "../types";

export function makeResource(
  locationId: number,
  overrides: Partial<ResourceSummary> = {},
): ResourceSummary {
  return {
    locationId,
    organizationId: 1,
    name: `Example House ${locationId}`,
    city: "Boise",
    tags: [],
    categories: [],
    ...overrides,
  };
}

const transitionalHouse = [
  { category: "Housing", subcategory: "Transitional House" },
];

export const hilltopHouse = makeResource(1, {
  name: "Hilltop House",
  city: "Boise",
  tags: ["Men", "Riders Accepted", "Violence history accepted"],
  categories: transitionalHouse,
});

export const riversideHouse = makeResource(2, {
  name: "Riverside House",
  city: "Nampa",
  tags: [
    "Women",
    "Riders Accepted",
    "Sex Offenders Accepted",
    "Violence history accepted",
    "Faith-based",
  ],
  categories: transitionalHouse,
});

export const aspenShelter = makeResource(3, {
  name: "Aspen Shelter",
  city: "Boise",
  tags: ["Co-ed", "Riders Accepted"],
  categories: [{ category: "Housing", subcategory: "Shelter" }],
});

export const HOUSES = [hilltopHouse, riversideHouse, aspenShelter];
