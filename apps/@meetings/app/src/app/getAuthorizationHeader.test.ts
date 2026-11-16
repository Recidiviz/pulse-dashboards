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

import { getAuthorizationHeader } from "./getAuthorizationHeader";

describe("getAuthorizationHeader", () => {
  it("returns a Bearer header from the credentials", async () => {
    const getCredentials = jest
      .fn()
      .mockResolvedValue({ accessToken: "access-token-1" });

    await expect(getAuthorizationHeader(getCredentials)).resolves.toEqual({
      Authorization: "Bearer access-token-1",
    });
    expect(getCredentials).toHaveBeenCalledWith(undefined, 60, {
      audience: expect.any(String),
    });
  });

  it("omits the header when the session was rejected", async () => {
    const getCredentials = jest.fn().mockResolvedValue(undefined);

    await expect(getAuthorizationHeader(getCredentials)).resolves.toEqual({});
  });

  it("logs and rethrows a temporary credential failure", async () => {
    const networkError = Object.assign(new Error("Network error"), {
      code: "NO_NETWORK",
      type: "NO_NETWORK",
    });
    const getCredentials = jest.fn().mockRejectedValue(networkError);
    const warnLogSpy = jest
      .spyOn(Sentry.logger, "warn")
      .mockImplementation(() => undefined);

    await expect(getAuthorizationHeader(getCredentials)).rejects.toBe(
      networkError,
    );
    expect(warnLogSpy).toHaveBeenCalledWith(
      "auth.request_headers.credentials_error",
      expect.objectContaining({ errorType: "NO_NETWORK" }),
    );

    warnLogSpy.mockRestore();
  });
});
