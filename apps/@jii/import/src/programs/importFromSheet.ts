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
 * Populates the program catalog for one state from a Google Sheet.
 * The state comes from the -s/--state-code argument, e.g. `nx programs @jii/import -s US_MA`,
 * or failing that from the STATE_CODE env var.
 * In staging and production this runs as one Cloud Run job per state (see the jii atmos component),
 * which writes the same catalog to both the state's live and demo databases.
 */

import { ArgumentParser } from "argparse";

import { stateCodes } from "~@jii/configs";
import { getPrismaClient, isRealDatabaseEnvironment } from "~@jii/prisma";

import {
  fetchSheetRows,
  parseProgramCatalog,
  writeProgramCatalog,
} from "./programCatalog";

const parser = new ArgumentParser({
  description:
    "Imports the program catalog for a single state from Google Sheets",
});
parser.add_argument("-s", "--state-code", {
  dest: "stateCode",
  // Cloud Run jobs set the env var rather than passing an argument
  default: process.env["STATE_CODE"],
  required: !process.env["STATE_CODE"],
  choices: stateCodes.options,
  help: "State code to import the program catalog for (defaults to the STATE_CODE env var)",
});
const { stateCode } = parser.parse_args() as { stateCode: string };
const STATE_CODE = stateCodes.parse(stateCode);

const SPREADSHEET_ENV_VAR = `${STATE_CODE}_PROGRAM_CATALOG_SPREADSHEET_ID`;
const SPREADSHEET_ID = process.env[SPREADSHEET_ENV_VAR];
if (!SPREADSHEET_ID) {
  throw new Error(`${SPREADSHEET_ENV_VAR} is not set`);
}

// this isn't much data so we do it all at once: build and validate the whole thing,
// then make all of the necessary DB updates
const catalog = parseProgramCatalog(await fetchSheetRows(SPREADSHEET_ID));

// Demo users see the same program catalog as real residents, so deployed environments
// update the demo DB alongside the live one. There are no demo DBs in local dev.
// Each DB is written in its own transaction and they don't depend on each other, so they
// run in parallel. If one fails the other may still succeed; rerunning the job brings both up to date
const targets = isRealDatabaseEnvironment() ? [false, true] : [false];

await Promise.all(
  targets.map(async (demo) => {
    const label = `${STATE_CODE}${demo ? " (demo)" : ""}`;
    const prisma = getPrismaClient({ stateCode: STATE_CODE, demo });
    const {
      categoryCount,
      facilityCount,
      programCount,
      deletedProgramCount,
      deletedCategoryCount,
      deletedFacilityCount,
    } = await writeProgramCatalog(prisma, catalog);

    console.log(
      `Imported ${categoryCount} categories, ${facilityCount} facilities and ${programCount} active programs for ${label}`,
    );
    console.log(
      `Soft-deleted ${deletedCategoryCount} categories, ${deletedFacilityCount} facilities and ${deletedProgramCount} programs for ${label}`,
    );

    await prisma.$disconnect();
  }),
);

// ensure the script doesn't hang once all the work is done
process.exit(0);
