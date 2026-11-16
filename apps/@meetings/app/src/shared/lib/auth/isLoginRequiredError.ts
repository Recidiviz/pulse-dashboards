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

export const LOGIN_REQUIRED = "login_required";

// Normalized CredentialsManagerError.type values meaning the device holds
// nothing to renew with.
const NO_SESSION_TYPES = new Set(["NO_CREDENTIALS", "NO_REFRESH_TOKEN"]);

// CredentialsManagerError.code values that, with type RENEW_FAILED, mean the
// session can't be renewed without an interactive login. iOS and web pass
// Auth0's OAuth error through as the code.
const REJECTED_REFRESH_TOKEN_CODES = new Set([
  // The refresh token expired, was revoked, or was rotated out.
  "invalid_grant",
  // Auth0 wants MFA or consent, which a silent renewal can't provide.
  "mfa_required",
  "consent_required",
  // Android's only code here; Auth0.Android raises it solely for invalid_grant.
  "RENEW_FAILED",
]);

// Normalized `CredentialsManagerError.type` values indicating the on-device
// secure store / Keystore failed a cryptographic operation. These do NOT go
// through the network, so they never appear in Auth0's server logs. Notably,
// on a CRYPTO_EXCEPTION the Android SDK internally wipes the stored credential
// blob before throwing, so the *next* getCredentials() call throws
// NO_CREDENTIALS — meaning a keystore failure surfaces as a delayed forced
// logout. We log these distinctly so that root cause is visible rather than
// mislabeled as a plain session expiry.
const KEYSTORE_ERROR_TYPES = new Set([
  "CRYPTO_EXCEPTION",
  "INCOMPATIBLE_DEVICE",
]);

/**
 * True when the error is an on-device secure-store / Keystore cryptographic
 * failure (see {@link KEYSTORE_ERROR_TYPES}). Distinct from
 * {@link isLoginRequiredError}: these are not "silent refresh gave up", they
 * are "the device could not decrypt/sign", and they carry a native `cause`
 * worth logging.
 */
export function isKeystoreCredentialError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const { type } = error as { type?: unknown };
  return typeof type === "string" && KEYSTORE_ERROR_TYPES.has(type);
}

/**
 * True when Auth0 rejected the session and the user must log in again: web
 * login_required, an empty credential store, or a refresh token Auth0 refused.
 * Network failures, timeouts, and Action errors return false; the stored
 * session stays valid and a later attempt can succeed.
 */
export function isLoginRequiredError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const {
    name,
    code,
    error: errorCode,
    type,
  } = error as {
    name?: unknown;
    code?: unknown;
    error?: unknown;
    type?: unknown;
  };

  if (
    name === LOGIN_REQUIRED ||
    code === LOGIN_REQUIRED ||
    errorCode === LOGIN_REQUIRED
  ) {
    return true;
  }
  if (typeof type !== "string") {
    return false;
  }
  const isRejectedRefreshToken =
    type === "RENEW_FAILED" &&
    typeof code === "string" &&
    REJECTED_REFRESH_TOKEN_CODES.has(code);
  return NO_SESSION_TYPES.has(type) || isRejectedRefreshToken;
}
