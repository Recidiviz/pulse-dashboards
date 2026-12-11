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

import { renderHook } from "@testing-library/react";

import {
  HOUSES,
  riversideHouse,
} from "../../components/Reentry/Resources/__tests__/testUtils";
import { useResource } from "../useResource";
import { useResources } from "../useResources";

vi.mock("../useResources", () => ({ useResources: vi.fn() }));

beforeEach(() => {
  vi.mocked(useResources).mockReturnValue(HOUSES);
});

test("returns the resource with the locationId", () => {
  const { result } = renderHook(() => useResource(riversideHouse.locationId));

  expect(result.current).toBe(riversideHouse);
});

test("throws for a locationId that isn't in the resources", () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);

  expect(() => renderHook(() => useResource(999))).toThrow(
    "No resource with locationId 999",
  );
});
