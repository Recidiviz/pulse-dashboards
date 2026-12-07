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

import * as Sentry from "@sentry/react";
import { waitFor } from "@testing-library/dom";
import { FirestoreError, onSnapshot, Query } from "firebase/firestore";
import { computed } from "mobx";
import { keepAlive } from "mobx-utils";
import { Mock } from "vitest";

import { DocumentsByIdSubscription } from "../DocumentsByIdSubscription";

vi.mock("firebase/firestore");
vi.mock("@sentry/react");

const onSnapshotMock = onSnapshot as Mock;
const cancelSnapshotMock = vi.fn();

let sub: DocumentsByIdSubscription;

/**
 * Returns a function that delivers a query snapshot holding the given
 * documents, keyed by id, to the subscription's listener.
 */
function captureSnapshotHandler() {
  let onNext: (snapshot: unknown) => void = () => undefined;
  let onError: (error: FirestoreError) => void = () => undefined;
  onSnapshotMock.mockImplementation((query, next, error) => {
    onNext = next;
    onError = error;
    return cancelSnapshotMock;
  });
  return {
    receive: (docsById: Record<string, Record<string, unknown>>) =>
      onNext({
        docs: Object.entries(docsById).map(([id, data]) => ({
          id,
          data: () => data,
        })),
      }),
    fail: (error: FirestoreError) => onError(error),
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  onSnapshotMock.mockReturnValue(cancelSnapshotMock);
  sub = new DocumentsByIdSubscription(vi.fn() as unknown as Query);
});

test("holds each document's data keyed by its id", () => {
  const { receive } = captureSnapshotHandler();

  sub.subscribe();
  receive({
    manifest: { schemaVersion: 1, sectionKeys: ["summary"] },
    summary: { fields: {}, rows: [] },
  });

  expect(sub.data).toEqual({
    manifest: { schemaVersion: 1, sectionKeys: ["summary"] },
    summary: { fields: {}, rows: [] },
  });
  expect(sub.hydrationState.status).toBe("hydrated");
});

test("holds an empty object for a query with no documents", () => {
  const { receive } = captureSnapshotHandler();

  sub.subscribe();
  receive({});

  expect(sub.data).toEqual({});
});

test("is undefined before the first snapshot arrives", () => {
  captureSnapshotHandler();

  sub.hydrate();

  expect(sub.data).toBeUndefined();
  expect(sub.hydrationState.status).toBe("loading");
});

test("fails hydration when the listener errors", () => {
  const { fail } = captureSnapshotHandler();
  const error = new Error("permission denied") as FirestoreError;

  sub.subscribe();
  fail(error);

  expect(sub.hydrationState).toEqual({ status: "failed", error });
  expect(Sentry.captureException).toHaveBeenCalledWith(error);
});

test("listens while observed and stops once unobserved", async () => {
  const stopObserving = keepAlive(computed(() => sub.data));
  await waitFor(() => expect(onSnapshot).toHaveBeenCalled());

  stopObserving();
  await waitFor(() => expect(cancelSnapshotMock).toHaveBeenCalled());
});
