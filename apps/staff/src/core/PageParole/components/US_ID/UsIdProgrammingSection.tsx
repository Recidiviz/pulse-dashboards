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

import { spacing, typography } from "@recidiviz/design-system";
import { rem } from "polished";
import { useMemo, useRef, useState } from "react";
import styled from "styled-components";

import {
  ParoleDocProgram,
  ParoleEdovoProgram,
  ParoleProgramEnrollmentType,
  ParoleProgramStatus,
} from "~datatypes";
import { palette } from "~design-system";

import { Pagination } from "../../../Pagination/Pagination";
import {
  ParoleSubsection,
  ParoleSubsectionCaption,
  ParoleSubsectionHeading,
  ParoleSubsectionTitle,
} from "../ParoleCaseProfileStyles";
import { SectionAnchor } from "../SectionAnchor";
import { formatDateNumeric } from "../shared";
import {
  UsIdProgrammingReport,
  UsIdProgrammingReportSection,
} from "./UsIdProgrammingReportSection";

type ProgramDateType = "completion" | "start" | "referral";

const US_ID_PROGRAM_STATUSES = [
  "IN_PROGRESS",
  "PENDING",
  "DISCHARGED_SUCCESSFUL",
  "DISCHARGED_UNSUCCESSFUL",
  "DISCHARGED_OTHER",
  "DENIED",
  "INTERNAL_UNKNOWN",
] as const satisfies ReadonlyArray<ParoleProgramStatus>;

type UsIdProgramStatus = (typeof US_ID_PROGRAM_STATUSES)[number];

function isUsIdProgramStatus(
  status: ParoleProgramStatus,
): status is UsIdProgramStatus {
  return (
    US_ID_PROGRAM_STATUSES as ReadonlyArray<ParoleProgramStatus>
  ).includes(status);
}

const PROGRAM_STATUS_DISPLAY: Record<
  UsIdProgramStatus,
  { label: string; datedBy: ProgramDateType }
> = {
  IN_PROGRESS: { label: "Enrolled", datedBy: "start" },
  PENDING: { label: "Waitlisted", datedBy: "referral" },
  DISCHARGED_SUCCESSFUL: { label: "Completed", datedBy: "completion" },
  DISCHARGED_UNSUCCESSFUL: { label: "Removed", datedBy: "completion" },
  DISCHARGED_OTHER: {
    label: "Removed (non-disciplinary)",
    datedBy: "completion",
  },
  DENIED: { label: "Removed from waitlist", datedBy: "completion" },
  INTERNAL_UNKNOWN: { label: "Unknown", datedBy: "start" },
};

const EDOVO_STATUS_DISPLAY: Record<
  ParoleEdovoProgram["status"],
  { label: string; datedBy: Extract<ProgramDateType, "completion" | "start"> }
> = {
  completed: { label: "Completed", datedBy: "completion" },
  "in-progress": { label: "Enrolled", datedBy: "start" },
};

const ENROLLMENT_TYPE_LABELS: Record<ParoleProgramEnrollmentType, string> = {
  ASSIGNED: "Assigned",
  VOLUNTARY: "Voluntary",
};

const EMPTY_PLACEHOLDER = "----";
const UNKNOWN_ENROLLMENT_LABEL = "Unknown";

export const US_ID_PROGRAMS_PER_PAGE = 10;

const Table = styled.table`
  ${typography.Sans14}
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  text-align: left;
`;

const DateColumn = styled.col`
  width: 16%;
  min-width: ${rem(120)};
`;

const ProgramColumn = styled.col`
  width: 40%;
`;

const HeaderCell = styled.th`
  color: ${palette.slate70};
  font-weight: 400;
  padding-bottom: ${rem(spacing.sm)};
  padding-right: ${rem(spacing.lg)};
  border-bottom: 1px solid ${palette.slate10};

  &:last-child {
    padding-right: 0;
  }
`;

const Cell = styled.td`
  color: ${palette.pine1};
  padding: ${rem(spacing.md)} ${rem(spacing.lg)} ${rem(spacing.md)} 0;
  border-bottom: 1px solid ${palette.slate10};
  vertical-align: top;

  &:last-child {
    padding-right: 0;
  }
`;

type ProgramRow = {
  key: string;
  date: string | undefined;
  name: string;
  status: string;
  enrollmentType: ParoleProgramEnrollmentType | undefined;
};

/** Sorts rows newest first, with undated programs last. */
function byDateDescending(a: ProgramRow, b: ProgramRow): number {
  if (!a.date) return b.date ? 1 : 0;
  if (!b.date) return -1;
  return b.date.localeCompare(a.date);
}

/**
 * The date a program is dated by, based on its status.
 */
