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

import { STATUS_DISPLAY } from "../statusDisplay";

describe("STATUS_DISPLAY", () => {
  describe("SUPERVISOR_REVIEW line", () => {
    const { line } = STATUS_DISPLAY.SUPERVISOR_REVIEW;

    it.each([
      ["Sep 1, 2026", "Pat Reviewer", "Sent to Pat Reviewer on Sep 1, 2026"],
      ["Sep 1, 2026", undefined, "Sent for supervisor review on Sep 1, 2026"],
      [undefined, "Pat Reviewer", "Sent to Pat Reviewer"],
      [undefined, undefined, "Sent for supervisor review"],
    ])(
      "with date %j and supervisor %j reads %j",
      (date, supervisorName, expected) => {
        expect(
          line({ date, supervisorName, revisionsRequestedBy: undefined }),
        ).toBe(expected);
      },
    );
  });

  describe("REVISIONS_REQUESTED line", () => {
    const { line } = STATUS_DISPLAY.REVISIONS_REQUESTED;

    it("REVISIONS_REQUESTED names the sender", () => {
      expect(
        line({
          date: "Dec 14, 2026",
          supervisorName: undefined,
          revisionsRequestedBy: "Jo Supervisor",
        }),
      ).toBe("Sent back by Jo Supervisor on Dec 14, 2026");
    });

    it("REVISIONS_REQUESTED falls back without a sender", () => {
      expect(
        line({
          date: "Dec 14, 2026",
          supervisorName: "Pat Reviewer",
          revisionsRequestedBy: undefined,
        }),
      ).toBe("Sent back for revisions on Dec 14, 2026");
      expect(
        line({
          date: undefined,
          supervisorName: undefined,
          revisionsRequestedBy: undefined,
        }),
      ).toBe("Sent back for revisions");
    });
  });
});
