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

import { paroleBoardReportSchema, paroleCasesFixtureByState } from "~datatypes";

import { paroleBoardReportsFixture } from "../../../../tools/fixtures/paroleBoardReports";
import { ReportAtlasData, resolveReportSections } from "../reportSections";
import { reportSnapshots, sectionsFromSnapshots } from "../reportSnapshots";

// The offline report in progress, whose PHI input spans most sections, and
// the offline case it belongs to.
const REPORT = paroleBoardReportSchema.parse(paroleBoardReportsFixture.report);
const CASE = paroleCasesFixtureByState.US_ID[REPORT.pseudonymizedId];

const ATLAS: ReportAtlasData = {
  offenses: CASE.offenseHistory.offenses,
  programs: CASE.docPrograms,
  disciplinaryReports: CASE.conductHistory,
  caseNotes: CASE.caseNotes,
  hasTaggableCaseNotes: true,
  securityThreatGroup: CASE.stg,
  healthAssessments: {
    mentalHealthLevelOfCare: "3/M — High",
    assessments: CASE.riskAssessments,
  },
  hearingHistory: CASE.hearingHistory ?? [],
};

const SECTIONS = resolveReportSections(ATLAS, REPORT.sections);

/** Returns value as Firestore reads it back, with each Date as a Timestamp. */
function asReadFromFirestore(value: unknown): unknown {
  if (value instanceof Date) return Timestamp.fromDate(value);
  if (Array.isArray(value)) return value.map(asReadFromFirestore);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        asReadFromFirestore(entry),
      ]),
    );
  }
  return value;
}

/**
 * Returns the path of every value Firestore refuses to store: an undefined
 * value, and an array directly inside another array.
 */
function unstorableValuePaths(
  value: unknown,
  path = "",
  inArray = false,
): string[] {
  if (value === undefined) return [path];
  if (Array.isArray(value)) {
    if (inArray) return [path];
    return value.flatMap((entry, i) =>
      unstorableValuePaths(entry, `${path}[${i}]`, true),
    );
  }
  if (value !== null && typeof value === "object" && !(value instanceof Date)) {
    return Object.entries(value).flatMap(([key, entry]) =>
      unstorableValuePaths(entry, `${path}.${key}`),
    );
  }
  return [];
}

/** Writes snapshots, then reads them back the way Firestore returns them. */
function roundTrip(snapshots: ReturnType<typeof reportSnapshots>) {
  return sectionsFromSnapshots(
    asReadFromFirestore(snapshots.manifest),
    asReadFromFirestore(snapshots.sections) as Record<string, unknown>,
  );
}

describe("reportSnapshots", () => {
  it("writes every section and lists them in the manifest", () => {
    const { manifest, sections } = reportSnapshots(SECTIONS);

    expect(manifest).toEqual({
      schemaVersion: 1,
      sectionKeys: Object.keys(SECTIONS),
    });
    expect(sections).toEqual(SECTIONS);
  });

  it("writes nothing Firestore refuses to store", () => {
    expect(unstorableValuePaths(reportSnapshots(SECTIONS).sections)).toEqual(
      [],
    );
  });
});

describe("sectionsFromSnapshots", () => {
  it("reads back every section as it was written", () => {
    expect(roundTrip(reportSnapshots(SECTIONS))).toEqual(SECTIONS);
  });

  it("reads editedAt back as a Date", () => {
    const sections = roundTrip(reportSnapshots(SECTIONS));

    expect(sections.offenseInformation?.fields.victim.editedAt).toBeInstanceOf(
      Date,
    );
  });

  it("leaves out a section the manifest doesn't list", () => {
    const sections = sectionsFromSnapshots(
      { schemaVersion: 1, sectionKeys: ["summary"] },
      asReadFromFirestore(reportSnapshots(SECTIONS).sections) as Record<
        string,
        unknown
      >,
    );

    expect(Object.keys(sections)).toEqual(["summary"]);
  });

  it("skips a section this version of the app doesn't know", () => {
    const sections = sectionsFromSnapshots(
      { schemaVersion: 1, sectionKeys: ["summary", "victimImpact"] },
      {
        summary: asReadFromFirestore(SECTIONS.summary),
        victimImpact: { fields: {}, rows: [] },
      },
    );

    expect(Object.keys(sections)).toEqual(["summary"]);
  });

  it("fails on a schema version it doesn't know", () => {
    expect(() =>
      sectionsFromSnapshots({ schemaVersion: 2, sectionKeys: [] }, {}),
    ).toThrow("schema version 2");
  });

  it("fails when the manifest doesn't parse", () => {
    expect(() => sectionsFromSnapshots(undefined, {})).toThrow(
      "snapshot manifest",
    );
  });

  it("fails when a section the manifest lists has no snapshot", () => {
    expect(() =>
      sectionsFromSnapshots({ schemaVersion: 1, sectionKeys: ["summary"] }, {}),
    ).toThrow("summary snapshot");
  });

  it("fails when a snapshot doesn't parse", () => {
    expect(() =>
      sectionsFromSnapshots(
        { schemaVersion: 1, sectionKeys: ["pastActions"] },
        { pastActions: { fields: {}, rows: [{ id: "phi_1", status: "NEW" }] } },
      ),
    ).toThrow("pastActions snapshot");
  });
});
