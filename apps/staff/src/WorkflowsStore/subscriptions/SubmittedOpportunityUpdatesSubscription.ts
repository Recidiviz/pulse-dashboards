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

import { Query, QuerySnapshot } from "firebase/firestore";
import { computed, makeObservable, override } from "mobx";

import { OpportunityType } from "~datatypes";

import { RootStore } from "../../RootStore";
import { FirestoreQuerySubscription } from "./FirestoreQuerySubscription";

type SubmittedUpdate = { recordId: string };

/**
 * Listens for the people in the current state who have a submitted update for
 * one opportunity type. Each entry in data is one such update, identified by
 * the record id of the person it belongs to.
 */
export class SubmittedOpportunityUpdatesSubscription extends FirestoreQuerySubscription<SubmittedUpdate> {
  constructor(
    private rootStore: RootStore,
    private opportunityType: OpportunityType,
  ) {
    super();
    makeObservable<this, "updateData">(this, {
      updateData: override,
      recordIds: computed,
    });
  }

  get dataSource(): Query | undefined {
    const stateCode = this.rootStore.currentTenantId;
    if (!stateCode) return;
    return this.rootStore.firestoreStore.submittedOpportunityUpdatesQuery(
      stateCode,
      this.opportunityType,
    );
  }

  /**
   * Returns the record ids of the people with a submitted update.
   */
  get recordIds(): Set<string> {
    return new Set(this.data.map(({ recordId }) => recordId));
  }

  /**
   * Keeps each update's record id, which is the id of its grandparent
   * document rather than a field on the update.
   */
  protected override updateData(snapshot: QuerySnapshot | undefined): void {
    if (!snapshot) {
      super.updateData(undefined);
      return;
    }
    this.data = snapshot.docs.flatMap((doc) => {
      const recordId = doc.ref.parent.parent?.id;
      return recordId ? [{ recordId }] : [];
    });
    this.hydrationState = { status: "hydrated" };
  }
}
