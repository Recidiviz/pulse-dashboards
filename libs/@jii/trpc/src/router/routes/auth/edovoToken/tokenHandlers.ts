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

import { setExtras } from "@sentry/node";
import { decodeProtectedHeader } from "jose";

import { getDecryptedEdovoToken } from "../../../../auth/getDecryptedToken";
import { encryptForLogging } from "../../../../auth/logEncryption";
import { getAuthToken } from "../../../../auth/utils";
import { TRPCFastifyRequest } from "../../../../context";
import { jwksVerifier } from "../jwksVerifier";
import { edovoIdTokenPayloadSchema } from "./payload";

/**
 * Returns the header and re-encrypted payload for logging to Sentry and Segment if
 * decryption is successful. Otherwise returns the entire token reencrypted.
 * Lastly if reencryption fails, returns edovoLogDataError.
 */
async function getEdovoTokenLogData(
  encryptedToken: string,
  decryptedToken?: string,
) {
  try {
    const edovoHeader = decodeProtectedHeader(encryptedToken);

    if (decryptedToken) {
      return {
        edovoHeader,
        encryptedEdovoPayload: await encryptForLogging(decryptedToken),
      };
    }
    // Sentry's data scrubbers hide any field with "token" in its name, so the
    // whole encrypted token goes under encryptedEdovoJWE instead
    return {
      edovoHeader,
      encryptedEdovoJWE: await encryptForLogging(encryptedToken),
    };
  } catch {
    return { edovoLogDataError: "could not encrypt Edovo token for logging" };
  }
}

/**
 * Looks for a JWE in the request headers and decrypts, the reencrypts it if found.
 * If not found it will throw.
 */
export async function decryptToken(req: TRPCFastifyRequest) {
  const encryptedToken = getAuthToken(req);

  // decrypting gets us a signed JWT to pass on to the next middleware
  let decryptedToken: string;
  try {
    decryptedToken = await getDecryptedEdovoToken(encryptedToken);
  } catch (error) {
    setExtras(await getEdovoTokenLogData(encryptedToken));
    throw error;
  }
  const logData = await getEdovoTokenLogData(encryptedToken, decryptedToken);
  // using Sentry "extra data" because the size limits are more permissive than tags
  setExtras(logData);

  return { decryptedToken, logData };
}

/**
 * Verifies a decrypted token using Edovo's JWKS and returns the validated payload.
 */
export async function verifyToken(token: string, securusFacilities: string[]) {
  return edovoIdTokenPayloadSchema(securusFacilities).parse(
    await jwksVerifier({
      token,
      jwksUri: process.env["EDOVO_JWKS_URL"] ?? "",
      additionalJwksOptions: {
        requestHeaders: {
          "X-Api-Key": process.env["EDOVO_API_KEY"] ?? "",
        },
      },
    }),
  );
}
