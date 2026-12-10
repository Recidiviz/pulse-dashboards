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
  CaseNotesInput,
  ParoleBoardReport,
  ParoleConductRecord,
  ParoleDocProgram,
  ParoleOffense,
} from "~datatypes";

import {
  caseNoteReportRow,
  IdentifiedCaseNote,
  resolveCaseNotes,
} from "../caseNotes";
import { resolveCriminalHistory } from "../criminalHistory";
import { resolveDescriptionOfCrimes } from "../descriptionOfCrimes";
import {
  resolveDisciplinaryReports,
  resolveHealthAssessments,
  resolveInstitutionalWorkHistory,
} from "../institutionalHistory";
import { resolveOffenseInformation } from "../offenseInformation";
import { resolvePastActions } from "../pastActions";
import { resolvePersonalHistory } from "../personalHistory";
import { resolveProgramming } from "../programming";
import {
  isFieldMissing,
  isMissingIn,
  MissingRequiredField,
  missingRequiredFields,
  RequiredFieldSections,
} from "../requiredFields";
import { resolveSummary } from "../summary";

const EDITED_AT = new Date("2026-12-04T15:00:00Z");

const phiEdit = <T>(value: T | null) => ({
  value,
  updatedBy: "phi@example.com",
  updatedAt: EDITED_AT,
});

const ROBBERY: ParoleOffense = {
  id: "1001",
  county: "Ada County",
  docket: "CR25-08-1142",
  conviction: "Robbery",
  classFelony: "Felony",
  sentence: "10 years DOC",
  dateOfOffense: "2019-06-01",
  convictionDate: "2020-01-15",
  statute: "18-6501",
  sentencingDate: "2020-01-15",
  sentenceStartDate: "2020-01-20",
  paroleEligibilityDate: "2026-03-01",
  fullTermDate: "2029-12-08",
  indeterminateStartDate: "2026-06-01",
  indeterminateEndDateInclusive: "2029-12-07",
};

const WELDING: ParoleDocProgram = {
  name: "Welding",
  type: "Education/Vocational",
  criminogenicNeed: "Employment",
  status: "IN_PROGRESS",
  referralDate: "2025-11-03",
  startDate: "2026-01-05",
  completionDate: null,
  externalId: "900201",
  statusRawText: "ENROLLED",
};

const FIGHT: ParoleConductRecord = {
  date: "2025-11-03",
  facility: "Idaho State Correctional Institution",
  violation: "FIGHTING",
  description: "Resident struck another resident in the dayroom.",
  severity: "Class B",
  disposition: "15 days loss of commissary",
  isPending: false,
};

const MEETING: IdentifiedCaseNote = {
  id: "0",
  externalId: "910001",
  type: "Facility Notes",
  contactTypes: ["Work History"],
  contactTypeCodes: ["WRKHST"],
  date: "2026-03-14",
  body: "Attended every scheduled kitchen shift this month.",
};

const SIGNATURE: NonNullable<ParoleBoardReport["signature"]> = {
  name: "John Doe",
  title: "PHI",
  signedBy: "phi@example.com",
  signedAt: EDITED_AT,
};

const { id: meetingId, ...meetingRow } = caseNoteReportRow(MEETING);
const TAGGED_MEETING = {
  rows: {
    [meetingId]: { ...meetingRow, fields: { tag: phiEdit("FACILITY") } },
  },
} as CaseNotesInput;

/**
 * Returns the sections of a report the PHI has filled in completely, for a
 * resident with one instant offense, one program, one DOR, and one case note
 * the PHI tagged. Atlas fills in the offense's sentencing date and the
 * program's name, status, and date.
 */
