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
  PAROLE_BOARD_REPORT_SNAPSHOT_SCHEMA_VERSION,
  paroleBoardReportSectionSnapshotSchema,
  ParoleBoardReportSnapshotManifest,
  paroleBoardReportSnapshotManifestSchema,
} from "~datatypes";

import { ResolvedReportSections } from "./reportSections";

type SnapshotSectionKey = keyof ResolvedReportSections;

// Every section this version of the app snapshots and reads. The type makes
// it list each key in ResolvedReportSections, and nothing else.
const KNOWN_SECTIONS: Record<SnapshotSectionKey, true> = {
  offenseInformation: true,
  pastActions: true,
  descriptionOfCrimes: true,
  institutionalWorkHistory: true,
  programming: true,
  disciplinaryReports: true,
  caseNotes: true,
  securityThreatGroup: true,
  healthAssessments: true,
  criminalHistory: true,
  personalHistory: true,
  hearingHistory: true,
  communityReentryPlan: true,
  summary: true,
};

function isKnownSection(key: string): key is SnapshotSectionKey {
  return Object.hasOwn(KNOWN_SECTIONS, key);
}

/**
 * What submitting a report writes beside it: a manifest at
 * snapshot/manifest, and each section at snapshot/{sectionKey}.
 */
export type ParoleBoardReportSnapshots = {
  manifest: ParoleBoardReportSnapshotManifest;
  sections: ResolvedReportSections;
};

/**
 * Returns the snapshot documents that submitting a report writes, from the
 * sections as the profile resolved them. Each section's snapshot is its
 * resolved output as is, since resolveSection leaves no undefined values for
 * Firestore to reject. For example, for a report with every section:
 *
 *   manifest: { schemaVersion: 1,
 *               sectionKeys: ["offenseInformation", ..., "summary"] }
 *   sections: { offenseInformation: { fields, rows }, ...,
 *               summary: { fields, rows: [] } }
 *
 * @param sections - The report's sections, from
 *   ParoleBoardReportPresenter.sections.
 */
export function reportSnapshots(
  sections: ResolvedReportSections,
): ParoleBoardReportSnapshots {
  return {
    manifest: {
      schemaVersion: PAROLE_BOARD_REPORT_SNAPSHOT_SCHEMA_VERSION,
      sectionKeys: Object.keys(sections),
    },
    sections,
  };
}

/**
 * Reads a submitted report's sections back from its snapshot documents, as
 * the profile resolved them when the PHI submitted the report. A section the
 * manifest doesn't list, because the report was submitted before the section
 * existed, is left out. So is a listed section this version of the app
 * doesn't know.
 *
 * @param manifest - The data of the report's snapshot/manifest document.
 * @param snapshotsByKey - The data of each snapshot/{sectionKey} document,
 *   keyed by section key.
 * @throws If the manifest or a listed snapshot is missing or doesn't parse,
 *   or the manifest's schemaVersion is one this version of the app doesn't
 *   know. The messages name only the section, never the report's contents.
 */
export function sectionsFromSnapshots(
  manifest: unknown,
  snapshotsByKey: Record<string, unknown>,
): Partial<ResolvedReportSections> {
  const parsedManifest =
    paroleBoardReportSnapshotManifestSchema.safeParse(manifest);
  if (!parsedManifest.success) {
    throw new Error("Failed to parse the PHI report's snapshot manifest");
  }
  const { schemaVersion, sectionKeys } = parsedManifest.data;
  if (schemaVersion !== PAROLE_BOARD_REPORT_SNAPSHOT_SCHEMA_VERSION) {
    throw new Error(
      `The PHI report's snapshots use schema version ${schemaVersion}, which this app can't read`,
    );
  }

  const sections: Partial<Record<SnapshotSectionKey, unknown>> = {};
  sectionKeys.filter(isKnownSection).forEach((key) => {
    const parsed = paroleBoardReportSectionSnapshotSchema.safeParse(
      snapshotsByKey[key],
    );
    if (!parsed.success) {
      throw new Error(`Failed to parse the PHI report's ${key} snapshot`);
    }
    sections[key] = parsed.data;
  });
  // The schema checks each snapshot's shape. Its values are the section
  // resolver's output, which reportSnapshots wrote as is.
  return sections as Partial<ResolvedReportSections>;
}
