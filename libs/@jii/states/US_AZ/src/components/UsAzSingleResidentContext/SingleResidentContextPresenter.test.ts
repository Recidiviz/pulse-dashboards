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

import { UsAzResidentJiiData } from "~@jii/schemas";

import { SingleResidentContextPresenter } from "./SingleResidentContextPresenter";

// These are not relevant to the data under test but are required for typechecking
const additionalFields = {
  ineligibleReleaseProgramReasons: [],
  eligibleReleaseProgramReasons: [],
  hasApprovedHomePlan: false,
  signedReleaseProgramAgreementForm: false,
};

const testData: UsAzResidentJiiData = {
  stateCode: "US_AZ",
  isDprEligible: false,
  hasAnyDprProgramCompleted: false,
  // realistically a person would not be expected to have all these dates,
  // but this is convenient for testing and the DPR flags should determine the logic anyway
  sedDate: new Date(2026, 2, 1),
  acisTprDate: new Date(2026, 2, 2),
  acisDtpDate: new Date(2026, 2, 3),
  csbdDateV2: new Date(2026, 2, 4),
  ercdDateV2: new Date(2026, 2, 5),
  csedDate: new Date(2026, 2, 6),
  addDate: new Date(2026, 2, 7),
  trToAddDate: new Date(2026, 2, 8),
  dprTprDate: new Date(2027, 2, 2),
  dprDtpDate: new Date(2027, 2, 3),
  dprCsbdDate: new Date(2027, 2, 4),
  dprErcdDate: new Date(2027, 2, 5),
  dprCsedDate: new Date(2027, 2, 6),
  dprAddDate: new Date(2027, 2, 7),
  dprTrToAddDate: new Date(2027, 2, 8),
  ...additionalFields,
};

// these are parsed versions of the raw strings
const expectedTisDates = {
  sedDate: new Date(2026, 2, 1),
  tprDate: new Date(2026, 2, 2),
  dtpDate: new Date(2026, 2, 3),
  csbdDate: new Date(2026, 2, 4),
  ercdDate: new Date(2026, 2, 5),
  csedDate: new Date(2026, 2, 6),
  addDate: new Date(2026, 2, 7),
  trToAddDate: new Date(2026, 2, 8),
};

const expectedDprDates = {
  // this is the parsed version of the raw string
  sedDate: new Date(2026, 2, 1),
  // the rest of these are the same as the dpr-prefixed values
  tprDate: new Date(2027, 2, 2),
  dtpDate: new Date(2027, 2, 3),
  csbdDate: new Date(2027, 2, 4),
  ercdDate: new Date(2027, 2, 5),
  csedDate: new Date(2027, 2, 6),
  addDate: new Date(2027, 2, 7),
  trToAddDate: new Date(2027, 2, 8),
};

const deniedStpDates: UsAzResidentJiiData = {
  stateCode: "US_AZ",
  acisTprDate: new Date(2026, 2, 2),
  releaseProgramOpportunityType: "TPR",
  tprApprovalStatus: "DENIED",
  ...additionalFields,
};

const deniedDtpDates: UsAzResidentJiiData = {
  stateCode: "US_AZ",
  acisDtpDate: new Date(2026, 2, 2),
  releaseProgramOpportunityType: "DTP",
  dtpApprovalStatus: "DENIED",
  ...additionalFields,
};

let presenter: SingleResidentContextPresenter;

describe("DPR ineligible", () => {
  beforeEach(() => {
    presenter = new SingleResidentContextPresenter(testData, {});
  });

  test("DPR qualified", () => {
    expect(presenter.isDprQualified).toBeFalse();
  });

  test("DPR active", () => {
    expect(presenter.isDprActive).toBeFalse();
  });

  test("dates", () => {
    expect(presenter.activeDates).toEqual(expectedTisDates);
  });
});

