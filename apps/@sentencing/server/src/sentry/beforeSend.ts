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

import type { ErrorEvent, EventHint } from "@sentry/node";

import { SAR_LOCKED_ERROR_MESSAGE } from "~@sentencing/trpc/routes/sar/constants";
import { asTrpcError } from "~observability";

export function beforeSend(event: ErrorEvent, hint: EventHint): ErrorEvent {
  const trpcError = asTrpcError(hint.originalException);

  // A rejected edit to a locked SAR is the lock working, so it's a warning
  // rather than an error.  This matches the message rather than the
  // CONFLICT code, so a future error that uses CONFLICT isn't downgraded.
  if (trpcError?.message === SAR_LOCKED_ERROR_MESSAGE) {
    event.level = "warning";
  }

  // Groups FORBIDDEN errors by procedure rather than by message, so
  // rewording an access error doesn't open a new Sentry issue.
  // trpcMiddleware sets contexts.trpc.procedure_path.
  if (trpcError?.code === "FORBIDDEN") {
    const procedurePath = event.contexts?.["trpc"]?.["procedure_path"];
    if (typeof procedurePath === "string") {
      event.fingerprint = ["trpc-forbidden", procedurePath];
    }
  }

  return event;
}
