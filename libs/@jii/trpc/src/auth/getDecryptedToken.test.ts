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

import {
  CompactEncrypt,
  exportPKCS8,
  generateKeyPair,
  GenerateKeyPairResult,
} from "jose";

import { getDecryptedEdovoToken } from "./getDecryptedToken";

const PLAINTEXT = "header.payload.signature";

let keys: GenerateKeyPairResult;

function encrypt(alg: string, enc: string) {
  return new CompactEncrypt(new TextEncoder().encode(PLAINTEXT))
    .setProtectedHeader({ alg, enc, cty: "JWT" })
    .encrypt(keys.publicKey);
}

beforeAll(async () => {
  keys = await generateKeyPair("RSA-OAEP-256", { extractable: true });
});

beforeEach(async () => {
  vi.stubEnv("EDOVO_TOKEN_PRIVATE_KEY", await exportPKCS8(keys.privateKey));
});

test("decrypts a token that uses Edovo's algorithms", async () => {
  await expect(
    getDecryptedEdovoToken(await encrypt("RSA-OAEP-256", "A256GCM")),
  ).resolves.toBe(PLAINTEXT);
});

test("rejects a token whose header names another key management algorithm", async () => {
  await expect(
    getDecryptedEdovoToken(await encrypt("RSA-OAEP", "A256GCM")),
  ).rejects.toThrow();
});

test("rejects a token whose header names another content encryption algorithm", async () => {
  await expect(
    getDecryptedEdovoToken(await encrypt("RSA-OAEP-256", "A128GCM")),
  ).rejects.toThrow();
});
