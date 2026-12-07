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

import { UsIdPublishedReportBanner } from "../UsIdPublishedReportBanner";

describe("UsIdPublishedReportBanner", () => {
  it("says when the report was published", () => {
    render(<UsIdPublishedReportBanner publishedAt={new Date(2026, 9, 11)} />);

    expect(screen.getByRole("status")).toHaveTextContent(
      "This investigation was published on 10/11/2026 and can no longer be edited.",
    );
  });

  it("leaves the date out until the report loads", () => {
    render(<UsIdPublishedReportBanner publishedAt={undefined} />);

    expect(screen.getByRole("status")).toHaveTextContent(
      "This investigation was published and can no longer be edited.",
    );
  });
});
