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

import { ErrorMessage } from "../ErrorMessage";

test("keeps a message with a link in one element beside the icon, so it wraps as one sentence", () => {
  render(
    <ErrorMessage>
      Try again, or contact <a href="mailto:x@example.com">x@example.com</a> if
      this keeps happening.
    </ErrorMessage>,
  );
  const row = screen.getByRole("alert");

  // The row is a flex container, so each of its direct children is laid out
  // as its own column.
  expect(row.childNodes).toHaveLength(2);
  expect(row.lastElementChild).toContainElement(screen.getByRole("link"));
});
