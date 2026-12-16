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

import { useRootStore } from "../../../components/StoreProvider";
import { Opportunity } from "../../../WorkflowsStore";
import { useTrackListViewedOnce } from "../useTrackListViewedOnce";

vi.mock("../../../components/StoreProvider");

let searchStore: { selectedSearchIds: string[] };

function makeOpportunity(selectId = "opp-1", tab = "Eligible Now") {
  return {
    type: "earnedDischarge",
    selectId,
    tabTitle: () => tab,
    trackListViewed: vi.fn(),
  } as unknown as Opportunity;
}

beforeEach(() => {
  searchStore = { selectedSearchIds: ["facility-1"] };
  vi.mocked(useRootStore, { partial: true }).mockReturnValue({
    workflowsStore: { searchStore },
  } as unknown as ReturnType<typeof useRootStore>);
});

test("tracks an opportunity once however many times its row renders", () => {
  const { result } = renderHook(() => useTrackListViewedOnce());
  const opportunity = makeOpportunity();

  result.current(opportunity);
  result.current(opportunity);
  result.current(opportunity);

  expect(opportunity.trackListViewed).toHaveBeenCalledOnce();
});

test("tracks each opportunity in the list", () => {
  const { result } = renderHook(() => useTrackListViewedOnce());
  const first = makeOpportunity("opp-1");
  const second = makeOpportunity("opp-2");

  result.current(first);
  result.current(second);

  expect(first.trackListViewed).toHaveBeenCalledOnce();
  expect(second.trackListViewed).toHaveBeenCalledOnce();
});

test("tracks again when the opportunity moves to another tab", () => {
  const { result } = renderHook(() => useTrackListViewedOnce());
  const opportunity = makeOpportunity();

  result.current(opportunity);
  opportunity.tabTitle = () => "Snoozed";
  result.current(opportunity);

  expect(opportunity.trackListViewed).toHaveBeenCalledTimes(2);
});

test("tracks again when the selected caseloads change", () => {
  const { result } = renderHook(() => useTrackListViewedOnce());
  const opportunity = makeOpportunity();

  result.current(opportunity);
  searchStore.selectedSearchIds = ["facility-2"];
  result.current(opportunity);

  expect(opportunity.trackListViewed).toHaveBeenCalledTimes(2);
});

test("a new list view tracks again", () => {
  const opportunity = makeOpportunity();
  const first = renderHook(() => useTrackListViewedOnce());
  first.result.current(opportunity);
  first.unmount();

  const second = renderHook(() => useTrackListViewedOnce());
  second.result.current(opportunity);

  expect(opportunity.trackListViewed).toHaveBeenCalledTimes(2);
});
