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

import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";

import { OffenseInformationInput } from "~datatypes";

import { resolveOffenseInformation } from "../../../../../ParoleStore/report/offenseInformation";
import { MISSING_VALUE_TEXT } from "../report/constants";
import { UsIdCaseDetails } from "../UsIdCaseDetails";

const phiEdit = <T,>(value: T) => ({
  value,
  updatedBy: "phi@example.com",
  updatedAt: new Date("2026-11-12T15:00:00Z"),
});

function renderCaseDetails({
  mode = "EDIT",
  input,
}: {
  mode?: "EDIT" | "READ";
  input?: OffenseInformationInput;
} = {}) {
  const onSavePsychologicalEvaluation = vi.fn().mockResolvedValue(undefined);
  const onSaveVictim = vi.fn().mockResolvedValue(undefined);
  render(
    <UsIdCaseDetails
      mode={mode}
      fields={resolveOffenseInformation([], input).fields}
      onSavePsychologicalEvaluation={onSavePsychologicalEvaluation}
      onSaveVictim={onSaveVictim}
    />,
  );
  return { onSavePsychologicalEvaluation, onSaveVictim };
}

describe("UsIdCaseDetails", () => {
  it("labels both dropdowns and starts them unset, since Atlas has neither answer", () => {
    renderCaseDetails();

    expect(screen.getByText("Case Details")).toBeInTheDocument();
    expect(screen.getByText("Psychological Evaluation")).toBeInTheDocument();
    expect(screen.getByText("Victim")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Psychological Evaluation: Select" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Victim: Select" }),
    ).toBeInTheDocument();
  });

  it("offers Yes and No for Psychological Evaluation and saves the PHI's pick", async () => {
    const { onSavePsychologicalEvaluation, onSaveVictim } = renderCaseDetails();

    fireEvent.click(
      screen.getByRole("button", { name: "Psychological Evaluation: Select" }),
    );
    const menu = screen.getByRole("menu", { name: "Psychological Evaluation" });
    expect(within(menu).getByText("No")).toBeInTheDocument();
    fireEvent.click(within(menu).getByText("Yes"));

    await waitFor(() =>
      expect(onSavePsychologicalEvaluation).toHaveBeenCalledWith("YES"),
    );
    expect(onSaveVictim).not.toHaveBeenCalled();
  });

  it("offers Yes and No for Victim and saves the PHI's pick", async () => {
    const { onSaveVictim } = renderCaseDetails();

    fireEvent.click(screen.getByRole("button", { name: "Victim: Select" }));
    const menu = screen.getByRole("menu", { name: "Victim" });
    expect(within(menu).getByText("Yes")).toBeInTheDocument();
    fireEvent.click(within(menu).getByText("No"));

    await waitFor(() => expect(onSaveVictim).toHaveBeenCalledWith("NO"));
  });

  it("shows the answers the PHI saved", () => {
    renderCaseDetails({
      input: {
        fields: {
          psychologicalEvaluation: phiEdit("NO" as const),
          victim: phiEdit("YES" as const),
        },
      },
    });

    expect(
      screen.getByRole("button", { name: "Psychological Evaluation: No" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Victim: Yes" }),
    ).toBeInTheDocument();
  });

  it("shows the answers as text in read mode, and an unset one as missing", () => {
    renderCaseDetails({
      mode: "READ",
      input: { fields: { victim: phiEdit("NO" as const) } },
    });

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText("No")).toBeInTheDocument();
    expect(screen.getByText(MISSING_VALUE_TEXT)).toBeInTheDocument();
  });
});
