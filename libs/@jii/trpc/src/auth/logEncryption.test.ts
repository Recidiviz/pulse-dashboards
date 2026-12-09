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

import { randomBytes } from "node:crypto";

import { decryptFromLogging, encryptForLogging } from "./logEncryption";

const PLAINTEXT = "header.payload.signature";

beforeEach(() => {
  vi.stubEnv("EDOVO_LOG_ENCRYPTION_KEY", randomBytes(32).toString("base64"));
});

test("decrypts what it encrypted", async () => {
  const result = await decryptFromLogging(await encryptForLogging(PLAINTEXT));
  expect(result).toBe(PLAINTEXT);
});

test("encrypts the same text differently each time", async () => {
  const first = await encryptForLogging(PLAINTEXT);
  const second = await encryptForLogging(PLAINTEXT);
  expect(first).not.toBe(second);
});

test("throws when the key is missing", async () => {
  vi.stubEnv("EDOVO_LOG_ENCRYPTION_KEY", "");
  await expect(encryptForLogging(PLAINTEXT)).rejects.toThrow();
});
