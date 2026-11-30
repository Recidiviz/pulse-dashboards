// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

import { expect, test } from "@playwright/test";

import { clearAllLoaders } from "./utils";

// we can't really import configs etc directly into this Node environment
// due to dependencies on Vite, so make sure values in here match up with
// the config objects in @jii/data
[
  {
    state: "US_MA",
    slug: "mass",
    expectSpanishEnabled: true,
  },
  {
    state: "US_TN",
    slug: "tennessee",
    expectSpanishEnabled: false,
  },
  {
    state: "US_AZ",
    slug: "arizona",
    expectSpanishEnabled: false,
  },
  {
    state: "US_NE",
    slug: "nebraska",
    expectSpanishEnabled: true,
  },
  {
    state: "US_AR",
    slug: "arkansas",
    expectSpanishEnabled: false,
  },
  {
    state: "US_NC",
    slug: "north-carolina",
    expectSpanishEnabled: true,
  },
].forEach((opts) => {
  test.describe(`${opts.state}`, () => {
    // convention is for test data to use predictable resident IDs.
    const testPseudoId = `anonres001${opts.state === "US_NE" ? "-ne" : ""}`;
    const residentUrl = `${opts.slug}/${testPseudoId}`;

    test.beforeEach(async ({ page }) => {
      // the contents of this page are affected by the current date;
      // noon UTC converts to the same calendar date across all US time zones
      await page.clock.setFixedTime("2021-12-16T12:00:00Z");
    });

    test("with translator permission", async ({ page }) => {
      await page.goto(residentUrl);

      await clearAllLoaders(page);

      expect(await page.locator("body").innerText()).toMatchSnapshot({
        name: `${opts.state}-en`,
      });

      await page.goto(`${residentUrl}?locale=es`);
      await clearAllLoaders(page);

      expect(await page.locator("body").innerText()).toMatchSnapshot({
        // we don't care if the language is enabled, translator permission overrides this.
        // even if there is no copy the page may be partially translated due to locale-specific
        // formatting of dates, numbers, etc
        name: `${opts.state}-es`,
      });
    });

    test("without translator permission", async ({ page }) => {
      // have to initiate navigation somewhere before we can start interacting with the page
      await page.goto("/");

      // use menu to switch offline user profile
      await page.getByRole("button", { name: "Menu" }).click();
      await page.getByRole("button", { name: "nonTranslator" }).click();

      await page.goto(`${residentUrl}?locale=es`);
      await clearAllLoaders(page);
      expect(await page.locator("body").innerText()).toMatchSnapshot({
        name: `${opts.state}-${opts.expectSpanishEnabled ? "es" : "en"}`,
      });
    });
  });
});
