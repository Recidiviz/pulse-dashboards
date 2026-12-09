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

import { compactDecrypt, CompactEncrypt } from "jose";

/**
 * Encrypts text with AES-256-GCM so it can be sent to Sentry or Segment.
 */
export async function encryptForLogging(text: string): Promise<string> {
  const key = Buffer.from(
    process.env["EDOVO_LOG_ENCRYPTION_KEY"] ?? "",
    "base64",
  );

  return new CompactEncrypt(new TextEncoder().encode(text))
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .encrypt(key);
}

/**
 * Decrypts text that encryptForLogging encrypted, for reading Sentry or Segment logs.
 */
export async function decryptFromLogging(encrypted: string): Promise<string> {
  const key = Buffer.from(
    process.env["EDOVO_LOG_ENCRYPTION_KEY"] ?? "",
    "base64",
  );
  const { plaintext } = await compactDecrypt(encrypted, key);
  return new TextDecoder().decode(plaintext);
}
