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
import { match, P } from "ts-pattern";

import { MicError, MicErrorType } from "./micErrorMessages";

export {
  MIC_ERROR_MESSAGES,
  type MicError,
  type MicErrorType,
} from "./micErrorMessages";

/**
 * This will need updated if we update the version of Audio Studio. They don't
 * really have documented error codes, so Claude reached out to the android/iOS
 * Audio Studio source code to generate this.
 */
function getTypeForCode(code: string | undefined): MicErrorType {
  return match(code)
    .returnType<MicErrorType>()
    .with("PERMISSION_DENIED", () => "permission-denied")
    .with(
      "ERROR",
      "INITIALIZATION_FAILED",
      "AUDIO_FOCUS_ERROR",
      "START_FAILED",
      () => "in-use",
    )
    .with(P.nullish, () => "unknown")
    .otherwise((unknownCode) => {
      Sentry.logger.warn("recording.start.undocumented_error_code", {
        code: unknownCode,
      });
      return "unknown";
    });
}

export function getMicError(error: unknown): MicError {
  const code =
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
      ? error.code
      : undefined;
  return {
    type: getTypeForCode(code),
    code,
    message: error instanceof Error ? error.message : String(error),
  };
}