function completeSections(): RequiredFieldSections {
  return {
    offenseInformation: resolveOffenseInformation([ROBBERY], {
      fields: {
        psychologicalEvaluation: phiEdit("NO"),
        victim: phiEdit("NO"),
      },
    }),
    pastActions: resolvePastActions({
      rows: {
        phi_1: {
          source: "PHI",
          fields: {
            date: phiEdit("2023-04"),
            notes: phiEdit("Passed to a later hearing."),
          },
        },
      },
    }),
    descriptionOfCrimes: resolveDescriptionOfCrimes([ROBBERY], {
      rows: {
        "1001": {
          source: "ATLAS",
          fields: {
            description: phiEdit("Took a wallet outside a store."),
            residentComments: phiEdit("Says they regret it."),
          },
        },
      },
    }),
    institutionalWorkHistory: resolveInstitutionalWorkHistory({
      fields: { workHistory: phiEdit("Kitchen crew since 2024.") },
    }),
    programming: resolveProgramming([WELDING], {
      fields: { residentComments: phiEdit("Wants to finish Welding.") },
    }),
    disciplinaryReports: resolveDisciplinaryReports([FIGHT], {
      fields: { residentComments: phiEdit("Says the other resident swung.") },
    }),
    caseNotes: resolveCaseNotes([MEETING], TAGGED_MEETING),
    healthAssessments: resolveHealthAssessments(
      { mentalHealthLevelOfCare: undefined, assessments: [] },
      { fields: { physicalHealth: phiEdit("No concerns.") } },
    ),
    criminalHistory: resolveCriminalHistory({
      rows: {
        phi_2: {
          source: "PHI",
          fields: {
            date: phiEdit("2015-08-20"),
            jurisdictionAndCaseNumber: phiEdit("Canyon County CR15-0420"),
            crime: phiEdit("Petit theft"),
            disposition: phiEdit("Probation"),
          },
        },
      },
    }),
    personalHistory: resolvePersonalHistory({
      fields: {
        socialHistory: phiEdit("Grew up in Boise."),
        relationships: phiEdit("Close with a sibling."),
        education: phiEdit("GED in 2025."),
        occupation: phiEdit("Line cook."),
      },
      rows: {
        phi_3: { source: "PHI", fields: { substance: phiEdit("Alcohol") } },
      },
    }),
    summary: resolveSummary({
      fields: {
        summary: phiEdit("Recommends parole."),
        fourthAmendmentWaiver: phiEdit("YES"),
      },
    }),
  };
}

/** Returns the complete report's sections with the given sections swapped in. */
function sectionsWith(
  changes: Partial<RequiredFieldSections>,
): RequiredFieldSections {
  return { ...completeSections(), ...changes };
}

