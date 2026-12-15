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

import { z } from "zod";

export type LineError = {
  message: string;
  // "signatures" are error type identifiers that can be used for grouping.
  // failures with the same signature (e.g. a path that Zod failed to parse)
  // will be grouped together when reporting to Sentry
  issueSignatures: string[];
};

export type FileImportFailure =
  | {
      kind: "lineParse";
      file: string;
      message: string;
      lineErrors: LineError[];
    }
  | {
      kind: "unexpected";
      file: string;
      message: string;
      cause: unknown;
    };

/**
 * Error that generates a detailed message based on structured data
 * about import failures. Helps to differentiate errors when reporting,
 * e.g. to Sentry
 */
export class DataImportError extends Error {
  constructor(
    readonly stateCode: string,
    readonly failures: FileImportFailure[],
  ) {
    super(failures.map((f) => f.message).join("\n"));
    this.name = "DataImportError";
  }
}

/**
 * Describes why a row failed to parse, as stable strings that identify the kind of
 * failure. Notably, for Zod errors this will be based on the `code` and `path`
 * of each issue captured by the ZodError.
 */
export function getIssueSignatures(e: unknown): string[] {
  if (!(e instanceof z.ZodError)) {
    return [e instanceof Error ? `error:${e.name}` : "error:unknown"];
  }

  return e.issues.map((issue) => {
    const path = issue.path
      .map((segment) =>
        // collapse array indices into * so that the same problem
        // in different array elements yields the same signature.
        typeof segment === "number" ? "*" : String(segment),
      )
      .join(".");
    return `${issue.code}:${path || "(root)"}`;
  });
}
