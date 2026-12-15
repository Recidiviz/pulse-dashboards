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

import { MicError, MicErrorType } from "./micErrorMessages";

export {
  MIC_ERROR_MESSAGES,
  type MicError,
  type MicErrorType,
} from "./micErrorMessages";

// https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia#exceptions
function getTypeForName(name: string | undefined): MicErrorType {
  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
    case "SecurityError":
      return "permission-denied";
    case "NotReadableError":
    case "TrackStartError":
      return "in-use";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "not-found";
    default:
      return "unknown";
  }
}

export function getMicError(error: unknown): MicError {
  const name = error instanceof Error ? error.name : undefined;
  return {
    type: getTypeForName(name),
    name,
    message: error instanceof Error ? error.message : String(error),
  };
}
