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

import { EMPTY_FILTER_SELECTION } from "../../components/Reentry/Resources/constants";
import { useFilterDraft } from "../useFilterDraft";

const appliedSelection = { ...EMPTY_FILTER_SELECTION, cities: ["Boise"] };

test("starts from the applied selection with no changes", () => {
  const { result } = renderHook(() => useFilterDraft(appliedSelection));

  expect(result.current.draft).toEqual(appliedSelection);
  expect(result.current.isSelected("cities", "Boise")).toBe(true);
  expect(result.current.draftCount).toBe(1);
  expect(result.current.hasChanges).toBe(false);
});

test("toggle adds and removes options in the draft", () => {
  const { result } = renderHook(() => useFilterDraft(appliedSelection));

  act(() => result.current.toggle("gender", "women"));

  expect(result.current.isSelected("gender", "women")).toBe(true);
  expect(result.current.draftCount).toBe(2);
  expect(result.current.hasChanges).toBe(true);

  act(() => result.current.toggle("gender", "women"));

  expect(result.current.hasChanges).toBe(false);
});

test("clearAll empties the draft", () => {
  const { result } = renderHook(() => useFilterDraft(appliedSelection));

  act(() => result.current.clearAll());

  expect(result.current.draft).toEqual(EMPTY_FILTER_SELECTION);
  expect(result.current.draftCount).toBe(0);
  expect(result.current.hasChanges).toBe(true);
});
