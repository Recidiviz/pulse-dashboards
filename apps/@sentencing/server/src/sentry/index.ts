// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2024 Recidiviz, Inc.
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

import { init, prismaIntegration } from "@sentry/node";
import { nodeProfilingIntegration } from "@sentry/profiling-node";

import { SAR_LOCKED_ERROR_MESSAGE } from "~@sentencing/trpc/routes/sar/constants";
import { asTrpcError } from "~observability";

init({
  dsn: process.env["SENTRY_DSN"],
  environment: process.env["SENTRY_ENV"],
  tracesSampleRate: 0,
  profilesSampleRate: 0,
  integrations: [nodeProfilingIntegration(), prismaIntegration()],
  maxValueLength: 5000,
  beforeSend(event, hint) {
    // A rejected edit to a locked SAR is the lock working, so it's a warning
    // rather than an error.  This matches the message rather than the
    // CONFLICT code, so a future error that uses CONFLICT isn't downgraded.
    if (
      asTrpcError(hint.originalException)?.message === SAR_LOCKED_ERROR_MESSAGE
    ) {
      event.level = "warning";
    }
    return event;
  },
});
