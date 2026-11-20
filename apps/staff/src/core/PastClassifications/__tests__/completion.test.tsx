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

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import React from "react";
import { Mock } from "vitest";

import { useModuleTrpcQuerier } from "~trpc-client-utils";

import { Opportunity } from "../../../WorkflowsStore";
import { toAssessmentDate, useCompleteClassification } from "../completion";

vi.mock("~trpc-client-utils");

const useModuleTrpcQuerierMock = useModuleTrpcQuerier as Mock;

const idempotencyKey = "00000000-0000-4000-8000-000000000000";

const completion = {
  personExternalId: "000001",
  opportunityType: "usMiInitialClassificationReview2026Policy",
  assessmentDate: new Date(Date.UTC(2026, 10, 10)),
  calculatedLevel: "Level II",
  actualLevel: "Level II",
  formSchemaVersion: "US_MI_2026_V1",
  formData: {},
};

const variables = { buildCompletion: () => completion, idempotencyKey };

function setup(save: Mock) {
  useModuleTrpcQuerierMock.mockReturnValue({
    complete: { mutationOptions: () => ({ mutationFn: save }) },
    listForResident: { pathKey: () => [["Classification", "listForResident"]] },
  });
  const opportunity = {
    setCompletedClearingDenial: vi.fn(),
  } as unknown as Opportunity;
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  const { result } = renderHook(() => useCompleteClassification(opportunity), {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
  return { result, opportunity };
}

describe("useCompleteClassification", () => {
  test("marks the opportunity completed after the module saves it", async () => {
    const save = vi.fn().mockResolvedValue({ id: "form-1" });
    const { result, opportunity } = setup(save);

    act(() => result.current.mutate(variables));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(save.mock.calls[0][0]).toEqual({ ...completion, idempotencyKey });
    expect(opportunity.setCompletedClearingDenial).toHaveBeenCalledOnce();
  });

  test("leaves Firestore alone when the save fails", async () => {
    const save = vi.fn().mockRejectedValue(new Error("network"));
    const { result, opportunity } = setup(save);

    act(() => result.current.mutate(variables));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(opportunity.setCompletedClearingDenial).not.toHaveBeenCalled();
  });

  test("fails without saving when the record can't be built", async () => {
    const save = vi.fn();
    const { result, opportunity } = setup(save);

    act(() =>
      result.current.mutate({
        buildCompletion: () => {
          throw new Error("The classification form is incomplete");
        },
        idempotencyKey,
      }),
    );

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(save).not.toHaveBeenCalled();
    expect(opportunity.setCompletedClearingDenial).not.toHaveBeenCalled();
  });
});

describe("toAssessmentDate", () => {
  test("keeps the local calendar date late in the day", () => {
    expect(toAssessmentDate(new Date(2026, 10, 10, 23, 59))).toEqual(
      new Date(Date.UTC(2026, 10, 10)),
    );
  });
});
