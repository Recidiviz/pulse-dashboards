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
  ParoleDocProgram,
  ParoleProgramStatus,
  ParoleReportProgramStatus,
  ProgrammingInput,
} from "~datatypes";

import { formatISODateString } from "../../utils/formatStrings";
import {
  byDateNewestFirst,
  ResolvedRow,
  ResolvedSection,
  resolveSection,
  SectionConfig,
} from "./resolveSection";

export type ProgrammingFields = {
  residentComments: string;
};

/**
 * One program enrollment. The PHI can correct the first four. statusRawText
 * is Atlas's own status, such as "REMOVED: DISCIPLINARY", which the resolved
 * section carries so a submitted report keeps it. The date is an ISO date,
 * YYYY-MM-DD.
 */
export type ProgramRowFields = {
  program: string;
  status: ParoleReportProgramStatus;
  date: string;
  currentlyAssigned: boolean;
  statusRawText: string;
};

export type ResolvedProgramming = ResolvedSection<
  ProgrammingFields,
  ProgramRowFields
>;

export type ResolvedProgramRow = ResolvedRow<ProgramRowFields>;

type IdentifiedProgram = ParoleDocProgram & { externalId: string };

export const PROGRAM_REPORT_STATUS_LABELS: Record<
  ParoleReportProgramStatus,
  string
> = {
  ENROLLED: "Enrolled",
  WAITLISTED: "Waitlisted",
  REMOVED: "Removed",
  COMPLETED: "Completed",
};

// Each normalized status the profile sends, onto the report status Atlas's
// own status pre-fills. Every removal is REMOVED, whatever Atlas's reason,
// including Removed from Wait List (DENIED). Suspended (INTERNAL_UNKNOWN) and
// the rest map onto nothing, so the PHI picks a status.
const REPORT_STATUS_BY_PROGRAM_STATUS: Partial<
  Record<ParoleProgramStatus, ParoleReportProgramStatus>
> = {
  IN_PROGRESS: "ENROLLED",
  PENDING: "WAITLISTED",
  DISCHARGED_SUCCESSFUL: "COMPLETED",
  DISCHARGED_UNSUCCESSFUL: "REMOVED",
  DISCHARGED_OTHER: "REMOVED",
  DENIED: "REMOVED",
};

/**
 * Returns the report status a program's Atlas status pre-fills, or null for
 * a status with none, such as Suspended.
 *
 * @param status - The program's normalized status, as the profile sends it.
 */
export function reportStatusForProgram(
  status: ParoleProgramStatus,
): ParoleReportProgramStatus | null {
  return REPORT_STATUS_BY_PROGRAM_STATUS[status] ?? null;
}

/**
 * Returns Atlas's date for a program under a status: the waitlist date for
 * WAITLISTED, the end date for COMPLETED and REMOVED, and the start date
 * otherwise, including when the row has no status.
 *
 * @param program - The program as the profile sends it.
 * @param status - The status the row shows, which may be the PHI's.
 */
export function atlasDateForStatus(
  program: Pick<
    ParoleDocProgram,
    "referralDate" | "startDate" | "completionDate"
  >,
  status: ParoleReportProgramStatus | null,
): string | null {
  switch (status) {
    case "WAITLISTED":
      return program.referralDate ?? null;
    case "COMPLETED":
    case "REMOVED":
      return program.completionDate ?? null;
    default:
      return program.startDate ?? null;
  }
}

/**
 * Names a program by its course, Atlas's status, and the date for that
 * status, such as "Anger Management, Completed 06/12/2024". It labels the
 * program's row once the program drops out of Atlas.
 *
 * @param program - The program as the profile sends it.
 */
export function programLabel(program: ParoleDocProgram): string {
  const status = reportStatusForProgram(program.status);
  const date = atlasDateForStatus(program, status);
  const details = [
    status && PROGRAM_REPORT_STATUS_LABELS[status],
    date && formatISODateString(date, "MM/dd/yyyy"),
  ]
    .filter(Boolean)
    .join(" ");
  return details ? `${program.name}, ${details}` : program.name;
}

function identifiedPrograms(programs: ParoleDocProgram[]): IdentifiedProgram[] {
  return programs.filter(
    (program): program is IdentifiedProgram => program.externalId !== undefined,
  );
}

const programmingConfig: SectionConfig<
  ParoleDocProgram[],
  IdentifiedProgram,
  ProgrammingFields,
  ProgramRowFields
