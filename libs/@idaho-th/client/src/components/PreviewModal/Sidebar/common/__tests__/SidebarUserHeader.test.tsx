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

import { SidebarUserHeader } from "../SidebarUserHeader";

describe("SidebarUserHeader", () => {
  it("shows the client name without an IDOC# line when none is given", () => {
    render(<SidebarUserHeader clientName="Alice Test" />);

    expect(screen.getByText("Alice Test")).toBeInTheDocument();
    expect(screen.queryByText(/IDOC#/)).not.toBeInTheDocument();
  });

  it("shows the IDOC# next to the client name when given", () => {
    render(<SidebarUserHeader clientName="Alice Test" idocNumber="12345" />);

    expect(screen.getByText("Alice Test")).toBeInTheDocument();
    expect(screen.getByText("IDOC# 12345")).toBeInTheDocument();
  });
});