describe("missingRequiredFields", () => {
  it("finds nothing missing in a complete, signed report", () => {
    expect(missingRequiredFields(completeSections(), SIGNATURE, true)).toEqual(
      [],
    );
  });

  it("lists every required field of an untouched report, in the order the report shows them", () => {
    const noSentencingDate = { ...ROBBERY, sentencingDate: undefined };
    const sections: RequiredFieldSections = {
      offenseInformation: resolveOffenseInformation(
        [noSentencingDate],
        undefined,
      ),
      pastActions: resolvePastActions(undefined),
      descriptionOfCrimes: resolveDescriptionOfCrimes(
        [noSentencingDate],
        undefined,
      ),
      institutionalWorkHistory: resolveInstitutionalWorkHistory(undefined),
      programming: resolveProgramming([], undefined),
      disciplinaryReports: resolveDisciplinaryReports([FIGHT], undefined),
      caseNotes: resolveCaseNotes([MEETING], undefined),
      healthAssessments: resolveHealthAssessments(
        { mentalHealthLevelOfCare: undefined, assessments: [] },
        undefined,
      ),
      criminalHistory: resolveCriminalHistory(undefined),
      personalHistory: resolvePersonalHistory(undefined),
      summary: resolveSummary(undefined),
    };

    expect(missingRequiredFields(sections, undefined, true)).toEqual([
      { section: "offenseInformation", field: "psychologicalEvaluation" },
      { section: "offenseInformation", field: "victim" },
      {
        section: "offenseInformation",
        field: "sentencingDate",
        rowId: "1001",
      },
      { section: "descriptionOfCrimes", field: "description", rowId: "1001" },
      {
        section: "descriptionOfCrimes",
        field: "residentComments",
        rowId: "1001",
      },
      { section: "institutionalWorkHistory", field: "workHistory" },
      { section: "programming", field: "residentComments" },
      { section: "disciplinaryReports", field: "residentComments" },
      { section: "caseNotes", field: "tag" },
      { section: "healthAssessments", field: "physicalHealth" },
      { section: "personalHistory", field: "socialHistory" },
      { section: "personalHistory", field: "relationships" },
      { section: "personalHistory", field: "education" },
      { section: "personalHistory", field: "occupation" },
      { section: "summary", field: "summary" },
      { section: "summary", field: "fourthAmendmentWaiver" },
      { section: "signature", field: "name" },
      { section: "signature", field: "title" },
    ]);
  });

  it("doesn't count text holding only spaces", () => {
    const sections = sectionsWith({
      institutionalWorkHistory: resolveInstitutionalWorkHistory({
        fields: { workHistory: phiEdit("  \n ") },
      }),
    });

    expect(missingRequiredFields(sections, SIGNATURE, true)).toEqual([
      { section: "institutionalWorkHistory", field: "workHistory" },
    ]);
  });

  describe("Offense Information", () => {
    it("requires a sentencing date the PHI cleared, even when Atlas has one", () => {
      const sections = sectionsWith({
        offenseInformation: resolveOffenseInformation([ROBBERY], {
          fields: {
            psychologicalEvaluation: phiEdit("NO"),
            victim: phiEdit("YES"),
          },
          rows: {
            "1001": {
              source: "ATLAS",
              fields: { sentencingDate: phiEdit(null) },
            },
          },
        }),
      });

      expect(missingRequiredFields(sections, SIGNATURE, true)).toEqual([
        {
          section: "offenseInformation",
          field: "sentencingDate",
          rowId: "1001",
        },
      ]);
    });

    it("counts a sentencing date the PHI adds when Atlas has none", () => {
      const sections = sectionsWith({
        offenseInformation: resolveOffenseInformation(
          [{ ...ROBBERY, sentencingDate: undefined }],
          {
            fields: {
              psychologicalEvaluation: phiEdit("NO"),
              victim: phiEdit("NO"),
            },
            rows: {
              "1001": {
                source: "ATLAS",
                fields: { sentencingDate: phiEdit("2020-01-14") },
              },
            },
          },
        ),
      });

      expect(missingRequiredFields(sections, SIGNATURE, true)).toEqual([]);
    });
  });

  describe("Past Actions", () => {
    it("requires a date and notes on each past action", () => {
      const sections = sectionsWith({
        pastActions: resolvePastActions({
          rows: {
            phi_1: { source: "PHI", fields: { date: phiEdit("2023-04") } },
          },
        }),
      });

      expect(missingRequiredFields(sections, SIGNATURE, true)).toEqual([
        { section: "pastActions", field: "notes", rowId: "phi_1" },
      ]);
    });

    it("requires nothing of a report with no past actions", () => {
      const sections = sectionsWith({ pastActions: resolvePastActions({}) });

      expect(missingRequiredFields(sections, SIGNATURE, true)).toEqual([]);
    });
  });

  describe("Programming", () => {
    it("requires a status on a program whose Atlas status the report has no match for", () => {
      const sections = sectionsWith({
        programming: resolveProgramming(
          [{ ...WELDING, status: "INTERNAL_UNKNOWN" }],
          { fields: { residentComments: phiEdit("Wants to finish Welding.") } },
        ),
      });

      expect(missingRequiredFields(sections, SIGNATURE, true)).toEqual([
        { section: "programming", field: "status", rowId: "900201" },
      ]);
    });

    it("requires a date on a program from Atlas once Atlas has none for its status", () => {
      // Atlas has no end date for a program still in progress, so marking it
      // Completed leaves the date empty.
      const sections = sectionsWith({
        programming: resolveProgramming([WELDING], {
          fields: { residentComments: phiEdit("Wants to finish Welding.") },
          rows: {
            "900201": {
              source: "ATLAS",
              atlasLabel: "Welding, Enrolled 01/05/2026",
              fields: { status: phiEdit("COMPLETED") },
            },
          },
        }),
      });

      expect(missingRequiredFields(sections, SIGNATURE, true)).toEqual([
        { section: "programming", field: "date", rowId: "900201" },
      ]);
    });

    it("requires a program, status, and date on a program the PHI adds", () => {
      const sections = sectionsWith({
        programming: resolveProgramming([WELDING], {
          fields: { residentComments: phiEdit("Wants to finish Welding.") },
          rows: {
            phi_4: { source: "PHI", fields: { status: phiEdit("COMPLETED") } },
          },
        }),
      });

      expect(missingRequiredFields(sections, SIGNATURE, true)).toEqual([
        { section: "programming", field: "program", rowId: "phi_4" },
        { section: "programming", field: "date", rowId: "phi_4" },
      ]);
    });
  });

  describe("Disciplinary Offense Reports", () => {
    it("requires no comments from a resident with no DORs", () => {
      const sections = sectionsWith({
        disciplinaryReports: resolveDisciplinaryReports([], undefined),
      });

      expect(missingRequiredFields(sections, SIGNATURE, true)).toEqual([]);
    });
  });

  describe("Case Notes", () => {
    it("requires no tagged note when there's no note to tag", () => {
      const sections = sectionsWith({
        caseNotes: resolveCaseNotes([], undefined),
      });

      expect(missingRequiredFields(sections, SIGNATURE, false)).toEqual([]);
    });
  });

  describe("Criminal History", () => {
    it("requires the date, jurisdiction and case number, crime, and disposition on each case", () => {
      const sections = sectionsWith({
        criminalHistory: resolveCriminalHistory({
          rows: {
            phi_2: { source: "PHI", fields: { crime: phiEdit("Petit theft") } },
          },
        }),
      });

      expect(missingRequiredFields(sections, SIGNATURE, true)).toEqual([
        { section: "criminalHistory", field: "date", rowId: "phi_2" },
        {
          section: "criminalHistory",
          field: "jurisdictionAndCaseNumber",
          rowId: "phi_2",
        },
        { section: "criminalHistory", field: "disposition", rowId: "phi_2" },
      ]);
    });
  });

  describe("Personal History", () => {
    it("requires the substance on each substance use row", () => {
      const sections = sectionsWith({
        personalHistory: resolvePersonalHistory({
          fields: {
            socialHistory: phiEdit("Grew up in Boise."),
            relationships: phiEdit("Close with a sibling."),
            education: phiEdit("GED in 2025."),
            occupation: phiEdit("Line cook."),
          },
          rows: {
            phi_3: { source: "PHI", fields: { lastUse: phiEdit("2018") } },
          },
        }),
      });

      expect(missingRequiredFields(sections, SIGNATURE, true)).toEqual([
        { section: "personalHistory", field: "substance", rowId: "phi_3" },
      ]);
    });
  });

  describe("Signature", () => {
    it("requires a name that isn't blank", () => {
      expect(
        missingRequiredFields(
          completeSections(),
          { ...SIGNATURE, name: " " },
          true,
        ),
      ).toEqual([{ section: "signature", field: "name" }]);
    });
  });
});

describe("isFieldMissing", () => {
  const MISSING: MissingRequiredField[] = [
    { section: "summary", field: "summary" },
    { section: "pastActions", field: "notes", rowId: "phi_1" },
  ];

  it("finds a section's field, and a row's field by its row", () => {
    expect(isFieldMissing(MISSING, "summary", "summary")).toBe(true);
    expect(isFieldMissing(MISSING, "pastActions", "notes", "phi_1")).toBe(true);
    expect(isFieldMissing(MISSING, "pastActions", "notes", "phi_2")).toBe(
      false,
    );
    expect(isFieldMissing(MISSING, "pastActions", "notes")).toBe(false);
    expect(isFieldMissing(MISSING, "personalHistory", "summary")).toBe(false);
  });

  it("answers the same through isMissingIn", () => {
    const pastActions = isMissingIn(MISSING, "pastActions");

    expect(pastActions("notes", "phi_1")).toBe(true);
    expect(pastActions("date", "phi_1")).toBe(false);
  });
});
