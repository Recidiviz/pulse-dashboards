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
  isKeystoreCredentialError,
  isLoginRequiredError,
} from "./isLoginRequiredError";

describe("isLoginRequiredError", () => {
  it("matches the web CredentialsManagerError (name === 'login_required')", () => {
    const error = Object.assign(new Error("Login required"), {
      name: "login_required",
      code: "login_required",
    });
    expect(isLoginRequiredError(error)).toBe(true);
  });

  it("matches when only `code` is login_required", () => {
    expect(isLoginRequiredError({ code: "login_required" })).toBe(true);
  });

  it("matches the raw @auth0/auth0-spa-js error (error === 'login_required')", () => {
    expect(
      isLoginRequiredError({ error: "login_required", error_description: "x" }),
    ).toBe(true);
  });

  it.each(["NO_CREDENTIALS", "NO_REFRESH_TOKEN"])(
    "matches an empty credential store (type === '%s')",
    (type) => {
      const error = Object.assign(new Error("No credentials"), {
        name: type,
        code: type,
        type,
      });
      expect(isLoginRequiredError(error)).toBe(true);
    },
  );

  it("matches an iOS or web refresh token rejected with invalid_grant", () => {
    const error = Object.assign(
      new Error("Unknown or invalid refresh token."),
      {
        name: "invalid_grant",
        code: "invalid_grant",
        type: "RENEW_FAILED",
      },
    );
    expect(isLoginRequiredError(error)).toBe(true);
  });

  it("matches an Android RENEW_FAILED, which Auth0.Android raises only for invalid_grant", () => {
    const error = Object.assign(new Error("Renew failed"), {
      name: "RENEW_FAILED",
      code: "RENEW_FAILED",
      type: "RENEW_FAILED",
    });
    expect(isLoginRequiredError(error)).toBe(true);
  });

  it.each(["mfa_required", "consent_required"])(
    "matches a RENEW_FAILED with code %s, which needs an interactive login",
    (code) => {
      const error = Object.assign(new Error("Renewal failed"), {
        name: code,
        code,
        type: "RENEW_FAILED",
      });
      expect(isLoginRequiredError(error)).toBe(true);
    },
  );

  it.each([
    ["iOS offline renewal", "a0.sdk.internal_error.plain", "UNKNOWN_ERROR"],
    ["iOS Action denial", "access_denied", "UNKNOWN_ERROR"],
    ["iOS or web server error", "server_error", "API_ERROR"],
    ["Android non-rejection server error", "API_ERROR", "API_ERROR"],
    ["web silent-auth timeout", "timeout", "UNKNOWN_ERROR"],
    ["web fetch failure", "GetCredentialsFailed", "UNKNOWN_ERROR"],
  ])("does not match a %s (code %s, type %s)", (_label, code, type) => {
    const error = Object.assign(new Error("Renewal failed"), {
      name: code,
      code,
      type,
    });
    expect(isLoginRequiredError(error)).toBe(false);
  });

  it("does not match a transient native network error (type === 'NO_NETWORK')", () => {
    const error = Object.assign(new Error("Network error"), {
      name: "NO_NETWORK",
      code: "NO_NETWORK",
      type: "NO_NETWORK",
    });
    expect(isLoginRequiredError(error)).toBe(false);
  });

  it("does not match other Auth0 errors", () => {
    // Raw, non-normalized shape (no CredentialsManagerError `type`).
    const error = Object.assign(new Error("Renew failed"), {
      name: "invalid_grant",
      code: "invalid_grant",
    });
    expect(isLoginRequiredError(error)).toBe(false);
  });

  it("does not match a plain Error", () => {
    expect(isLoginRequiredError(new Error("boom"))).toBe(false);
  });

  it("handles null and non-object input", () => {
    expect(isLoginRequiredError(null)).toBe(false);
    expect(isLoginRequiredError(undefined)).toBe(false);
    expect(isLoginRequiredError("login_required")).toBe(false);
  });

  it("does not treat a Keystore crypto error as login-required", () => {
    // CRYPTO_EXCEPTION is handled distinctly, not as a plain session expiry.
    const error = Object.assign(new Error("Crypto exception"), {
      type: "CRYPTO_EXCEPTION",
    });
    expect(isLoginRequiredError(error)).toBe(false);
  });
});

describe("isKeystoreCredentialError", () => {
  it.each(["CRYPTO_EXCEPTION", "INCOMPATIBLE_DEVICE"])(
    "matches on-device crypto failures (type === '%s')",
    (type) => {
      const error = Object.assign(new Error("Keystore failure"), { type });
      expect(isKeystoreCredentialError(error)).toBe(true);
    },
  );

  it("does not match session-expiry types", () => {
    for (const type of ["NO_CREDENTIALS", "NO_REFRESH_TOKEN", "RENEW_FAILED"]) {
      expect(isKeystoreCredentialError({ type })).toBe(false);
    }
  });

  it("handles null and non-object input", () => {
    expect(isKeystoreCredentialError(null)).toBe(false);
    expect(isKeystoreCredentialError(undefined)).toBe(false);
    expect(isKeystoreCredentialError("CRYPTO_EXCEPTION")).toBe(false);
  });
});
