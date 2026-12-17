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

import { RetryOrContact } from "../ReportModalParts";

test("RetryOrContact appends the retry and feedback@ next step after its message", () => {
  render(<RetryOrContact>The report wasn't submitted.</RetryOrContact>);

  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent("The report wasn't submitted.");
  expect(alert).toHaveTextContent("Try again");
  expect(
    screen.getByRole("link", { name: "feedback@recidiviz.org" }),
  ).toHaveAttribute("href", "mailto:feedback@recidiviz.org");
});
