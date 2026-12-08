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

import { Timestamp } from "firebase/firestore";

import {
  paroleBoardReportSchema,
  paroleBoardReportSectionSnapshotSchema,
  paroleBoardReportsForResidentSchema,
  paroleBoardReportSnapshotManifestSchema,
} from "./reportSchema";

const EDITED_AT = new Date("2026-11-02T15:00:00Z");

const phiEdit = <T>(value: T) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: EDITED_AT,
});

const baseReport = {
  stateCode: "US_ID",
  pseudonymizedId: "pid123",
  hearing: { hearingDate: "2026-12-01", hearingType: "Regular Hearing" },
  status: "IN_PROGRESS",
  createdBy: "phi@us_id.gov",
  createdAt: EDITED_AT,
  updatedBy: "phi@us_id.gov",
  updatedAt: EDITED_AT,
};

const withOffenseInformation = (offenseInformation: unknown) => ({
  ...baseReport,
  sections: { offenseInformation },
});

describe("paroleBoardReportSchema", () => {
  it("parses a report with Offense Information input", () => {
    const report = paroleBoardReportSchema.parse(
      withOffenseInformation({
        fields: {
          psychologicalEvaluation: phiEdit("NO"),
          victim: phiEdit("YES"),
        },
        rows: {
          "1001": {
            source: "ATLAS",
            atlasLabel: "Robbery §18-6501, Case # CR25-08-1142",
            fields: { sentencingDate: phiEdit("2025-08-15") },
          },
        },
      }),
    );

    expect(report.sections.offenseInformation?.fields?.victim?.value).toBe(
      "YES",
    );
    expect(
      report.sections.offenseInformation?.rows?.["1001"].fields?.sentencingDate
        ?.value,
    ).toBe("2025-08-15");
  });

  it("parses Firestore Timestamps as well as Dates", () => {
    const createdAt = Timestamp.fromDate(EDITED_AT);

    expect(
      paroleBoardReportSchema.parse({ ...baseReport, createdAt }).createdAt,
    ).toBe(createdAt);
  });

  it("parses a report with no sections, as a report created before any section existed", () => {
    expect(paroleBoardReportSchema.parse(baseReport).sections).toEqual({});
  });

  it("accepts a null value, which records that the PHI cleared the field", () => {
    const report = paroleBoardReportSchema.parse(
      withOffenseInformation({ fields: { victim: phiEdit(null) } }),
    );

    expect(report.sections.offenseInformation?.fields?.victim?.value).toBe(
      null,
    );
  });

  it("parses a row the PHI removed, which has no edited fields", () => {
    const report = paroleBoardReportSchema.parse(
      withOffenseInformation({
        rows: {
          "1001": {
            source: "ATLAS",
            removed: { by: "phi@us_id.gov", at: EDITED_AT },
          },
        },
      }),
    );

    expect(report.sections.offenseInformation?.rows?.["1001"].removed).toEqual({
      by: "phi@us_id.gov",
      at: EDITED_AT,
    });
  });

  it("rejects a status outside IN_PROGRESS, SUBMITTED and ARCHIVED", () => {
    expect(
      paroleBoardReportSchema.safeParse({ ...baseReport, status: "DRAFT" })
        .success,
    ).toBe(false);
  });

  it.each([
    ["Psychological Evaluation", { psychologicalEvaluation: phiEdit("MAYBE") }],
    ["Victim", { victim: phiEdit("MAYBE") }],
  ])("rejects a %s value outside its options", (_label, fields) => {
    expect(
      paroleBoardReportSchema.safeParse(withOffenseInformation({ fields }))
        .success,
    ).toBe(false);
  });

  it("reads the old NONE Psychological Evaluation as a cleared field", () => {
    const report = paroleBoardReportSchema.parse(
      withOffenseInformation({
        fields: { psychologicalEvaluation: phiEdit("NONE") },
      }),
    );

    expect(
      report.sections.offenseInformation?.fields?.psychologicalEvaluation,
    ).toEqual({ ...phiEdit("NONE"), value: null });
  });

  it("rejects a hearing date that is not YYYY-MM-DD", () => {
    expect(
      paroleBoardReportSchema.safeParse({
        ...baseReport,
        hearing: { hearingDate: "12/01/2026" },
      }).success,
    ).toBe(false);
  });

  it("rejects a sentencing date that is not YYYY-MM-DD", () => {
    expect(
      paroleBoardReportSchema.safeParse(
        withOffenseInformation({
          rows: {
            "1001": {
              source: "ATLAS",
              fields: { sentencingDate: phiEdit("08/15/2025") },
            },
          },
        }),
      ).success,
    ).toBe(false);
  });

  it("parses a report with Past Actions rows the PHI added", () => {
    const rowId = "phi_1793800000000_a1b2c3d4";
    const report = paroleBoardReportSchema.parse({
      ...baseReport,
      sections: {
        pastActions: {
          rows: {
            [rowId]: {
              source: "PHI",
              fields: {
                date: phiEdit("2015-03"),
                notes: phiEdit("Sentenced, entered custody"),
              },
            },
          },
        },
      },
    });

    expect(report.sections.pastActions?.rows?.[rowId].fields?.date?.value).toBe(
      "2015-03",
    );
  });

  it.each(["2015-03-01", "2015-13", "2015-3", "03/2015"])(
    "rejects a Past Actions date of %s, which is not a YYYY-MM month",
    (date) => {
      expect(
        paroleBoardReportSchema.safeParse({
          ...baseReport,
          sections: {
            pastActions: {
              rows: {
                phi_1: { source: "PHI", fields: { date: phiEdit(date) } },
              },
            },
          },
        }).success,
      ).toBe(false);
    },
  );

  it("parses Past Actions notes longer than the input allows, so one long note can't break the report", () => {
    expect(
      paroleBoardReportSchema.safeParse({
        ...baseReport,
        sections: {
          pastActions: {
            rows: {
              phi_1: {
                source: "PHI",
                fields: { notes: phiEdit("x".repeat(300)) },
              },
            },
          },
        },
      }).success,
    ).toBe(true);
  });

  it("parses a report with a Description of Crime(s) for an instant offense", () => {
    const report = paroleBoardReportSchema.parse({
      ...baseReport,
      sections: {
        descriptionOfCrimes: {
          rows: {
            "1001": {
              source: "ATLAS",
              atlasLabel: "Robbery §18-6501, Case # CR25-08-1142",
              fields: {
                description: phiEdit(
                  "Took about $300 from a store clerk at gunpoint.\n\nArrested two blocks away.",
                ),
                residentComments: phiEdit(null),
              },
            },
          },
        },
      },
    });

    const row = report.sections.descriptionOfCrimes?.rows?.["1001"];
    expect(row?.fields?.description?.value).toBe(
      "Took about $300 from a store clerk at gunpoint.\n\nArrested two blocks away.",
    );
    expect(row?.fields?.residentComments?.value).toBeNull();
  });

  it("parses a Description of Crime(s) longer than the input allows, so one long description can't break the report", () => {
    expect(
      paroleBoardReportSchema.safeParse({
        ...baseReport,
        sections: {
          descriptionOfCrimes: {
            rows: {
              "1001": {
                source: "ATLAS",
                fields: { description: phiEdit("x".repeat(1501)) },
              },
            },
          },
        },
      }).success,
    ).toBe(true);
  });

  it("parses a report with Criminal History cases and the prosecutor's comment", () => {
    const rowId = "phi_1793800000000_a1b2c3d4";
    const report = paroleBoardReportSchema.parse({
      ...baseReport,
      sections: {
        criminalHistory: {
          fields: {
            detainersWarrantsNoContactOrders: phiEdit(null),
            prosecutorContact: phiEdit("CONTACTED_WITH_COMMENT"),
            prosecutorComment: phiEdit("The office opposes parole."),
          },
          rows: {
            [rowId]: {
              source: "PHI",
              fields: {
                date: phiEdit("2025-02-18"),
                jurisdictionAndCaseNumber: phiEdit(
                  "Canyon County, Idaho\nCR25-08-1142",
                ),
                crime: phiEdit("1) Robbery (F)\n2) Escape (F)"),
                disposition: phiEdit("1) 10 years\n2) 1 year, consecutive"),
              },
            },
          },
        },
      },
    });

    const criminalHistory = report.sections.criminalHistory;
    expect(criminalHistory?.fields?.prosecutorContact?.value).toBe(
      "CONTACTED_WITH_COMMENT",
    );
    expect(
      criminalHistory?.fields?.detainersWarrantsNoContactOrders?.value,
    ).toBeNull();
    expect(criminalHistory?.rows?.[rowId].fields?.date?.value).toBe(
      "2025-02-18",
    );
    expect(criminalHistory?.rows?.[rowId].fields?.crime?.value).toBe(
      "1) Robbery (F)\n2) Escape (F)",
    );
  });

  it("rejects a Criminal History date that is not YYYY-MM-DD", () => {
    expect(
      paroleBoardReportSchema.safeParse({
        ...baseReport,
        sections: {
          criminalHistory: {
            rows: {
              phi_1: {
                source: "PHI",
                fields: { date: phiEdit("02/18/2025") },
              },
            },
          },
        },
      }).success,
    ).toBe(false);
  });

  it("parses Criminal History text longer than the input allows, so one long entry can't break the report", () => {
    expect(
      paroleBoardReportSchema.safeParse({
        ...baseReport,
        sections: {
          criminalHistory: {
            fields: { prosecutorComment: phiEdit("x".repeat(1_501)) },
            rows: {
              phi_1: {
                source: "PHI",
                fields: { crime: phiEdit("x".repeat(251)) },
              },
            },
          },
        },
      }).success,
    ).toBe(true);
  });

  it("rejects a prosecutor answer outside its options", () => {
    expect(
      paroleBoardReportSchema.safeParse({
        ...baseReport,
        sections: {
          criminalHistory: {
            fields: { prosecutorContact: phiEdit("CONTACTED") },
          },
        },
      }).success,
    ).toBe(false);
  });

  it("parses a report with Personal History boxes and substance rows", () => {
    const rowId = "phi_1793800000000_a1b2c3d4";
    const report = paroleBoardReportSchema.parse({
      ...baseReport,
      sections: {
        personalHistory: {
          fields: {
            socialHistory: phiEdit("Raised by an aunt in a small town."),
            military: phiEdit(null),
            residentComments: phiEdit("Says they haven't used since 2023."),
          },
          rows: {
            [rowId]: {
              source: "PHI",
              fields: {
                substance: phiEdit("Alcohol"),
                ageOfFirstUse: phiEdit(16),
                lastUse: phiEdit("2023-10"),
                heaviestUse: phiEdit("Daily, for about two years"),
              },
            },
          },
        },
      },
    });

    const { fields, rows } = report.sections.personalHistory ?? {};
    expect(fields?.socialHistory?.value).toBe(
      "Raised by an aunt in a small town.",
    );
    expect(fields?.military?.value).toBeNull();
    expect(rows?.[rowId].fields?.ageOfFirstUse?.value).toBe(16);
    expect(rows?.[rowId].fields?.lastUse?.value).toBe("2023-10");
  });

  it.each([
    ["text", "16"],
    ["a fraction", 16.5],
  ])("rejects an age of first use given as %s", (_, age) => {
    expect(
      paroleBoardReportSchema.safeParse({
        ...baseReport,
        sections: {
          personalHistory: {
            rows: {
              phi_1: { source: "PHI", fields: { ageOfFirstUse: phiEdit(age) } },
            },
          },
        },
      }).success,
    ).toBe(false);
  });

  it("parses an age of first use outside the input's 1 to 100, so one odd age can't break the report", () => {
    expect(
      paroleBoardReportSchema.safeParse({
        ...baseReport,
        sections: {
          personalHistory: {
            rows: {
              phi_1: { source: "PHI", fields: { ageOfFirstUse: phiEdit(0) } },
            },
          },
        },
      }).success,
    ).toBe(true);
  });

  it("parses a report with a corrected, a removed, and an added Hearing History row", () => {
    const addedRowId = "phi_1793800000000_a1b2c3d4";
    const report = paroleBoardReportSchema.parse({
      ...baseReport,
      sections: {
        hearingHistory: {
          rows: {
            "930102": {
              source: "ATLAS",
              atlasLabel: "11/2019, Hearing, Deny Parole & Pass to FTRD",
              fields: {
                outcome: phiEdit("Denied, passed to full term release date"),
              },
            },
            "930103": {
              source: "ATLAS",
              atlasLabel: "5/2021, Executive Decision, Schedule Hearing",
              removed: { by: "phi@us_id.gov", at: EDITED_AT },
            },
            [addedRowId]: {
              source: "PHI",
              fields: {
                date: phiEdit("2016-03"),
                hearingType: phiEdit("Initial Hearing"),
                outcome: phiEdit(null),
              },
            },
          },
        },
      },
    });

    const rows = report.sections.hearingHistory?.rows;
    expect(rows?.["930102"].fields?.outcome?.value).toBe(
      "Denied, passed to full term release date",
    );
    expect(rows?.["930103"].removed?.by).toBe("phi@us_id.gov");
    expect(rows?.[addedRowId].fields?.date?.value).toBe("2016-03");
  });

  it("rejects a Hearing History date that is a full date rather than a YYYY-MM month", () => {
    expect(
      paroleBoardReportSchema.safeParse({
        ...baseReport,
        sections: {
          hearingHistory: {
            rows: {
              phi_1: { source: "PHI", fields: { date: phiEdit("2018-01-15") } },
            },
          },
        },
      }).success,
    ).toBe(false);
  });

  it("parses a hearing type and outcome longer than the inputs allow, so one long entry can't break the report", () => {
    expect(
      paroleBoardReportSchema.safeParse({
        ...baseReport,
        sections: {
          hearingHistory: {
            rows: {
              "930101": {
                source: "ATLAS",
                fields: {
                  hearingType: phiEdit("x".repeat(101)),
                  outcome: phiEdit("x".repeat(251)),
                },
              },
            },
          },
        },
      }).success,
    ).toBe(true);
  });

  it("parses a report with every Institutional History section", () => {
    const addedRowId = "phi_1793800000000_a1b2c3d4";
    const report = paroleBoardReportSchema.parse({
      ...baseReport,
      sections: {
        institutionalWorkHistory: {
          fields: { workHistory: phiEdit("Kitchen crew since 2024.") },
        },
        programming: {
          fields: { residentComments: phiEdit("Wants to finish welding.") },
          rows: {
            "500101": {
              source: "ATLAS",
              atlasLabel: "Anger Management, Removed 03/02/2025",
              fields: {
                status: phiEdit("REMOVED"),
                date: phiEdit("2025-03-04"),
                currentlyAssigned: phiEdit(true),
              },
            },
            "500102": {
              source: "ATLAS",
              atlasLabel: "Welding, Waitlisted 01/10/2026",
              removed: { by: "phi@us_id.gov", at: EDITED_AT },
            },
            [addedRowId]: {
              source: "PHI",
              fields: { program: phiEdit("Thinking for a Change") },
            },
          },
        },
        disciplinaryReports: {
          fields: {
            residentComments: phiEdit("Says the fight was self-defense."),
          },
        },
        caseNotes: {
          rows: {
            "700102": {
              source: "ATLAS",
              atlasLabel: "03/14/2026, Case Manager Contact",
              fields: { tag: phiEdit("FACILITY") },
            },
          },
        },
        securityThreatGroup: {
          fields: { residentComments: phiEdit(null) },
        },
        healthAssessments: {
          fields: { physicalHealth: phiEdit("Manages diabetes with insulin.") },
        },
      },
    });

    const { sections } = report;
    expect(sections.institutionalWorkHistory?.fields?.workHistory?.value).toBe(
      "Kitchen crew since 2024.",
    );
    const programs = sections.programming?.rows;
    expect(programs?.["500101"].fields?.status?.value).toBe("REMOVED");
    expect(programs?.["500101"].fields?.date?.value).toBe("2025-03-04");
    expect(programs?.["500101"].fields?.currentlyAssigned?.value).toBe(true);
    expect(programs?.["500102"].removed?.by).toBe("phi@us_id.gov");
    expect(programs?.[addedRowId].fields?.program?.value).toBe(
      "Thinking for a Change",
    );
    expect(sections.caseNotes?.rows?.["700102"].fields?.tag?.value).toBe(
      "FACILITY",
    );
    expect(
      sections.securityThreatGroup?.fields?.residentComments?.value,
    ).toBeNull();
    expect(sections.healthAssessments?.fields?.physicalHealth?.value).toBe(
      "Manages diabetes with insulin.",
    );
  });

  it.each([
    [
      "a program status outside its four",
      "programming",
      { status: "SUSPENDED" },
    ],
    [
      "a program date that is not YYYY-MM-DD",
      "programming",
      { date: "03/04/2025" },
    ],
    [
      "Currently Assigned given as text",
      "programming",
      { currentlyAssigned: "yes" },
    ],
    ["a case note tag outside its two", "caseNotes", { tag: "SUPPORTIVE" }],
  ])("rejects %s", (_, section, rowFields) => {
    const fields = Object.fromEntries(
      Object.entries(rowFields).map(([name, value]) => [name, phiEdit(value)]),
    );
    expect(
      paroleBoardReportSchema.safeParse({
        ...baseReport,
        sections: {
          [section]: { rows: { "500101": { source: "ATLAS", fields } } },
        },
      }).success,
    ).toBe(false);
  });

  it("parses Institutional History text longer than the inputs allow, so one long entry can't break the report", () => {
    const long = phiEdit("x".repeat(1_501));
    expect(
      paroleBoardReportSchema.safeParse({
        ...baseReport,
        sections: {
          institutionalWorkHistory: { fields: { workHistory: long } },
          programming: {
            fields: { residentComments: long },
            rows: { phi_1: { source: "PHI", fields: { program: long } } },
          },
          disciplinaryReports: { fields: { residentComments: long } },
          securityThreatGroup: { fields: { residentComments: long } },
          healthAssessments: { fields: { physicalHealth: long } },
        },
      }).success,
    ).toBe(true);
  });

  it("parses a tagged case note's copy of itself", () => {
    const copy = {
      date: "2026-03-14",
      type: "Supervision Notes",
      contactTypes: ["Positive"],
      contactTypeCodes: ["POS"],
      body: "Attended the scheduled office meeting.",
    };
    const report = paroleBoardReportSchema.parse({
      ...baseReport,
      sections: {
        caseNotes: {
          rows: {
            "910001": {
              source: "ATLAS",
              atlasLabel: "03/14/2026, Supervision Notes",
              atlasCopy: copy,
              fields: { tag: phiEdit("FACILITY") },
            },
          },
        },
      },
    });

    expect(report.sections.caseNotes?.rows?.["910001"].atlasCopy).toEqual(copy);
  });

  it("rejects a case note copy missing the note's text", () => {
    expect(
      paroleBoardReportSchema.safeParse({
        ...baseReport,
        sections: {
          caseNotes: {
            rows: {
              "910001": {
                source: "ATLAS",
                atlasCopy: {
                  date: "2026-03-14",
                  type: "Supervision Notes",
                  contactTypes: [],
                  contactTypeCodes: [],
                },
                fields: { tag: phiEdit("FACILITY") },
              },
            },
          },
        },
      }).success,
    ).toBe(false);
  });

  it("parses a report with a Community Reentry Plan", () => {
    const report = paroleBoardReportSchema.parse({
      ...baseReport,
      sections: {
        communityReentryPlan: {
          fields: {
            housing: phiEdit("Plans to live with a sibling after release."),
            supportNetwork: phiEdit(null),
          },
        },
      },
    });

    expect(report.sections.communityReentryPlan?.fields?.housing?.value).toBe(
      "Plans to live with a sibling after release.",
    );
    expect(
      report.sections.communityReentryPlan?.fields?.supportNetwork?.value,
    ).toBeNull();
  });

  it("parses a report with a Summary and the 4th Amendment Waiver answer", () => {
    const report = paroleBoardReportSchema.parse({
      ...baseReport,
      sections: {
        summary: {
          fields: {
            summary: phiEdit("The resident was cooperative throughout."),
            fourthAmendmentWaiver: phiEdit("INTERVIEW_NOT_CONDUCTED"),
          },
        },
      },
    });

    expect(report.sections.summary?.fields?.summary?.value).toBe(
      "The resident was cooperative throughout.",
    );
    expect(report.sections.summary?.fields?.fourthAmendmentWaiver?.value).toBe(
      "INTERVIEW_NOT_CONDUCTED",
    );
  });

  it("parses a Summary longer than the input allows, so one long summary can't break the report", () => {
    expect(
      paroleBoardReportSchema.safeParse({
        ...baseReport,
        sections: {
          summary: { fields: { summary: phiEdit("x".repeat(10_001)) } },
        },
      }).success,
    ).toBe(true);
  });

  it("rejects a 4th Amendment Waiver answer outside its options", () => {
    expect(
      paroleBoardReportSchema.safeParse({
        ...baseReport,
        sections: {
          summary: { fields: { fourthAmendmentWaiver: phiEdit("NO") } },
        },
      }).success,
    ).toBe(false);
  });

  it("rejects a row without a source", () => {
    expect(
      paroleBoardReportSchema.safeParse(
        withOffenseInformation({
          rows: {
            "1001": { fields: { sentencingDate: phiEdit("2025-08-15") } },
          },
        }),
      ).success,
    ).toBe(false);
  });
});

