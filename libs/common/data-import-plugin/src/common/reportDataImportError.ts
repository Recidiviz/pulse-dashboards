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

import { captureException, withScope } from "@sentry/node";

import type {
  DataImportError,
  LineError,
} from "~data-import-plugin/common/errors";
import { pluralize } from "~utils";

/**
 * Collects the messages of the lines with each signature, ordered by signature.
 */
function groupLinesBySignature(lineErrors: LineError[]) {
  const linesBySignature = new Map<string, string[]>();

  for (const { message, issueSignatures } of lineErrors) {
    // a row can report the same kind of problem more than once, e.g. in two array elements
    for (const signature of new Set(issueSignatures)) {
      const lines = linesBySignature.get(signature) ?? [];
      lines.push(message);
      linesBySignature.set(signature, lines);
    }
  }
  return [...linesBySignature].sort(([a], [b]) => a.localeCompare(b));
}

/**
 * Reports each failed file to Sentry: one event for each kind of problem found in
 * its rows (so a row with two problems appears in both), or one event for a file
 * that failed outright.
 */
export function reportDataImportError(error: DataImportError) {
  const { stateCode } = error;

  for (const failure of error.failures) {
    if (failure.kind === "lineParse") {
      for (const [signature, lineMessages] of groupLinesBySignature(
        failure.lineErrors,
      )) {
        withScope((scope) => {
          scope.setTags({
            state_code: stateCode,
            file: failure.file,
            failure_kind: failure.kind,
            issue_signature: signature,
          });
          scope.setFingerprint([
            "data-import-line-parse",
            stateCode,
            failure.file,
            // signatures enable Sentry to separate different types of errors
            // that occur in the same file. The more we can use them to enumerate known error types,
            // the more useful this will be in practice
            signature,
          ]);
          const lineError = new Error(
            `${stateCode} ${failure.file}: ${signature} (${pluralize(lineMessages.length, "row")})\n${lineMessages.join("\n")}`,
          );
          lineError.name = "DataImportLineParseError";
          captureException(lineError);
        });
      }
    } else {
      withScope((scope) => {
        scope.setTags({
          state_code: stateCode,
          file: failure.file,
          failure_kind: failure.kind,
        });
        // keep the default grouping on the underlying error's stack, split by state and file
        scope.setFingerprint(["{{ default }}", stateCode, failure.file]);
        captureException(failure.cause);
      });
    }
  }
}
