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

// Counts the documents Typesense rejects during an import, grouped by the
// rejection message. Typesense answers 200 to a bulk import even when it
// rejects documents, and puts each rejection in a per-document result line.
// The message names the rejected field in a fixed position:
//
//   Field `officerId` has been declared in the schema, but is not found in the document.
//   Field `stateCode` must be a string.

import type { RejectionReason } from "./types";

// The event name on the log entry that index.ts writes when a run rejects any
// document. Use it to filter in Logs Explorer.
export const REJECTED_DOCUMENTS_EVENT = "typesense_backfill_rejected_documents";

const FIELD_IN_MESSAGE = /Field `([^`]+)`/;

export function fieldFromRejection(message: string): string | undefined {
  return FIELD_IN_MESSAGE.exec(message)?.[1];
}

export function tallyRejection(
  rejectionCounts: Map<string, number>,
  message: string,
  count = 1,
): void {
  rejectionCounts.set(message, (rejectionCounts.get(message) ?? 0) + count);
}

/** Returns one entry per message, highest count first. */
export function summarizeRejections(
  rejectionCounts: Map<string, number>,
): RejectionReason[] {
  return [...rejectionCounts.entries()]
    .map(([message, count]) => {
      const field = fieldFromRejection(message);
      return { message, count, ...(field !== undefined ? { field } : {}) };
    })
    .sort((first, second) => second.count - first.count);
}

/** Returns the distinct fields that the rejections name, sorted. */
export function rejectedFields(rejections: RejectionReason[]): string[] {
  return [
    ...new Set(
      rejections
        .map((rejection) => rejection.field)
        .filter((field): field is string => field !== undefined),
    ),
  ].sort();
}
