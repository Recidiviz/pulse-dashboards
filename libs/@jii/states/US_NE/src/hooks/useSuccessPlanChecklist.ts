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

import { captureException } from "@sentry/react";
import {
  useMutation,
  useMutationState,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useTypedParams } from "react-router-typesafe-routes/dom";

import { useRootStore } from "~@jii/data";
import { State } from "~@jii/paths";
import { JiiResidentAppRouterOutputs } from "~@jii/trpc-types";

type SavedChecklistItems =
  JiiResidentAppRouterOutputs["state"]["usNe"]["getSuccessPlanCheckedItems"];

// Data from one act of checking or unchecking a Success Plan checklist item
type SuccessPlanCheck = {
  focusArea: string;
  item: string;
  checked: boolean;
};

const MUTATION_QUERY_KEY = "ne-success-plan-checklist";

type ChecklistItemDisplay = {
  checked: boolean;
};

// Checklist display information, grouped by focus area;
// values are themselves maps from checklist item text to display state.
// Not all checklist items might be included. Other items should display as unchecked.
type SuccessPlanChecklistState = Record<
  string,
  Record<string, ChecklistItemDisplay>
>;

/**
 * Takes:
 * - savedItems: existing checklist items, in no particular order
 * - sortedChanges: the list of all mutations from the current session,
 *    sorted from first to latest
 *
 * Calculates the statuses of checklist items as they should be displayed in the app,
 * grouped by focus area and then by item text.
 */
export function toItemState(
  savedItems: SavedChecklistItems,
  sortedChanges: SuccessPlanCheck[],
): SuccessPlanChecklistState {
  // All the states of checklist items we know about, combining
  // the items we have existing saved data for & the changes the user has made.
  // The saved data comes first so that any changes take precedence over saved data,
  // for optimistic updates.
  const allSaves = [...savedItems, ...sortedChanges];

  return allSaves.reduce<SuccessPlanChecklistState>(
    (acc, { focusArea, item, checked }) => {
      const changesForThisFocusArea = acc[focusArea];

      return {
        ...acc,
        [focusArea]: {
          ...changesForThisFocusArea,
          // This will overwrite any changes from earlier iterations, which is intentional:
          // more recent mutations should take precedence over previous mutations.
          [item]: { checked },
        },
      };
    },
    {},
  );
}

/**
 * Returns the resident's Success Plan Checklist items, and a setChecked function
 * that checks or unchecks one of them.
 */
export function useSuccessPlanChecklist() {
  const { personPseudoId } = useTypedParams(State.Resident);
  const {
    apiClient: { trpc, trpcQuerier },
  } = useRootStore();
  const queryClient = useQueryClient();

  const checklistQuery =
    trpcQuerier.state.usNe.getSuccessPlanCheckedItems.queryOptions({
      pseudonymizedId: personPseudoId,
    });
  const { data: savedItems } = useSuspenseQuery(checklistQuery);

  const { mutate } = useMutation({
    mutationKey: [MUTATION_QUERY_KEY],
    // By default, individual mutations run in parallel. Setting the mutation scope
    // means the mutations will run one at a time, in the order the user triggered them,
    // so if the user clicks an item multiple times, the database will ultimately
    // store the result from their final click.
    // See https://tanstack.com/query/latest/docs/framework/react/guides/mutations#mutation-scopes
    scope: { id: MUTATION_QUERY_KEY },
    mutationFn: (change: SuccessPlanCheck) => {
      return trpc.state.usNe.updateSuccessPlanChecklistItem.mutate({
        pseudonymizedId: personPseudoId,
        ...change,
      });
    },
    // Returning the promise keeps the mutation in `pending` state until the refetch is finished.
    // Otherwise, the mutation will change to `success` before the new value is cached,
    // and the checkbox will briefly flip back to the original state.
    // See https://tanstack.com/query/latest/docs/framework/react/guides/invalidations-from-mutations
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: checklistQuery.queryKey }),
    onError: (error) => {
      captureException(error);
    },
  });

  // All mutations that have been triggered, in order from first submitted to
  // most recently submitted.
  // See https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates
  const sortedChanges = useMutationState({
    filters: { mutationKey: [MUTATION_QUERY_KEY] },
    select: (mutation) => ({
      submittedAt: mutation.state.submittedAt,
      // This cast is safe because we know that all the variables for mutations with
      // the MUTATION_QUERY_KEY key will match the SuccessPlanCheck shape.
      change: mutation.state.variables as SuccessPlanCheck,
    }),
  })
    .sort((a, b) => a.submittedAt - b.submittedAt)
    .map(({ change }) => change);

  const itemState = toItemState(savedItems, sortedChanges);

  return {
    checklistItems: itemState,
    setChecked: ({ focusArea, item, checked }: SuccessPlanCheck) =>
      mutate({ focusArea, item, checked }),
  };
}
