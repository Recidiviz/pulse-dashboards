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

import { EdovoLandingPage } from "~@jii/paths";

import { scrubEdovoToken, scrubEdovoTokenDeep } from "./scrubEdovoToken";

// shaped like a compact JWE: five base64url segments joined by dots
const TOKEN = "eyJhbGciOiJSU0EifQ.a1b2-c3_d4.ivIV.cipher-text_.tagTAG";

describe("scrubEdovoToken", () => {
  test("scrubs the path the app builds for the Edovo landing page", () => {
    const path = EdovoLandingPage.buildPath({ token: TOKEN });

    expect(path).toContain(TOKEN);
    expect(scrubEdovoToken(path)).toBe("/edovo/[token]");
  });

  test.each([
    [
      `https://jii.example.com/edovo/${TOKEN}`,
      "https://jii.example.com/edovo/[token]",
    ],
    [
      `/edovo/${TOKEN}?sessionResumeId=abc`,
      "/edovo/[token]?sessionResumeId=abc",
    ],
    [`/edovo/${TOKEN}#hash`, "/edovo/[token]#hash"],
    [
      `Navigated from /edovo/${TOKEN} to /`,
      "Navigated from /edovo/[token] to /",
    ],
  ])("scrubs %s", (input, expected) => {
    expect(scrubEdovoToken(input)).toBe(expected);
  });

  test.each([
    "/US_AR/residents/abc/programs/on-my-tablet",
    "https://edovo.jii.example.com/US_AR",
    "/edovo",
  ])("leaves %s alone", (input) => {
    expect(scrubEdovoToken(input)).toBe(input);
  });
});

describe("scrubEdovoTokenDeep", () => {
  test("scrubs strings at any depth without mutating the input", () => {
    const input = {
      request: { url: `https://jii.example.com/edovo/${TOKEN}` },
      breadcrumbs: [
        {
          category: "navigation",
          data: { from: `/edovo/${TOKEN}`, to: "/US_AR" },
        },
      ],
      count: 3,
      flag: true,
      missing: null,
    };

    const output = scrubEdovoTokenDeep(input);

    expect(JSON.stringify(output)).not.toContain(TOKEN);
    expect(output).toEqual({
      request: { url: "https://jii.example.com/edovo/[token]" },
      breadcrumbs: [
        {
          category: "navigation",
          data: { from: "/edovo/[token]", to: "/US_AR" },
        },
      ],
      count: 3,
      flag: true,
      missing: null,
    });
    expect(input.request.url).toContain(TOKEN);
  });
});
