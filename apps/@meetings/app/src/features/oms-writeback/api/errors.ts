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
 * What a failed writeback request means for the note:
 * - "not_sent": the app never sent it, so nothing was written and retrying is
 *   safe.
 * - "rejected": case triage answered 4xx, so nothing was written and the
 *   officer has to fix something before retrying.
 * - "unknown_outcome": a 5xx or network error, so the note may or may not
 *   have reached the OMS.
 */
export type WritebackFailureKind = "not_sent" | "rejected" | "unknown_outcome";

/** A failed writeback request. */
export class WritebackRequestError extends Error {
  readonly kind: WritebackFailureKind;
  /** The HTTP status, or undefined when no response arrived. */
  readonly status: number | undefined;

  constructor(
    kind: WritebackFailureKind,
    status?: number,
    options?: { cause?: unknown },
  ) {
    super(
      `Writeback request failed: ${kind}${status === undefined ? "" : ` (HTTP ${status})`}`,
      options,
    );
    this.name = "WritebackRequestError";
    this.kind = kind;
    this.status = status;
  }
}

export function failureKindForStatus(status: number): WritebackFailureKind {
  return status >= 400 && status < 500 ? "rejected" : "unknown_outcome";
}
