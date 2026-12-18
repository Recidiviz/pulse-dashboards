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

import { render, screen } from "@testing-library/react";

import { palette } from "../../../styles";
import { PIIStatusPill } from "../PIIStatusPill";

describe("PIIStatusPill", () => {
  it("shows a green pill when PII is masked", () => {
    render(<PIIStatusPill masked />);

    expect(screen.getByText("PII masked")).toHaveStyle({
      "background-color": palette.pine4,
    });
  });

  it("shows a red pill when PII is visible", () => {
    render(<PIIStatusPill masked={false} />);

    expect(screen.getByText("All PII visible")).toHaveStyle({
      "background-color": palette.data.crimson2,
    });
  });

  it("shows a custom label in place of the default", () => {
    render(<PIIStatusPill masked label="PII partially masked" />);

    expect(screen.getByText("PII partially masked")).toBeInTheDocument();
    expect(screen.queryByText("PII masked")).not.toBeInTheDocument();
  });
});
