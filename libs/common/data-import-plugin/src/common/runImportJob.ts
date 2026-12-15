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

import { flush } from "@sentry/node";

import { DataImportError } from "~data-import-plugin/common/errors";
import { reportDataImportError } from "~data-import-plugin/common/reportDataImportError";

/**
 * Runs an import job's work, reporting a failed import to Sentry one file at a time
 * and then exiting with a failure code. Any other error is rethrown, to be handled
 * like any other uncaught exception.
 */
export async function runImportJob(importData: () => Promise<void>) {
  try {
    await importData();
  } catch (e) {
    if (!(e instanceof DataImportError)) throw e;

    console.error(e);
    reportDataImportError(e);
    // make sure all events have been sent before exiting
    await flush(10_000);
    // exit now so that an open connection etc can't keep the job running
    process.exit(1);
  }
}