> = {
  // Atlas has no source for the Resident's Comments.
  fields: { residentComments: {} },
  rows: {
    fromAtlas: identifiedPrograms,
    id: (program) => program.externalId,
    label: programLabel,
    fields: {
      program: { fromAtlas: (program) => program.name },
      status: {
        fromAtlas: (program) => reportStatusForProgram(program.status),
      },
      date: {
        // Follows the status the row shows, so picking Completed shows
        // Atlas's end date. A status the PHI cleared counts as no status.
        fromAtlas: (program, entries) =>
          atlasDateForStatus(
            program,
            entries.status
              ? entries.status.value
              : reportStatusForProgram(program.status),
          ),
      },
      currentlyAssigned: { fromAtlas: (program) => program.requiredForRelease },
      statusRawText: { fromAtlas: (program) => program.statusRawText },
    },
    compare: byDateNewestFirst,
  },
};

/**
 * Returns the Programming the report shows: the Resident's Comments, and one
 * row per program enrollment, newest date first with undated rows last. A
 * program without an Atlas enrollment ID is left out, since nothing could
 * keep the PHI's input attached to it. Rows the PHI added follow the Atlas
 * rows among undated rows.
 *
 * Each value is the PHI's if they changed it, and otherwise Atlas's. Status
 * pre-fills from Atlas's status, mapped onto the report's four, and the date
 * follows the status the row shows. For example, if Atlas has an enrollment
 * that started 01/05/2026 and ended 04/30/2026 as Enrolled, and the PHI marked
 * it Completed (other fields left out):
 *
 *   Atlas:  900201  Welding  IN_PROGRESS  start 2026-01-05  end 2026-04-30
 *   PHI:    900201  status COMPLETED
 *
 * the row resolves to:
 *
 *   id      status     source  date        source  statusRawText
 *   900201  COMPLETED  PHI     2026-04-30  ATLAS   ENROLLED
 *
 * @param programs - The resident's programs as Atlas has them today.
 * @param input - The report's Programming input, or undefined if the PHI has
 *   entered nothing in the section.
 */
export function resolveProgramming(
  programs: ParoleDocProgram[],
  input: ProgrammingInput | undefined,
): ResolvedProgramming {
  return resolveSection(programmingConfig, programs, input);
}

/**
 * Returns a blank program the PHI is adding, before it has any values.
 *
 * @param id - The row's new PHI row id.
 */
export function blankProgramRow(id: string): ResolvedProgramRow {
  return resolveProgramming([], { rows: { [id]: { source: "PHI" } } }).rows[0];
}

/**
 * Returns what to save when the PHI changes a program's date: the date, and
 * on a row from Atlas whose status isn't the PHI's yet, the status the row
 * shows. Saving that status in the same write keeps the date with it, so if
 * Atlas later moves the program from Waitlisted to Enrolled, the PHI's
 * waitlist date doesn't turn into an enrollment date.
 *
 * @param row - The program row as resolveProgramming returned it.
 * @param date - The date the PHI picked, or null when they cleared it.
 */
export function programDateChanges(
  row: ResolvedProgramRow,
  date: string | null,
): Partial<{
  date: string | null;
  status: ParoleReportProgramStatus | null;
}> {
  if (row.status !== "IN_ATLAS" || row.fields.status.source === "PHI") {
    return { date };
  }
  return { date, status: row.fields.status.value };
}

/**
 * Returns the fields to revert, in one write, when the PHI reverts one of a
 * program's fields. Reverting the date also reverts a status that's the
 * PHI's but still matches Atlas's, which is the status programDateChanges
 * saved with the date. Otherwise that status would stay behind with no Edited
 * marker, and if Atlas later moved the program on, the row would show the old
 * status as the PHI's. A status the PHI changed from Atlas's stays, with its
 * own Revert to Atlas version.
 *
 * @param row - The program row as resolveProgramming returned it.
 * @param field - The field the PHI reverted.
 */
export function programRevertFields<Field extends keyof ProgramRowFields>(
  row: ResolvedProgramRow,
  field: Field,
): Array<Field | "status"> {
  const { status } = row.fields;
  if (
    field === "date" &&
    row.status === "IN_ATLAS" &&
    status.source === "PHI" &&
    status.value === status.atlasValue
  ) {
    return [field, "status"];
  }
  return [field];
}
