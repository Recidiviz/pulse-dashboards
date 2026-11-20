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

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import toast from "react-hot-toast";

import { EmploymentHistory } from "../constants";
import { EmploymentHistoryItem } from "../EmploymentHistoryItem";

vi.mock("react-hot-toast", () => ({
  default: Object.assign(vi.fn(), { error: vi.fn(), dismiss: vi.fn() }),
}));

const history: EmploymentHistory = {
  id: "employment-1",
  createdAt: new Date("2026-01-01"),
  employerName: "Synthetic Employer",
  startDate: null,
  endDate: null,
  verifiedByReportAuthor: null,
  importedFromDOC: false,
};

function renderItem(onDelete: (id: string) => Promise<boolean>) {
  render(
    <EmploymentHistoryItem
      history={history}
      onEdit={vi.fn()}
      onDelete={onDelete}
      onUndo={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByLabelText("Delete employment record"));
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("deleting an employment record", () => {
  it("offers an undo once the record is deleted", async () => {
    const onDelete = vi.fn().mockResolvedValue(true);
    renderItem(onDelete);

    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(onDelete).toHaveBeenCalledWith(history.id);
  });

  it("offers no undo when the SAR locked and nothing was deleted", async () => {
    const onDelete = vi.fn().mockResolvedValue(false);
    renderItem(onDelete);

    await waitFor(() => expect(onDelete).toHaveBeenCalledWith(history.id));
    expect(toast).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });
});
