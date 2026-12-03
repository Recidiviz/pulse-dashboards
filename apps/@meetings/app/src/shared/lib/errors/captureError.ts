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

import * as Sentry from "@sentry/react-native";

export type CaptureErrorParams = {
  message: string;
  error: unknown;
  params?: object;
};

/**
 * Logs an error to Sentry, with params as log attributes, and reports it as a
 * Sentry issue tagged with params when it's an Error.
 */
export function captureError({ message, error, params }: CaptureErrorParams) {
  Sentry.logger.error(message, {
    ...params,
    error: String(error),
  });
  if (error instanceof Error) {
    Sentry.captureException(error, { tags: { ...params } });
  }
}
