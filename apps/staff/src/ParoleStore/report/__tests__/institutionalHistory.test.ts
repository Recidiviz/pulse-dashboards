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
  DisciplinaryReportsInput,
  HealthAssessmentsInput,
  InstitutionalWorkHistoryInput,
  ParoleConductRecord,
  ParoleRiskAssessment,
  SecurityThreatGroupInput,
} from "~datatypes";

import {
  resolveDisciplinaryReports,
  resolveHealthAssessments,
  resolveInstitutionalWorkHistory,
  resolveSecurityThreatGroup,
} from "../institutionalHistory";

const EDITED_AT = new Date("2026-11-19T15:00:00Z");

const phiEdit = <T>(value: T | null) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: EDITED_AT,
});

const NOT_ENTERED = {
  value: null,
  source: "ATLAS",
  atlasValue: null,
  editedBy: null,
  editedAt: null,
};

/** A read-only value as the section resolves it from Atlas. */
const fromAtlas = <T>(value: T) => ({
  value,
  source: "ATLAS",
  atlasValue: value,
  editedBy: null,
  editedAt: null,
});

const written = <T>(value: T | null) => ({
  value,
  source: "PHI",
  atlasValue: null,
  editedBy: "phi@us_id.gov",
  editedAt: EDITED_AT,
});

const FIGHT: ParoleConductRecord = {
  date: "2025-11-03",
  facility: "Idaho State Correctional Institution",
  violation: "FIGHTING",
  description: "Resident struck another resident in the dayroom.",
  severity: "Class B",
  disposition: "15 days loss of commissary",
  isPending: false,
};

const THEFT: ParoleConductRecord = {
  date: "2024-06-18",
  facility: "Idaho State Correctional Center",
  violation: "THEFT",
  description: "Resident took another resident's headphones.",
  severity: "Class C",
  disposition: "Verbal warning",
  isPending: false,
};

describe("resolveInstitutionalWorkHistory", () => {
  it("shows the box empty before the PHI writes anything", () => {
    expect(resolveInstitutionalWorkHistory(undefined)).toEqual({
      fields: { workHistory: NOT_ENTERED },
      rows: [],
    });
  });

  it("shows the PHI's notes, with who wrote them", () => {
    // The schema's own type, so a schema change that no longer fits the
    // config fails the type check here.
    const input: InstitutionalWorkHistoryInput = {
      fields: { workHistory: phiEdit("Kitchen crew since 2024.") },
    };

    expect(resolveInstitutionalWorkHistory(input).fields.workHistory).toEqual(
      written("Kitchen crew since 2024."),
    );
  });
});

describe("resolveDisciplinaryReports", () => {
  it("shows the profile's DORs read-only, in its order, and the comments empty", () => {
    expect(resolveDisciplinaryReports([FIGHT, THEFT], undefined)).toEqual({
      fields: {
        residentComments: NOT_ENTERED,
        reports: fromAtlas([FIGHT, THEFT]),
      },
      rows: [],
    });
  });

  it("shows an empty list, not null, when the resident has no recent DORs", () => {
    expect(resolveDisciplinaryReports([], undefined).fields.reports).toEqual(
      fromAtlas([]),
    );
  });

  it("shows the resident's comments the PHI wrote, including a cleared box", () => {
    const input: DisciplinaryReportsInput = {
      fields: { residentComments: phiEdit(null) },
    };

    expect(
      resolveDisciplinaryReports([FIGHT], input).fields.residentComments,
    ).toEqual(written(null));
  });
});

describe("resolveSecurityThreatGroup", () => {
  it("shows Atlas's affiliations read-only, and the comments empty", () => {
    expect(
      resolveSecurityThreatGroup("Aryan Knights; Norteños", undefined),
    ).toEqual({
      fields: {
        residentComments: NOT_ENTERED,
        affiliations: fromAtlas("Aryan Knights; Norteños"),
      },
      rows: [],
    });
  });

  it.each([
    ["missing", undefined],
    ["empty", ""],
  ])(
    "shows no affiliation when Atlas's is %s",
    (_, affiliations: string | undefined) => {
      expect(
        resolveSecurityThreatGroup(affiliations, undefined).fields.affiliations,
      ).toEqual(NOT_ENTERED);
    },
  );

  it("shows the resident's comments the PHI wrote", () => {
    const input: SecurityThreatGroupInput = {
      fields: {
        residentComments: phiEdit("Says they left the group in 2022."),
      },
    };

    expect(
      resolveSecurityThreatGroup(undefined, input).fields.residentComments,
    ).toEqual(written("Says they left the group in 2022."));
  });
});

describe("resolveHealthAssessments", () => {
  const LSI: ParoleRiskAssessment = {
    tool: "LSIR",
    level: "Moderate",
    score: 24,
    maxScore: 54,
    date: "2026-02-10",
    subcategories: [{ name: "Education/Employment", score: 6, maxScore: 10 }],
  };

  it("shows the mental health level of care and the assessments read-only, and the notes empty", () => {
    expect(
      resolveHealthAssessments(
        { mentalHealthLevelOfCare: "3/M — High", assessments: [LSI] },
        undefined,
      ),
    ).toEqual({
      fields: {
        physicalHealth: NOT_ENTERED,
        mentalHealthLevelOfCare: fromAtlas("3/M — High"),
        assessments: fromAtlas([LSI]),
      },
      rows: [],
    });
  });

  it("shows no level of care when the profile has none", () => {
    expect(
      resolveHealthAssessments(
        { mentalHealthLevelOfCare: undefined, assessments: [] },
        undefined,
      ).fields.mentalHealthLevelOfCare,
    ).toEqual(NOT_ENTERED);
  });

  // Firestore rejects undefined, and submitting writes the section there.
  it("leaves out an assessment's missing values rather than setting them to undefined", () => {
    const unscaled: ParoleRiskAssessment = {
      tool: "VRAG",
      level: undefined,
      score: 31,
      maxScore: undefined,
      date: "2026-02-10",
      subcategories: undefined,
    };

    const [assessment] =
      resolveHealthAssessments(
        { mentalHealthLevelOfCare: undefined, assessments: [unscaled] },
        undefined,
      ).fields.assessments.value ?? [];

    expect(Object.keys(assessment).sort()).toEqual(["date", "score", "tool"]);
  });

  it("shows the PHI's physical health notes", () => {
    const input: HealthAssessmentsInput = {
      fields: { physicalHealth: phiEdit("Manages diabetes with insulin.") },
    };

    expect(
      resolveHealthAssessments(
        { mentalHealthLevelOfCare: undefined, assessments: [] },
        input,
      ).fields.physicalHealth,
    ).toEqual(written("Manages diabetes with insulin."));
  });
});