describe("DPR qualified", () => {
  beforeEach(() => {
    presenter = new SingleResidentContextPresenter(
      {
        ...testData,
        isDprEligible: true,
      },
      {},
    );
  });

  test("DPR qualified", () => {
    expect(presenter.isDprQualified).toBeTrue();
  });

  test("DPR active", () => {
    expect(presenter.isDprActive).toBeFalse();
  });

  test("dates", () => {
    expect(presenter.activeDates).toEqual(expectedTisDates);
  });
});

describe("DPR active", () => {
  beforeEach(() => {
    presenter = new SingleResidentContextPresenter(
      {
        ...testData,
        isDprEligible: true,
        hasAnyDprProgramCompleted: true,
      },
      {},
    );
  });

  test("DPR qualified", () => {
    expect(presenter.isDprQualified).toBeFalse();
  });

  test("DPR active", () => {
    expect(presenter.isDprActive).toBeTrue();
  });

  test("dates", () => {
    expect(presenter.activeDates).toEqual(expectedDprDates);
  });
});

describe("approval status", () => {
  describe("isTprApproved", () => {
    it("is true only when tprApprovalStatus is APPROVED", () => {
      expect(
        new SingleResidentContextPresenter(
          {
            ...testData,
            tprApprovalStatus: "APPROVED",
          },
          {},
        ).isTprApproved,
      ).toBeTrue();
    });

    it("is false for any other tprApprovalStatus", () => {
      expect(
        new SingleResidentContextPresenter(
          {
            ...testData,
            tprApprovalStatus: "PENDING",
          },
          {},
        ).isTprApproved,
      ).toBeFalse();
    });

    it("is false when tprApprovalStatus is missing", () => {
      expect(
        new SingleResidentContextPresenter(testData, {}).isTprApproved,
      ).toBeFalse();
    });
  });

  describe("isDtpApproved", () => {
    it("is true only when dtpApprovalStatus is APPROVED", () => {
      expect(
        new SingleResidentContextPresenter(
          {
            ...testData,
            dtpApprovalStatus: "APPROVED",
          },
          {},
        ).isDtpApproved,
      ).toBeTrue();
    });

    it("is false for any other dtpApprovalStatus", () => {
      expect(
        new SingleResidentContextPresenter(
          {
            ...testData,
            dtpApprovalStatus: "DENIED",
          },
          {},
        ).isDtpApproved,
      ).toBeFalse();
    });

    it("is false when dtpApprovalStatus is missing", () => {
      expect(
        new SingleResidentContextPresenter(testData, {}).isDtpApproved,
      ).toBeFalse();
    });
  });

  it("tracks isTprApproved and isDtpApproved independently", () => {
    const presenter = new SingleResidentContextPresenter(
      {
        ...testData,
        tprApprovalStatus: "APPROVED",
        dtpApprovalStatus: "PENDING",
      },
      {},
    );
    expect(presenter.isTprApproved).toBeTrue();
    expect(presenter.isDtpApproved).toBeFalse();
  });
});

