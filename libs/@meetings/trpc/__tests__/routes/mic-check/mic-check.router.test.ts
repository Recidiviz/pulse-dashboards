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
  initFastifyAndSetUser,
  mockCreateStreamingToken,
  testTRPCClient,
} from "~@meetings/trpc/test/setup";

beforeEach(() => {
  mockCreateStreamingToken.mockClear();
});

describe("micCheck router", () => {
  describe("createStreamingToken", () => {
    test("returns a short-lived streaming token", async () => {
      const result =
        await testTRPCClient.v1.micCheck.createStreamingToken.mutate();

      expect(result).toEqual({ token: "fake-streaming-token" });
      expect(mockCreateStreamingToken).toHaveBeenCalledWith({
        expires_in_seconds: 60,
        max_session_duration_seconds: 600,
      });
    });

    test("throws UNAUTHORIZED when the caller isn't authenticated", async () => {
      await initFastifyAndSetUser(undefined);

      await expect(
        testTRPCClient.v1.micCheck.createStreamingToken.mutate(),
      ).rejects.toMatchObject({ data: { code: "UNAUTHORIZED" } });
      expect(mockCreateStreamingToken).not.toHaveBeenCalled();
    });
  });
});
