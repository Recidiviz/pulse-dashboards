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

import { ResidentFlags } from "~@jii/data";
import { usArResidentJiiDataFixtures } from "~@jii/fixtures";
import { UsArResidentJiiData, usArStateDataSchema } from "~@jii/schemas";
import { createI18nInstance } from "~@jii/translation";

import { UsArImportantDatesPresenter } from "./UsArImportantDatesPresenter";

// The contents of the copy here don't matter, only the paths, which are used
// to test which copy the presenter picks.
const overlayFixture = (name: string) => ({
  heading: `${name} heading`,
  body: `${name} body`,
});

const usArResourceFixture = {
  sentenceDates: {
    dates: {
      releaseEligibilityDate: {
        label: "RE label",
        description: "RE description",
      },
      transferEligibilityDate: {
        label: "TE label",
        description: "TE description",
      },
      paroleEligibilityDate: {
        label: "PE label",
        description: "PE description",
      },
      maximumReleaseDate: {
        label: "MRD label",
        description: "MRD description",
      },
    },
  },
  importantDates: {
    eligibilityDate: {
      card: {
        "Release Eligibility Date": {
          programUnitsRequired_zero: "not eligible for units",
          programUnitsRequired_one: "{{count}} unit",
          programUnitsRequired_other: "{{count}} units",
          goodTimeOverlay: overlayFixture("RE good time"),
          programmingOverlay: overlayFixture("RE programming"),
        },
      },
    },
  },
};

const i18n = createI18nInstance([]);
i18n.addResourceBundle("en", "US_AR", usArResourceFixture);
const t = i18n.getFixedT("en", "US_AR");

const releaseEligibilityResident = usArStateDataSchema.parse({
  ...usArResidentJiiDataFixtures[0],
  eligibilityDateName: "Release Eligibility Date",
});
const transferEligibilityResident = usArStateDataSchema.parse({
  ...usArResidentJiiDataFixtures[0],
  eligibilityDateName: "Transfer Eligibility Date",
});

const allFlagsOn = { usArMaxCpus: true };

function createPresenter(
  metadata: UsArResidentJiiData,
  residentFlags: Partial<ResidentFlags> = {},
) {
  return new UsArImportantDatesPresenter(
    metadata,
    residentFlags as ResidentFlags,
    t,
  );
}

describe("dateLabels", () => {
  it("adds the program units to the RE description when the flags are on", () => {
    const [eligibilityLabel] = createPresenter(
      releaseEligibilityResident,
      allFlagsOn,
    ).dateLabels;

    expect(eligibilityLabel.description).toBe("RE description 4 units");
  });

  it("leaves out the program units when usArMaxCpus is off", () => {
    const [eligibilityLabel] = createPresenter(
      releaseEligibilityResident,
    ).dateLabels;

    expect(eligibilityLabel.description).toBe("RE description");
  });

  it("adds the not eligible text to the RE description when maxCpus is 0", () => {
    const [eligibilityLabel] = createPresenter(
      { ...releaseEligibilityResident, maxCpus: 0 },
      allFlagsOn,
    ).dateLabels;

    expect(eligibilityLabel.description).toBe(
      "RE description not eligible for units",
    );
  });

  it("leaves out the program units when maxCpus is undefined", () => {
    const [eligibilityLabel] = createPresenter(
      { ...releaseEligibilityResident, maxCpus: undefined },
      allFlagsOn,
    ).dateLabels;

    expect(eligibilityLabel.description).toBe("RE description");
  });

  it("leaves out the program units for TE", () => {
    const [eligibilityLabel] = createPresenter(
      transferEligibilityResident,
      allFlagsOn,
    ).dateLabels;

    expect(eligibilityLabel.description).toBe("TE description");
  });

  it("leaves out the program units for MRD", () => {
    const [, mrdLabel] = createPresenter(
      releaseEligibilityResident,
      allFlagsOn,
    ).dateLabels;

    expect(mrdLabel.description).toBe("MRD description");
  });
});

describe("overlays", () => {
  it("adds the program units to the RE programming overlay", () => {
    const { overlays } = createPresenter(
      releaseEligibilityResident,
      allFlagsOn,
    );

    expect(overlays?.[1].body).toBe("4 units\n\nRE programming body");
  });

  it("leaves out the program units when usArMaxCpus is off", () => {
    const { overlays } = createPresenter(releaseEligibilityResident);

    expect(overlays?.[1].body).toBe("RE programming body");
  });

  it("adds the not eligible text to the RE programming overlay when maxCpus is 0", () => {
    const { overlays } = createPresenter(
      { ...releaseEligibilityResident, maxCpus: 0 },
      allFlagsOn,
    );

    expect(overlays?.[1].body).toBe(
      "not eligible for units\n\nRE programming body",
    );
  });

  it("leaves out the program units when maxCpus is undefined", () => {
    const { overlays } = createPresenter(
      { ...releaseEligibilityResident, maxCpus: undefined },
      allFlagsOn,
    );

    expect(overlays?.[1].body).toBe("RE programming body");
  });

  it("has no overlays for TE", () => {
    const { overlays } = createPresenter(
      transferEligibilityResident,
      allFlagsOn,
    );

    expect(overlays).toBeUndefined();
  });

  it("links each overlay to its section of the dates page", () => {
    const { overlays } = createPresenter(releaseEligibilityResident);

    expect(overlays?.map((overlay) => overlay.id)).toEqual([
      "goodTime",
      "programming",
    ]);
    expect(overlays?.[0].overlayLinkUrl).toMatch(/#goodTime$/);
    expect(overlays?.[1].overlayLinkUrl).toMatch(/#programming$/);
  });
});