describe("displayedDates", () => {
  it("filters out missing dates", () => {
    const allMissingDates: UsAzResidentJiiData = {
      stateCode: "US_AZ",
      isDprEligible: false,
      hasAnyDprProgramCompleted: false,
      ...additionalFields,
    };
    presenter = new SingleResidentContextPresenter(allMissingDates, {});
    expect(presenter.displayedDates).toBeEmpty();
  });

  it("shows TPR date when DTP date doesn't exist", () => {
    const allMissingDates: UsAzResidentJiiData = {
      stateCode: "US_AZ",
      isDprEligible: false,
      hasAnyDprProgramCompleted: false,
      acisTprDate: new Date(2026, 2, 2),
      ...additionalFields,
    };
    presenter = new SingleResidentContextPresenter(allMissingDates, {});
    expect(presenter.displayedDates).toHaveLength(1);
    expect(presenter.displayedDates[0].dateKey).toEqual("tprDate");
  });

  it("picks DTP date over TPR date when DPR ineligible", () => {
    const allMissingDates: UsAzResidentJiiData = {
      stateCode: "US_AZ",
      isDprEligible: false,
      hasAnyDprProgramCompleted: false,
      acisTprDate: new Date(2026, 2, 2),
      acisDtpDate: new Date(2026, 2, 3),
      ...additionalFields,
    };
    presenter = new SingleResidentContextPresenter(allMissingDates, {});
    expect(presenter.displayedDates).toHaveLength(1);
    expect(presenter.displayedDates[0].dateKey).toEqual("dtpDate");
  });

  it("picks DTP date over TPR date when DPR active", () => {
    const allMissingDates: UsAzResidentJiiData = {
      stateCode: "US_AZ",
      isDprEligible: true,
      hasAnyDprProgramCompleted: true,
      dprTprDate: new Date(2027, 2, 2),
      dprDtpDate: new Date(2027, 2, 3),
      ...additionalFields,
    };
    presenter = new SingleResidentContextPresenter(allMissingDates, {});
    expect(presenter.displayedDates).toHaveLength(1);
    expect(presenter.displayedDates[0].dateKey).toEqual("dtpDate");
  });

  describe("isTentative", () => {
    it("is true for an unapproved TPR date", () => {
      presenter = new SingleResidentContextPresenter(
        {
          stateCode: "US_AZ",
          isDprEligible: false,
          hasAnyDprProgramCompleted: false,
          acisTprDate: new Date(2026, 2, 2),
          ...additionalFields,
        },
        {},
      );
      expect(presenter.displayedDates[0]).toMatchObject({
        dateKey: "tprDate",
        isTentative: true,
      });
    });

    it("is false for an approved TPR date", () => {
      presenter = new SingleResidentContextPresenter(
        {
          stateCode: "US_AZ",
          isDprEligible: false,
          hasAnyDprProgramCompleted: false,
          acisTprDate: new Date(2026, 2, 2),
          tprApprovalStatus: "APPROVED",
          ...additionalFields,
        },
        {},
      );
      expect(presenter.displayedDates[0]).toMatchObject({
        dateKey: "tprDate",
        isTentative: false,
      });
    });

    it("is true for an unapproved DTP date", () => {
      presenter = new SingleResidentContextPresenter(
        {
          stateCode: "US_AZ",
          isDprEligible: false,
          hasAnyDprProgramCompleted: false,
          acisDtpDate: new Date(2026, 2, 3),
          ...additionalFields,
        },
        {},
      );
      expect(presenter.displayedDates[0]).toMatchObject({
        dateKey: "dtpDate",
        isTentative: true,
      });
    });

    it("is false for an approved DTP date", () => {
      presenter = new SingleResidentContextPresenter(
        {
          stateCode: "US_AZ",
          isDprEligible: false,
          hasAnyDprProgramCompleted: false,
          acisDtpDate: new Date(2026, 2, 3),
          dtpApprovalStatus: "APPROVED",
          ...additionalFields,
        },
        {},
      );
      expect(presenter.displayedDates[0]).toMatchObject({
        dateKey: "dtpDate",
        isTentative: false,
      });
    });

    it("is false for non-approvable dates regardless of approval status", () => {
      presenter = new SingleResidentContextPresenter(
        {
          stateCode: "US_AZ",
          isDprEligible: false,
          hasAnyDprProgramCompleted: false,
          ercdDateV2: new Date(2026, 2, 5),
          ...additionalFields,
        },
        {},
      );
      expect(presenter.displayedDates[0]).toMatchObject({
        dateKey: "ercdDate",
        isTentative: false,
      });
    });
  });
});

