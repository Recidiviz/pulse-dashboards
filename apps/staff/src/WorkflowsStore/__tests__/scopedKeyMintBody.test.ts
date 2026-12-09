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

import { describe, expect, test } from "vitest";

import { scopedKeyMintBody } from "../scopedKeyMintBody";

function rootStore(isImpersonating: boolean) {
  return {
    isImpersonating,
    userStore: { userEmail: "officer.synthetic@example.com" },
  };
}

describe("scopedKeyMintBody", () => {
  test("sends only the system for a user who is not impersonating", () => {
    expect(scopedKeyMintBody(rootStore(false), "SUPERVISION")).toEqual({
      system: "SUPERVISION",
    });
  });

  test("sends the impersonated email while impersonating", () => {
    expect(scopedKeyMintBody(rootStore(true), "ALL")).toEqual({
      system: "ALL",
      impersonatedEmail: "officer.synthetic@example.com",
    });
  });
});
