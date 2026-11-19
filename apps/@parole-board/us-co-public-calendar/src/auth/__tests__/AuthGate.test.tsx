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

import { act, render, screen } from "@testing-library/react";

import { AuthGate } from "../AuthGate";
import { authorize, NOT_ALLOWED_MESSAGE } from "../authorize";

vi.mock("../authorize", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../authorize")>()),
  authorize: vi.fn(),
}));

const SETTINGS = { domain: "login.example.org", clientId: "test-client" };

function renderGate() {
  return render(
    <AuthGate settings={SETTINGS}>
      <p>The calendar</p>
    </AuthGate>,
  );
}

describe("AuthGate", () => {
  it("shows the page once Auth0 allows the visitor", async () => {
    vi.mocked(authorize).mockResolvedValue({ status: "allowed" });

    renderGate();

    expect(screen.queryByText("The calendar")).not.toBeInTheDocument();
    expect(await screen.findByText("The calendar")).toBeInTheDocument();
    expect(authorize).toHaveBeenCalledWith(SETTINGS);
  });

  it("keeps the page hidden while the visitor goes to sign in", async () => {
    vi.mocked(authorize).mockResolvedValue({ status: "checking" });

    renderGate();

    // Let authorize's answer land before checking the page is still hidden.
    await act(() => Promise.resolve());
    expect(authorize).toHaveBeenCalled();
    expect(screen.queryByText("The calendar")).not.toBeInTheDocument();
  });

  it("says why it turned the visitor away", async () => {
    vi.mocked(authorize).mockResolvedValue({
      status: "denied",
      message: NOT_ALLOWED_MESSAGE,
    });

    renderGate();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      NOT_ALLOWED_MESSAGE,
    );
    expect(screen.queryByText("The calendar")).not.toBeInTheDocument();
  });

  it("reports a failed sign-in instead of waiting forever", async () => {
    vi.mocked(authorize).mockRejectedValue(new Error("Network down"));

    renderGate();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Sign-in failed: Network down",
    );
  });
});