describe("paroleBoardReportsForResidentSchema", () => {
  it("parses a resident with no report in progress", () => {
    expect(
      paroleBoardReportsForResidentSchema.parse({
        stateCode: "US_ID",
        activeReportId: null,
        latestReport: {
          reportId: "report1",
          status: "SUBMITTED",
          hearingDate: "2026-03-24",
        },
      }).activeReportId,
    ).toBeNull();
  });

  it("parses a resident with no reports yet", () => {
    expect(
      paroleBoardReportsForResidentSchema.parse({
        stateCode: "US_ID",
        activeReportId: null,
        latestReport: null,
      }).latestReport,
    ).toBeNull();
  });

  it("rejects a latest report hearing date that is not YYYY-MM-DD", () => {
    expect(
      paroleBoardReportsForResidentSchema.safeParse({
        stateCode: "US_ID",
        activeReportId: null,
        latestReport: {
          reportId: "report1",
          status: "SUBMITTED",
          hearingDate: "2026-03-24T00:00:00Z",
        },
      }).success,
    ).toBe(false);
  });
});

describe("paroleBoardReportSnapshotManifestSchema", () => {
  it("parses a manifest, keeping section keys it doesn't know", () => {
    expect(
      paroleBoardReportSnapshotManifestSchema.parse({
        schemaVersion: 1,
        sectionKeys: ["summary", "victimImpact"],
      }),
    ).toEqual({ schemaVersion: 1, sectionKeys: ["summary", "victimImpact"] });
  });

  it("rejects a manifest with no schema version", () => {
    expect(
      paroleBoardReportSnapshotManifestSchema.safeParse({
        sectionKeys: ["summary"],
      }).success,
    ).toBe(false);
  });
});

