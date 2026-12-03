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

import type { ZodIssue } from "zod";

import { residentsFileSchema } from "./gcsResidentSource";
import type { RecordSchema } from "./residents.schema";
import type { ResidentRecord } from "./residents.types";

export type ResidentsFileReport = { isValid: boolean; lines: string[] };

/**
 * Returns how an issue failed, without the value that failed it: the zod
 * code, plus the expected type or options when zod gives them.
 */
function describeIssue(issue: ZodIssue): string {
  const path = issue.path.join(".") || "(file)";
  switch (issue.code) {
    case "invalid_type":
      return `${path}: expected ${issue.expected}`;
    case "invalid_enum_value":
      return `${path}: expected one of ${issue.options.join(", ")}`;
    default:
      return `${path}: ${issue.code}`;
  }
}

/**
 * Returns whether text is a valid residents file for detailSchema and the
 * lines to print about it, for checking a file before it's uploaded. The
 * lines name failing paths and how they failed, never a value, since the
 * file holds people's names and IDs. For a file whose second resident has a
 * custody level the schema doesn't know:
 *
 *   residents.1.custodyLevel: expected one of MINIMUM, MEDIUM, CLOSE, MAXIMUM
 *   1 problem(s) in 1 of 10838 resident(s)
 *
 * For a valid file, it counts residents by groupBy, such as their
 * calculation status:
 *
 *   Valid: 10838 resident(s), last synced 2026-11-29
 *     CALCULATED: 10258
 *     CALCULATION_ERROR: 580
 */
export function residentsFileReport<TDetail extends ResidentRecord>(
  text: string,
  detailSchema: RecordSchema<TDetail>,
  groupBy: (resident: TDetail) => string,
): ResidentsFileReport {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    // JSON.parse's message quotes the text around the error.
    return { isValid: false, lines: ["The file is not valid JSON"] };
  }

  const result = residentsFileSchema(detailSchema).safeParse(json);
  if (!result.success) {
    const lines = result.error.issues.map(describeIssue);
    // json can be any JSON value, null included.
    const fileResidents = (json as { residents?: unknown } | null)?.residents;
    const residentCount = Array.isArray(fileResidents)
      ? fileResidents.length
      : 0;
    const failingResidents = new Set(
      result.error.issues
        .filter((issue) => issue.path[0] === "residents")
        .map((issue) => issue.path[1]),
    );
    lines.push(
      `${result.error.issues.length} problem(s) in ${failingResidents.size} ` +
        `of ${residentCount} resident(s)`,
    );
    return { isValid: false, lines };
  }

  // The schema's inferred type can't be resolved for a generic TDetail.
  const residents = result.data.residents as TDetail[];
  const firstIndexById = new Map<string, number>();
  const lines: string[] = [];
  residents.forEach((resident, index) => {
    const first = firstIndexById.get(resident.pseudonymizedId);
    if (first === undefined) {
      firstIndexById.set(resident.pseudonymizedId, index);
    } else {
      lines.push(
        `residents.${index}.pseudonymizedId: repeats residents.${first}`,
      );
    }
  });
  if (lines.length > 0) return { isValid: false, lines };

  const counts = new Map<string, number>();
  for (const resident of residents) {
    const group = groupBy(resident);
    counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  return {
    isValid: true,
    lines: [
      `Valid: ${residents.length} resident(s), last synced ${result.data.lastSyncedDate}`,
      ...[...counts.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([group, count]) => `  ${group}: ${count}`),
    ],
  };
}
