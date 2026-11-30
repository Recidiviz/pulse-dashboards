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

import { withLocationContactPhone } from "../housingProviderContact";

describe("withLocationContactPhone", () => {
  it("prefers the location's own phone over the org contact's", () => {
    expect(
      withLocationContactPhone(
        {
          contactName: "Jane Doe",
          email: "jane@example.com",
          contactPhone: "208-555-0100",
        },
        "208-555-9999",
      ),
    ).toEqual({
      contactName: "Jane Doe",
      email: "jane@example.com",
      contactPhone: "208-555-9999",
    });
  });

  it("falls back to the org contact's phone when the location has none", () => {
    expect(
      withLocationContactPhone(
        {
          contactName: "Jane Doe",
          email: "jane@example.com",
          contactPhone: "208-555-0100",
        },
        null,
      ),
    ).toEqual({
      contactName: "Jane Doe",
      email: "jane@example.com",
      contactPhone: "208-555-0100",
    });
  });

  it("surfaces the location's phone alone when the org has no assigned user", () => {
    // A CSV row can carry a phone with a blank contact email (parseProviderCsv
    // skips contact creation for that row), leaving the organization with no
    // HousingProviderUser. The address's own number must still reach staff.
    expect(withLocationContactPhone(null, "208-555-9999")).toEqual({
      contactName: null,
      email: null,
      contactPhone: "208-555-9999",
    });
  });

  it("stays null when there is neither an org contact nor a location phone", () => {
    expect(withLocationContactPhone(null, null)).toBeNull();
  });
});