function dateFor(
  program: Pick<
    ParoleDocProgram,
    "completionDate" | "startDate" | "referralDate"
  >,
  datedBy: ProgramDateType,
): string | undefined {
  const { completionDate, startDate, referralDate } = program;
  const dateMap = {
    // completionDate is nullable where the other two are optional, so this
    // flattens the null away rather than leaking it into ProgramRow.date.
    completion: completionDate,
    start: startDate,
    referral: referralDate,
  };
  return dateMap[datedBy] ?? undefined;
}

/**
 * Every program the resident has taken, newest first, across both sources.
 */
function programRows(
  docPrograms: Array<ParoleDocProgram>,
  edovoPrograms: Array<ParoleEdovoProgram>,
): Array<ProgramRow> {
  const docRows = docPrograms.flatMap((program, index) => {
    if (!isUsIdProgramStatus(program.status)) return [];

    const { label, datedBy } = PROGRAM_STATUS_DISPLAY[program.status];
    return [
      {
        key: `doc-${index}-${program.name}`,
        date: dateFor(program, datedBy),
        name: program.name,
        status: label,
        enrollmentType: program.enrollmentType,
      },
    ];
  });

  const edovoRows = edovoPrograms.map((program, index) => {
    const { label, datedBy } = EDOVO_STATUS_DISPLAY[program.status];
    return {
      key: `edovo-${index}-${program.title}`,
      date: dateFor({ ...program, referralDate: undefined }, datedBy),
      name: program.title,
      status: label,
      enrollmentType: undefined,
    };
  });

  return [...docRows, ...edovoRows].sort(byDateDescending);
}

/**
 * US_ID's Programming subsection: every DOC and Edovo program in one table,
 * whatever its status. Idaho's design shows enrolled and waitlisted programs
 * alongside finished ones, so nothing is filtered out here.
 *
 * With the PHI report, it shows the report's Programming in its place: Atlas's
 * programs, which the PHI edits in place, and the resident's comments.
 *
 * @param docPrograms - Programs from the resident's DOC record.
 * @param edovoPrograms - Programs from the Edovo tablet.
 * @param report - The PHI report's Programming, or undefined when the
 *   profile shows no report.
 */
export function UsIdProgrammingSection({
  docPrograms,
  edovoPrograms,
  report,
}: {
  docPrograms: Array<ParoleDocProgram>;
  edovoPrograms: Array<ParoleEdovoProgram>;
  report?: UsIdProgrammingReport;
}) {
  if (report) return <UsIdProgrammingReportSection {...report} />;
  return (
    <UsIdProgrammingList
      docPrograms={docPrograms}
      edovoPrograms={edovoPrograms}
    />
  );
}

// Today's read-only list of every DOC and Edovo program.
function UsIdProgrammingList({
  docPrograms,
  edovoPrograms,
}: {
  docPrograms: Array<ParoleDocProgram>;
  edovoPrograms: Array<ParoleEdovoProgram>;
}) {
  const [currentPage, setCurrentPage] = useState(0);
  const sectionRef = useRef<HTMLDivElement>(null);

  // A new page can be shorter than the last, which would leave the reader
  // below the table, so each page change brings its top back into view.
  const changePage = (page: number) => {
    setCurrentPage(page);
    sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const rows = useMemo(
    () => programRows(docPrograms, edovoPrograms),
    [docPrograms, edovoPrograms],
  );

  const totalPages = Math.ceil(rows.length / US_ID_PROGRAMS_PER_PAGE);
  const pageStart = currentPage * US_ID_PROGRAMS_PER_PAGE;
  const pageRows = rows.slice(pageStart, pageStart + US_ID_PROGRAMS_PER_PAGE);

  return (
    <SectionAnchor ref={sectionRef}>
      <ParoleSubsection>
        <ParoleSubsectionHeading>
          <ParoleSubsectionTitle>Programming</ParoleSubsectionTitle>
          {rows.length === 0 && (
            <ParoleSubsectionCaption>
              No programs on record
            </ParoleSubsectionCaption>
          )}
        </ParoleSubsectionHeading>
        {rows.length > 0 && (
          <Table>
            <colgroup>
              <DateColumn />
              <ProgramColumn />
            </colgroup>
            <thead>
              <tr>
                <HeaderCell>Date</HeaderCell>
                <HeaderCell>Program</HeaderCell>
                <HeaderCell>Status</HeaderCell>
                <HeaderCell>Assigned or Voluntary</HeaderCell>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((row) => (
                <tr key={row.key}>
                  <Cell>
                    {row.date ? formatDateNumeric(row.date) : EMPTY_PLACEHOLDER}
                  </Cell>
                  <Cell>{row.name}</Cell>
                  <Cell>{row.status}</Cell>
                  <Cell>
                    {row.enrollmentType
                      ? ENROLLMENT_TYPE_LABELS[row.enrollmentType]
                      : UNKNOWN_ENROLLMENT_LABEL}
                  </Cell>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        {rows.length > 0 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={changePage}
            summary={`${pageStart + 1}-${pageStart + pageRows.length} of ${
              rows.length
            }`}
          />
        )}
      </ParoleSubsection>
    </SectionAnchor>
  );
}
