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

/**
 * Checks a Nevada residents file against the schema the module serves it
 * with, before an engineer uploads it to GCS. Run it as:
 *
 *   nx validate-us-nv-residents-file @modules/TimeCalculation/router \
 *     --file=/path/to/residents.json
 *
 * It exits 1 if the file is invalid, and 2 if it can't read the file. Its
 * output names failing paths, never values, since the file holds people's
 * names and IDs.
 */

import { readFileSync } from "node:fs";
import { homedir } from "node:os";

import { residentsFileReport } from "../residents/residentsFileReport";
import { usNvResidentDetailSchema } from "./residents.schema";

const [pathArgument] = process.argv.slice(2);
if (!pathArgument) {
  process.stderr.write("Usage: validateResidentsFile.ts <residents.json>\n");
  process.exit(2);
}
// Expands a leading ~ in a path that arrives unexpanded, since a shell doesn't
// expand the ~ in --file=~/residents.json.
const path = pathArgument.replace(/^~(?=\/|$)/, homedir());

let contents: string;
try {
  contents = readFileSync(path, "utf-8");
} catch (error) {
  const code = (error as NodeJS.ErrnoException).code ?? "unknown error";
  process.stderr.write(`Can't read ${path} (${code})\n`);
  process.exit(2);
}

const report = residentsFileReport(
  contents,
  usNvResidentDetailSchema,
  (resident) => resident.calculationStatus,
);
process.stdout.write(`${report.lines.join("\n")}\n`);
process.exit(report.isValid ? 0 : 1);