describe("paroleBoardReportSectionSnapshotSchema", () => {
  // An Offense Information snapshot as Firestore reads it back: one field the
  // PHI set, and one offense whose sentencing date they corrected.
  const snapshot = {
    fields: {
      victim: {
        value: "YES",
        source: "PHI",
        atlasValue: null,
        editedBy: "phi@us_id.gov",
        editedAt: Timestamp.fromDate(EDITED_AT),
      },
    },
    rows: [
      {
        id: "1001",
        status: "IN_ATLAS",
        label: "Robbery §18-6501, Case # CR25-08-1142",
        fields: {
          sentencingDate: {
            value: "2025-08-15",
            source: "PHI",
            atlasValue: "2025-08-12",
            editedBy: "phi@us_id.gov",
            editedAt: Timestamp.fromDate(EDITED_AT),
          },
          conviction: {
            value: "Robbery",
            source: "ATLAS",
            atlasValue: "Robbery",
            editedBy: null,
            editedAt: null,
          },
        },
      },
    ],
  };

  it("reads each editedAt back as a Date", () => {
    const parsed = paroleBoardReportSectionSnapshotSchema.parse(snapshot);

    expect(parsed.fields["victim"].editedAt).toEqual(EDITED_AT);
    expect(parsed.rows[0].fields["sentencingDate"].editedAt).toEqual(EDITED_AT);
    expect(parsed.rows[0].fields["conviction"].editedAt).toBeNull();
  });

  it("keeps Atlas values alongside the PHI's", () => {
    const parsed = paroleBoardReportSectionSnapshotSchema.parse(snapshot);

    expect(parsed.rows[0].fields["sentencingDate"]).toMatchObject({
      value: "2025-08-15",
      atlasValue: "2025-08-12",
    });
  });

  it("rejects a row with a status the resolver never gives", () => {
    expect(
      paroleBoardReportSectionSnapshotSchema.safeParse({
        ...snapshot,
        rows: [{ ...snapshot.rows[0], status: "REMOVED" }],
      }).success,
    ).toBe(false);
  });

  it("rejects a field with no source", () => {
    expect(
      paroleBoardReportSectionSnapshotSchema.safeParse({
        fields: { victim: { value: "YES", editedBy: null, editedAt: null } },
        rows: [],
      }).success,
    ).toBe(false);
  });
});
