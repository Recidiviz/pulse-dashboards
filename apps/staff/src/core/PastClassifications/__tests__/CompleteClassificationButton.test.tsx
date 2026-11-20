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
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Mock } from "vitest";

import { useModuleTrpcQuerier } from "~trpc-client-utils";

import { Opportunity } from "../../../WorkflowsStore";
import { CompleteClassificationButton } from "../CompleteClassificationButton";
import {
  ClassificationCompletion,
  useCompleteClassification,
} from "../completion";

vi.mock("~trpc-client-utils");
vi.mock("../completion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../completion")>()),
  useCompleteClassification: vi.fn(),
}));

const useCompleteClassificationMock = useCompleteClassification as Mock;
const useModuleTrpcQuerierMock = useModuleTrpcQuerier as Mock;

const completion = {
  personExternalId: "000001",
  opportunityType: "usMiInitialClassificationReview2026Policy",
} as ClassificationCompletion;

async function openDialog() {
  await userEvent.click(
    screen.getByRole("button", { name: "Complete Classification" }),
  );
}

// react-modal listens for Escape on its content element via keyDown.
function pressEscape() {
  fireEvent.keyDown(screen.getByRole("dialog"), {
    key: "Escape",
    keyCode: 27,
    which: 27,
  });
}

function savedKeys(mutate: Mock) {
  return mutate.mock.calls.map(([variables]) => variables.idempotencyKey);
}

function renderButton(
  mutation: Record<string, unknown> = {},
  mutate: Mock = vi.fn(),
) {
  const reset = vi.fn();
  useCompleteClassificationMock.mockReturnValue({
    mutate,
    reset,
    isPending: false,
    isError: false,
    ...mutation,
  });
  render(
    <CompleteClassificationButton
      opportunity={{} as Opportunity}
      buildCompletion={() => completion}
    />,
  );
  return { mutate, reset };
}

describe("CompleteClassificationButton", () => {
  test("saves only after Confirm", async () => {
    const { mutate } = renderButton();

    await userEvent.click(
      screen.getByRole("button", { name: "Complete Classification" }),
    );
    expect(screen.getByText("Finalize classification?")).toBeInTheDocument();
    expect(
      screen.getByText(/moves to Past Classifications \[2026 Policy\]/),
    ).toBeInTheDocument();
    expect(mutate).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(mutate).toHaveBeenCalledWith(
      {
        buildCompletion: expect.any(Function),
        idempotencyKey: expect.any(String),
      },
      expect.anything(),
    );
    expect(mutate.mock.calls[0][0].buildCompletion()).toBe(completion);
  });

  test("retries a failed save with the same idempotency key", async () => {
    const { mutate } = renderButton({ isError: true });

    await userEvent.click(
      screen.getByRole("button", { name: "Complete Classification" }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "The classification could not be saved.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));

    const [first, second] = savedKeys(mutate);
    expect(first).toBe(second);
  });

  test("reopening after Cancel keeps the same idempotency key", async () => {
    const { mutate } = renderButton({ isError: true });

    await openDialog();
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await openDialog();
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));

    const [first, second] = savedKeys(mutate);
    expect(first).toBe(second);
  });

  test("closes the dialog after a successful save", async () => {
    const mutate = vi.fn((_variables, { onSuccess }) => onSuccess());
    renderButton({}, mutate);

    await openDialog();
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() =>
      expect(
        screen.queryByText("Complete classification?"),
      ).not.toBeInTheDocument(),
    );
    expect(mutate).toHaveBeenCalledTimes(1);
  });

  test("can't save again after a successful save", () => {
    renderButton({ isSuccess: true });

    expect(
      screen.getByRole("button", { name: "Complete Classification" }),
    ).toBeDisabled();
  });

  test("Escape closes the dialog", async () => {
    renderButton();

    await openDialog();
    pressEscape();

    await waitFor(() =>
      expect(
        screen.queryByText("Complete classification?"),
      ).not.toBeInTheDocument(),
    );
  });

  test("stays open while a save is pending", async () => {
    const { reset } = renderButton({ isPending: true });

    await openDialog();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    pressEscape();

    expect(screen.getByText("Complete classification?")).toBeInTheDocument();
    expect(reset).not.toHaveBeenCalled();
  });

  test("shows the save error when the record can't be built", async () => {
    const { useCompleteClassification: actualUseCompleteClassification } =
      await vi.importActual<typeof import("../completion")>("../completion");
    useCompleteClassificationMock.mockImplementation(
      actualUseCompleteClassification,
    );
    const save = vi.fn();
    useModuleTrpcQuerierMock.mockReturnValue({
      complete: { mutationOptions: () => ({ mutationFn: save }) },
      listForResident: {
        pathKey: () => [["Classification", "listForResident"]],
      },
    });
    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <CompleteClassificationButton
          opportunity={{} as Opportunity}
          buildCompletion={() => {
            throw new Error("The classification form is incomplete");
          }}
        />
      </QueryClientProvider>,
    );

    await openDialog();
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The classification could not be saved.",
    );
    expect(save).not.toHaveBeenCalled();
  });

  test("doesn't save twice while a save is pending", async () => {
    const { mutate } = renderButton({ isPending: true });

    await userEvent.click(
      screen.getByRole("button", { name: "Complete Classification" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(mutate).not.toHaveBeenCalled();
  });

  test("Cancel closes the dialog without saving", async () => {
    const { mutate, reset } = renderButton();

    await userEvent.click(
      screen.getByRole("button", { name: "Complete Classification" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(mutate).not.toHaveBeenCalled();
    expect(reset).toHaveBeenCalled();
    await waitFor(() =>
      expect(
        screen.queryByText("Complete classification?"),
      ).not.toBeInTheDocument(),
    );
  });
});
