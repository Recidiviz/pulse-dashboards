// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2024 Recidiviz, Inc.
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

import { configure } from "mobx";

import { TranslationStore, UserStore } from "~@jii/data";
import { usNdResidents } from "~datatypes";

import { ResidentNavBarPresenter } from "./ResidentNavBarPresenter";

let presenter: ResidentNavBarPresenter;
let userStore: UserStore;

const testResident = usNdResidents[0];
const stateSlug = "north-dakota";

beforeEach(() => {
  configure({ safeDescriptors: false });

  userStore = new UserStore(
    // stubbing these as it just gets passed through to something we aren't using here
    {} as TranslationStore,
  );
  vi.spyOn(userStore, "hasPermission").mockReturnValue(false);
});

afterEach(() => {
  configure({ safeDescriptors: true });
});

describe("with resident route", () => {
  beforeEach(() => {
    presenter = new ResidentNavBarPresenter(userStore, {
      stateSlug,
      personPseudoId: testResident.pseudonymizedId,
    });
  });

  test("link to home", () => {
    expect(presenter.homeLink).toEqual({
      to: `/north-dakota/${testResident.pseudonymizedId}`,
      end: true,
    });
  });

  test("links exclude search", () => {
    expect(
      presenter.menuLinks.find((l) => l.children === "Search"),
    ).toBeUndefined();
  });

  test("links include search", () => {
    vi.spyOn(userStore, "hasPermission").mockReturnValue(true);

    expect(presenter.menuLinks.at(-1)).toEqual({
      children: "Search",
      to: "/north-dakota/search",
      end: true,
    });
  });
});

describe("home link in New York City", () => {
  const nycRouteParams = {
    stateSlug: "new-york-city",
    personPseudoId: testResident.pseudonymizedId,
  } as const;

  test("shown with usNycSentenceDatesV1", () => {
    presenter = new ResidentNavBarPresenter(userStore, nycRouteParams, {
      usNycSentenceDatesV1: true,
    });

    expect(presenter.homeLink).toEqual({
      to: `/new-york-city/${testResident.pseudonymizedId}`,
      end: true,
    });
  });

  test("hidden without usNycSentenceDatesV1", () => {
    presenter = new ResidentNavBarPresenter(userStore, nycRouteParams, {});

    expect(presenter.homeLink).toBeUndefined();
  });
});

describe("with non-resident route", () => {
  beforeEach(() => {
    presenter = new ResidentNavBarPresenter(userStore, { stateSlug });
  });

  test("links exclude search", () => {
    expect(
      presenter.menuLinks.find((l) => l.children === "Search"),
    ).toBeUndefined();
  });

  test("links include search", () => {
    vi.spyOn(userStore, "hasPermission").mockReturnValue(true);

    expect(presenter.menuLinks.at(-1)).toEqual({
      children: "Search",
      to: "/north-dakota/search",
      end: true,
    });
  });

  test("no resident-specific links", () => {
    expect(presenter.homeLink).toBeUndefined();
    expect(presenter.menuLinks).toEqual([]);
  });
});
