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
  classificationTypeLabel,
  pastClassificationsConfigFor,
} from "../config";

describe("classificationTypeLabel", () => {
  const config = pastClassificationsConfigFor("US_MI");

  test.each([
    ["INITIAL", "Initial"],
    ["ANNUAL", "Annual"],
    ["CUSTODY_LEVEL_DOWNGRADE", "Custody level downgrade"],
    ["SPECIAL_CUSTODY_LEVEL_UPGRADE", "Special custody level upgrade"],
  ])("labels a Michigan %s classification %s", (type, label) => {
    expect(config && classificationTypeLabel(config, type)).toBe(label);
  });

  test.each(["NEW_TYPE", "constructor"])(
    "falls back to the raw type for %s",
    (type) => {
      expect(config && classificationTypeLabel(config, type)).toBe(type);
    },
  );
});
