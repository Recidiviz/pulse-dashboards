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
import {
  DocumentData,
  onSnapshot,
  Query,
  Unsubscribe,
} from "firebase/firestore";
import { observable, runInAction } from "mobx";

import { FirestoreSubscription } from "./FirestoreSubscription";

/**
 * Subscribes to every document a query returns, such as every document in a
 * collection, and holds each document's data keyed by its id, for readers
 * that tell documents apart by id. The data is undefined until the first
 * snapshot arrives. Unlike FirestoreQuerySubscription, it neither transforms
 * nor validates the documents.
 */
export class DocumentsByIdSubscription extends FirestoreSubscription<
  Record<string, DocumentData> | undefined
> {
  constructor(readonly dataSource: Query) {
    // A ref, so the documents' Timestamps and nested values stay as Firestore
    // returns them rather than becoming MobX observables.
    super(undefined, observable.ref);
  }

  protected startSnapshotListener(): Unsubscribe {
    return onSnapshot(
      this.dataSource,
      (snapshot) =>
        runInAction(() => {
          this.data = Object.fromEntries(
            snapshot.docs.map((doc) => [
              doc.id,
              doc.data({ serverTimestamps: "estimate" }),
            ]),
          );
          this.hydrationState = { status: "hydrated" };
        }),
      (error) => {
        runInAction(() => {
          this.hydrationState = { status: "failed", error };
        });
        Sentry.captureException(error);
      },
    );
  }
}
