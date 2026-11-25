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

import { onSnapshot } from "firebase/firestore";
import { autorun, observable } from "mobx";
import { Mock } from "vitest";

import { RootStore } from "../../../RootStore";
import { SubmittedOpportunityUpdatesStore } from "../SubmittedOpportunityUpdatesStore";

vi.mock("firebase/firestore");

const onSnapshotMock = onSnapshot as Mock;
const unsubscribe = vi.fn();
const submittedOpportunityUpdatesQuery = vi.fn(
  (stateCode: string, opportunityType: string) =>
    `${stateCode}/${opportunityType}`,
);

/** A snapshot of update documents belonging to the given record ids. */
function snapshotOf(recordIds: string[]) {
  return {
    docs: recordIds.map((id) => ({ ref: { parent: { parent: { id } } } })),
  };
}

/** Delivers a snapshot, or an error, to the most recent listener. */
function deliver(snapshot: ReturnType<typeof snapshotOf>) {
  onSnapshotMock.mock.lastCall?.[1](snapshot);
}
function fail(error: Error) {
  onSnapshotMock.mock.lastCall?.[2](error);
}

function storeFor(currentTenantId: string | undefined) {
  return new SubmittedOpportunityUpdatesStore(
    observable({
      currentTenantId,
      firestoreStore: { submittedOpportunityUpdatesQuery },
    }) as unknown as RootStore,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  onSnapshotMock.mockReturnValue(unsubscribe);
  submittedOpportunityUpdatesQuery.mockImplementation(
    (stateCode, opportunityType) => `${stateCode}/${opportunityType}`,
  );
});

test("holds the record ids once the first results arrive", async () => {
  const store = storeFor("US_MI");
  expect(store.hydrationStateFor(["LSU"])).toEqual({
    status: "needs hydration",
  });

  const loaded = store.load("LSU");
  expect(onSnapshotMock).toHaveBeenCalledWith(
    "US_MI/LSU",
    expect.any(Function),
    expect.any(Function),
  );
  expect(store.hydrationStateFor(["LSU"])).toEqual({ status: "loading" });
  expect(store.recordIdsFor("LSU")).toBeUndefined();

  deliver(snapshotOf(["us_mi_001", "us_mi_002"]));
  await loaded;

  expect(store.recordIdsFor("LSU")).toEqual(
    new Set(["us_mi_001", "us_mi_002"]),
  );
  expect(store.hydrationStateFor(["LSU"])).toEqual({ status: "hydrated" });
});

test("picks up updates submitted after the first results", async () => {
  const store = storeFor("US_MI");
  const loaded = store.load("LSU");
  deliver(snapshotOf(["us_mi_001"]));
  await loaded;

  deliver(snapshotOf(["us_mi_001", "us_mi_002"]));

  expect(store.recordIdsFor("LSU")).toEqual(
    new Set(["us_mi_001", "us_mi_002"]),
  );
});

test("observers see new results", async () => {
  const store = storeFor("US_MI");
  const sizes: Array<number | undefined> = [];
  const dispose = autorun(() => sizes.push(store.recordIdsFor("LSU")?.size));

  const loaded = store.load("LSU");
  deliver(snapshotOf(["us_mi_001"]));
  await loaded;
  deliver(snapshotOf(["us_mi_001", "us_mi_002"]));
  dispose();

  expect(sizes.slice(-2)).toEqual([1, 2]);
});

test("listens once per type however often it is loaded", async () => {
  const store = storeFor("US_MI");

  const loaded = store.load("LSU");
  deliver(snapshotOf([]));
  await loaded;
  await store.load("LSU");

  expect(onSnapshotMock).toHaveBeenCalledOnce();
});

test("treats a failed listener as nobody", async () => {
  const store = storeFor("US_MI");

  const loaded = store.load("LSU");
  fail(new Error("missing index"));
  await loaded;

  expect(store.recordIdsFor("LSU")).toEqual(new Set());
  expect(store.hydrationStateFor(["LSU"])).toEqual({ status: "hydrated" });
});

test("stops listening and forgets the results on reset", async () => {
  const store = storeFor("US_MI");
  const loaded = store.load("LSU");
  deliver(snapshotOf(["us_mi_001"]));
  await loaded;

  store.reset();

  expect(unsubscribe).toHaveBeenCalled();
  expect(store.recordIdsFor("LSU")).toBeUndefined();
});

test("listens to nothing without a tenant", async () => {
  await storeFor(undefined).load("LSU");

  expect(onSnapshotMock).not.toHaveBeenCalled();
});
