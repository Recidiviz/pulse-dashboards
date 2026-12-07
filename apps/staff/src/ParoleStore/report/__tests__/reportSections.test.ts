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
  ParoleBoardReport,
  paroleBoardReportSchema,
  paroleCasesFixtureByState,
  ParoleConductRecord,
} from "~datatypes";

import { resolveCaseNotes } from "../caseNotes";
import { resolveCommunityReentryPlan } from "../communityReentryPlan";
import { resolveCriminalHistory } from "../criminalHistory";
import { resolveDescriptionOfCrimes } from "../descriptionOfCrimes";
import { resolveHearingHistory } from "../hearingHistory";
import {
  resolveDisciplinaryReports,
  resolveHealthAssessments,
  resolveInstitutionalWorkHistory,
  resolveSecurityThreatGroup,
} from "../institutionalHistory";
import { resolveOffenseInformation } from "../offenseInformation";
import { resolvePastActions } from "../pastActions";
import { resolvePersonalHistory } from "../personalHistory";
import { resolveProgramming } from "../programming";
import { ReportAtlasData, resolveReportSections } from "../reportSections";
import { resolveSummary } from "../summary";

const CASE = Object.values(paroleCasesFixtureByState.US_ID)[0];

const FIGHT: ParoleConductRecord = {
  date: "2025-11-03",
  facility: "Idaho State Correctional Institution",
  violation: "FIGHTING",
  description: "Resident struck another resident in the dayroom.",
  severity: "Class B",
  disposition: "15 days loss of commissary",
  isPending: false,
};

const ATLAS: ReportAtlasData = {
  offenses: CASE.offenseHistory.offenses,
  programs: CASE.docPrograms,
  disciplinaryReports: [FIGHT],
  caseNotes: CASE.caseNotes,
  hasTaggableCaseNotes: true,
  securityThreatGroup: "Northsiders; Westside Crew",
  healthAssessments: {
    mentalHealthLevelOfCare: "3/M — High",
    assessments: [],
  },
  hearingHistory: CASE.hearingHistory ?? [],
};

const phiEdit = <T>(value: T) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: new Date("2026-11-20T15:00:00Z"),
});

// One PHI value in each section that has section-level fields, each
// different, so a section reading another section's input shows up.
const SECTIONS: ParoleBoardReport["sections"] = {
  offenseInformation: { fields: { victim: phiEdit("YES") } },
  institutionalWorkHistory: {
    fields: { workHistory: phiEdit("Kitchen crew since 2024.") },
  },
  programming: {
    fields: {
      residentComments: phiEdit("Wants to finish the welding program."),
    },
  },
  disciplinaryReports: {
    fields: { residentComments: phiEdit("Says the fight was self-defense.") },
  },
  securityThreatGroup: {
    fields: { residentComments: phiEdit("Denies any gang affiliation.") },
  },
  healthAssessments: {
    fields: { physicalHealth: phiEdit("Managed hypertension.") },
  },
  criminalHistory: {
    fields: { detainersWarrantsNoContactOrders: phiEdit("None on file.") },
  },
  personalHistory: {
    fields: { education: phiEdit("GED, earned in 2019.") },
  },
  communityReentryPlan: {
    fields: { housing: phiEdit("Will live with a sibling in Boise.") },
  },
  summary: {
    fields: { summary: phiEdit("Cooperative throughout the interview.") },
  },
};

describe("resolveReportSections", () => {
  it("resolves every section in the report schema", () => {
    const schemaKeys = Object.keys(
      paroleBoardReportSchema.shape.sections.removeDefault().shape,
    );

    expect(Object.keys(resolveReportSections(ATLAS, undefined)).sort()).toEqual(
      schemaKeys.sort(),
    );
  });

  it("resolves each section from its own Atlas data and its own input", () => {
    expect(resolveReportSections(ATLAS, SECTIONS)).toEqual({
      offenseInformation: resolveOffenseInformation(
        ATLAS.offenses,
        SECTIONS.offenseInformation,
      ),
      pastActions: resolvePastActions(undefined),
      descriptionOfCrimes: resolveDescriptionOfCrimes(
        ATLAS.offenses,
        undefined,
      ),
      institutionalWorkHistory: resolveInstitutionalWorkHistory(
        SECTIONS.institutionalWorkHistory,
      ),
      programming: resolveProgramming(CASE.docPrograms, SECTIONS.programming),
      disciplinaryReports: resolveDisciplinaryReports(
        [FIGHT],
        SECTIONS.disciplinaryReports,
      ),
      caseNotes: resolveCaseNotes(CASE.caseNotes, undefined),
      securityThreatGroup: resolveSecurityThreatGroup(
        "Northsiders; Westside Crew",
        SECTIONS.securityThreatGroup,
      ),
      healthAssessments: resolveHealthAssessments(
        ATLAS.healthAssessments,
        SECTIONS.healthAssessments,
      ),
      criminalHistory: resolveCriminalHistory(SECTIONS.criminalHistory),
      personalHistory: resolvePersonalHistory(SECTIONS.personalHistory),
      hearingHistory: resolveHearingHistory(
        CASE.hearingHistory ?? [],
        undefined,
      ),
      communityReentryPlan: resolveCommunityReentryPlan(
        SECTIONS.communityReentryPlan,
      ),
      summary: resolveSummary(SECTIONS.summary),
    });
  });

  it("resolves Atlas data alone before the report exists", () => {
    const sections = resolveReportSections(ATLAS, undefined);

    expect(sections.summary.fields.summary.value).toBeNull();
    expect(sections.disciplinaryReports.fields.reports.value).toEqual([FIGHT]);
    expect(sections.securityThreatGroup.fields.affiliations.value).toBe(
      "Northsiders; Westside Crew",
    );
  });
});