describe("tprReleaseType", () => {
  it("is the same as releaseProgramOpportunityType from metadata when it exists", () => {
    presenter = new SingleResidentContextPresenter(
      {
        stateCode: "US_AZ",
        releaseProgramOpportunityType: "TPR",
        ...additionalFields,
      },
      {},
    );
    expect(presenter.tprReleaseType).toBe("TPR");

    presenter = new SingleResidentContextPresenter(
      {
        stateCode: "US_AZ",
        releaseProgramOpportunityType: "DTP",
        ...additionalFields,
      },
      {},
    );
    expect(presenter.tprReleaseType).toBe("DTP");
  });

  it("infers release type from dates when releaseProgramOpportunityType is missing", () => {
    presenter = new SingleResidentContextPresenter(
      {
        ...testData,
        ...additionalFields,
      },
      {},
    );
    expect(presenter.tprReleaseType).toBe("DTP");

    presenter = new SingleResidentContextPresenter(
      {
        stateCode: "US_AZ",
        acisTprDate: new Date(2026, 2, 3),
        ...additionalFields,
      },
      {},
    );
    expect(presenter.tprReleaseType).toBe("TPR");
  });

  it("returns undefined when there are no TPR dates and releaseProgramOpportunityType is missing", () => {
    presenter = new SingleResidentContextPresenter(
      {
        stateCode: "US_AZ",
        ...additionalFields,
      },
      {},
    );
    expect(presenter.tprReleaseType).toBeUndefined();
  });
});

describe("tprIsDenied", () => {
  test("true for DENIED TPR dates", () => {
    presenter = new SingleResidentContextPresenter(deniedStpDates, {});
    expect(presenter.tprIsDenied).toBeTrue();
  });

  test.each(["APPROVED", "NONE", "TENTATIVE"])(
    "false for %s TPR dates",
    (s) => {
      presenter = new SingleResidentContextPresenter(
        { ...deniedStpDates, tprApprovalStatus: s },
        {},
      );
      expect(presenter.tprIsDenied).toBeFalse();
    },
  );

  test("true for DENIED DTP dates", () => {
    presenter = new SingleResidentContextPresenter(deniedDtpDates, {});
    expect(presenter.tprIsDenied).toBeTrue();
  });

  test.each(["APPROVED", "NONE", "TENTATIVE"])(
    "false for %s DTP dates",
    (s) => {
      presenter = new SingleResidentContextPresenter(
        { ...deniedDtpDates, dtpApprovalStatus: s },
        {},
      );
      expect(presenter.tprIsDenied).toBeFalse();
    },
  );
});

describe("tprInfo", () => {
  test("returns TPR date when person has resident flag and non-denied TPR date", () => {
    presenter = new SingleResidentContextPresenter(
      { ...testData, acisDtpDate: undefined },
      {
        usAzTprEligibility: true,
      },
    );
    expect(presenter.tprInfo?.releaseType).toBe("TPR");
  });

  test("returns DTP date when person has resident flag and non-denied DTP date", () => {
    presenter = new SingleResidentContextPresenter(
      { ...testData, acisTprDate: undefined },
      {
        usAzTprEligibility: true,
      },
    );
    expect(presenter.tprInfo?.releaseType).toBe("DTP");
  });

  test("returns DTP date when person has resident flag and both dates", () => {
    presenter = new SingleResidentContextPresenter(testData, {
      usAzTprEligibility: true,
    });
    expect(presenter.tprInfo?.releaseType).toBe("DTP");
  });

  test("undefined when person doesn't have resident flag", () => {
    presenter = new SingleResidentContextPresenter(testData, {});
    expect(presenter.tprInfo).toBeUndefined();
  });

  test("undefined when person has no date", () => {
    presenter = new SingleResidentContextPresenter(
      { stateCode: "US_AZ", ...additionalFields },
      { usAzTprEligibility: true },
    );
    expect(presenter.tprInfo).toBeUndefined();
  });

  test("undefined when person's date is denied", () => {
    presenter = new SingleResidentContextPresenter(deniedStpDates, {
      usAzTprEligibility: true,
    });
    expect(presenter.tprInfo).toBeUndefined();

    presenter = new SingleResidentContextPresenter(deniedDtpDates, {
      usAzTprEligibility: true,
    });
    expect(presenter.tprInfo).toBeUndefined();
  });
});
