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

import { createI18nInstance, UsIdTFunction } from "~@jii/translation";

import {
  getKeyDetails,
  getResourceChips,
  groupResourcesBySubcategory,
  sanitizeBackTarget,
} from "../utils";
import { makeResource } from "./testUtils";

let t: UsIdTFunction;

beforeAll(async () => {
  const i18n = createI18nInstance([]);
  await i18n.changeLanguage("en");
  await i18n.loadNamespaces("US_ID");
  t = i18n.getFixedT("en", "US_ID") as unknown as UsIdTFunction;
});

describe("groupResourcesBySubcategory", () => {
  test("groups by subcategory in name order, matching the category case-insensitively", () => {
    const shelter = makeResource(1, {
      categories: [{ category: "Housing", subcategory: "Shelter" }],
    });
    const both = makeResource(2, {
      categories: [
        { category: "Housing", subcategory: "Shelter" },
        { category: "Housing", subcategory: "Transitional House" },
      ],
    });
    const employment = makeResource(3, {
      categories: [{ category: "Employment", subcategory: "Job training" }],
    });

    const resourcesBySubcategory = groupResourcesBySubcategory(
      [shelter, both, employment],
      "housing",
    );

    expect(resourcesBySubcategory).toEqual([
      ["Shelter", [shelter, both]],
      ["Transitional House", [both]],
    ]);
  });
});

describe("getResourceChips", () => {
  test("shows a chip for each tag a house has, in a fixed order", () => {
    const tags = [
      "Faith-based",
      "Sex Offenders Accepted",
      "Riders Accepted",
      "Men",
    ];

    const chips = getResourceChips(tags, t);

    expect(chips).toEqual([
      "Men",
      "Riders Accepted",
      "Sex Offenses Accepted",
      "Faith-Based",
    ]);
  });

  test("matches tags regardless of their casing", () => {
    const chips = getResourceChips(["WOMEN", "riders accepted"], t);

    expect(chips).toEqual(["Women", "Riders Accepted"]);
  });

  test("only shows chips for known tags", () => {
    const chips = getResourceChips(["Co-ed", "Pets allowed"], t);

    expect(chips).toEqual(["Men and Women"]);
  });
});

describe("getKeyDetails", () => {
  const valuesByLabel = (resourceTags: string[]) =>
    Object.fromEntries(
      getKeyDetails(resourceTags, t).map(({ label, value }) => [label, value]),
    );

  test("shows each card as Yes or No from the resource's tags", () => {
    expect(valuesByLabel(["Men", "Riders Accepted"])).toEqual({
      "Who can stay": "Men only",
      "Accepts: riders": "Yes",
      "Accepts: sex offenses": "No",
      "Faith-based provider": "No",
    });

    expect(
      valuesByLabel(["Women", "Sex Offenders Accepted", "Faith-based"]),
    ).toEqual({
      "Who can stay": "Women only",
      "Accepts: riders": "No",
      "Accepts: sex offenses": "Yes",
      "Faith-based provider": "Yes",
    });
  });

  test("shows who can stay from the population tags", () => {
    const whoCanStay = (resourceTags: string[]) =>
      valuesByLabel(resourceTags)["Who can stay"];

    expect(whoCanStay(["Men"])).toBe("Men only");
    expect(whoCanStay(["Women"])).toBe("Women only");
    expect(whoCanStay(["Co-ed"])).toBe("Men and Women");
    expect(whoCanStay(["Riders Accepted"])).toBe("Unspecified");
  });
});

describe("sanitizeBackTarget", () => {
  test("accepts an internal path", () => {
    expect(sanitizeBackTarget("/idaho/abc/reentry/resources")).toBe(
      "/idaho/abc/reentry/resources",
    );
  });

  test("rejects an absolute external URL", () => {
    expect(sanitizeBackTarget("https://evil.example.com")).toBeNull();
  });

  test("rejects a protocol-relative URL", () => {
    expect(sanitizeBackTarget("//evil.example.com")).toBeNull();
  });

  test("rejects a path that a browser reads as protocol-relative", () => {
    expect(sanitizeBackTarget("/\\evil.example.com")).toBeNull();
  });

  test("rejects a javascript: URL", () => {
    // eslint-disable-next-line no-script-url -- this is the exact value being tested and not live code
    expect(sanitizeBackTarget("javascript:alert(1)")).toBeNull();
  });

  test("returns null for undefined", () => {
    expect(sanitizeBackTarget(undefined)).toBeNull();
  });
});
