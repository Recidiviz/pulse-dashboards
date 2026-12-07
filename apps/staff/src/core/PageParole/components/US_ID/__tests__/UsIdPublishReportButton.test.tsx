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
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ReactModal from "react-modal";

import {
  PUBLISH_FAILED_MESSAGE,
  UsIdPublishReportButton,
} from "../UsIdPublishReportButton";

vi.mock("@sentry/react", () => ({ captureException: vi.fn() }));

beforeAll(() => {
  ReactModal.setAppElement(document.createElement("div"));
});

function renderButton({
  disabled = false,
  onPublish = vi.fn().mockResolvedValue(undefined),
}: {
  disabled?: boolean;
  onPublish?: () => Promise<void>;
} = {}) {
  render(<UsIdPublishReportButton disabled={disabled} onPublish={onPublish} />);
  return { onPublish };
}

describe("UsIdPublishReportButton", () => {
  it("publishes only once the PHI confirms", async () => {
    const user = userEvent.setup();
    const { onPublish } = renderButton();

    await user.click(screen.getByRole("button", { name: "Publish Report" }));

    expect(onPublish).not.toHaveBeenCalled();
    expect(
      screen.getByRole("dialog", { name: "Publish this report?" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Publish" }));

    expect(onPublish).toHaveBeenCalledTimes(1);
  });

  it("closes without publishing when the PHI cancels", async () => {
    const user = userEvent.setup();
    const { onPublish } = renderButton();

    await user.click(screen.getByRole("button", { name: "Publish Report" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onPublish).not.toHaveBeenCalled();
    // The dialog closes after its animation.
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("closes the dialog once publishing resolves, even if the report stays in progress", async () => {
    const user = userEvent.setup();
    // As when FirestoreStore skips the write for an impersonator.
    renderButton();

    await user.click(screen.getByRole("button", { name: "Publish Report" }));
    await user.click(screen.getByRole("button", { name: "Publish" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole("button", { name: "Publish Report" }),
    ).toBeEnabled();
  });

  it("keeps the dialog's buttons disabled while the report publishes", async () => {
    const user = userEvent.setup();
    renderButton({ onPublish: () => new Promise(() => undefined) });

    await user.click(screen.getByRole("button", { name: "Publish Report" }));
    await user.click(screen.getByRole("button", { name: "Publish" }));

    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Close" })).toBeDisabled();
  });

  it("says so when publishing fails, and lets the PHI try again", async () => {
    const user = userEvent.setup();
    const error = new Error("permission denied");
    renderButton({ onPublish: vi.fn().mockRejectedValue(error) });

    await user.click(screen.getByRole("button", { name: "Publish Report" }));
    await user.click(screen.getByRole("button", { name: "Publish" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      PUBLISH_FAILED_MESSAGE,
    );
    expect(vi.mocked(captureException)).toHaveBeenCalledWith(error);
    // The dialog closes after its animation.
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole("button", { name: "Publish Report" }),
    ).toBeEnabled();
  });

  it("stays disabled while the report can't be published", () => {
    renderButton({ disabled: true });

    expect(
      screen.getByRole("button", { name: "Publish Report" }),
    ).toBeDisabled();
  });
});
