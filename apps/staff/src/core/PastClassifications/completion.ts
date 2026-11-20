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

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { inferRouterInputs } from "@trpc/server";

import type { RouterByModule } from "~@modules-server/trpc-types";
import { useModuleTrpcQuerier } from "~trpc-client-utils";

import { Opportunity } from "../../WorkflowsStore";

type CompleteInput = inferRouterInputs<
  RouterByModule["Classification"]
>["complete"];

/** What a state's builder produces; the dialog adds the idempotency key. */
export type ClassificationCompletion = Omit<CompleteInput, "idempotencyKey">;

type CompleteVariables = {
  /** Runs inside the mutation, so a throw fails it like a failed save. */
  buildCompletion: () => ClassificationCompletion;
  idempotencyKey: string;
};

/**
 * Returns the local calendar date of date as UTC midnight, the form the
 * module's assessmentDate column stores.
 */
export function toAssessmentDate(date: Date): Date {
  return new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
}

/**
 * Saves a completed classification to the Classification module, then marks
 * the opportunity completed in Firestore. The module is the system of
 * record, so Firestore is only updated once the save succeeds. Retrying with
 * the same idempotencyKey after a failure never saves a second copy.
 */
export function useCompleteClassification(opportunity: Opportunity) {
  const querier = useModuleTrpcQuerier("Classification");
  const queryClient = useQueryClient();
  const { mutateAsync } = useMutation(querier.complete.mutationOptions());

  return useMutation({
    mutationFn: async ({
      buildCompletion,
      idempotencyKey,
    }: CompleteVariables) => {
      const saved = await mutateAsync({ ...buildCompletion(), idempotencyKey });
      // Best effort and not awaited, since the module already holds the record.
      // A classification can be finalized for someone marked ineligible, and
      // finalizing it completes the opportunity either way.
      opportunity.setCompletedClearingDenial();
      return saved;
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: querier.listForResident.pathKey(),
      }),
  });
}
