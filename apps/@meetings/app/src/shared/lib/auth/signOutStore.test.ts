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

import { useSignOutStore } from "./signOutStore";

jest.mock("@sentry/react-native", () => ({
  logger: { error: jest.fn() },
  captureException: jest.fn(),
}));

const { endSignOut, setSaveOpenMeeting, saveMeetingAndSignOut } =
  useSignOutStore.getState();
const isSigningOut = () => useSignOutStore.getState().isSigningOut;

describe("useSignOutStore", () => {
  let clearSave: (() => void) | undefined;
  const clear = jest.fn<Promise<void>, []>();

  beforeEach(() => {
    jest.clearAllMocks();
    clear.mockResolvedValue(undefined);
  });

  afterEach(() => {
    clearSave?.();
    clearSave = undefined;
    endSignOut();
  });

  it("saves the open meeting, then clears", async () => {
    const order: string[] = [];
    clearSave = setSaveOpenMeeting(async () => {
      order.push("save");
    });
    clear.mockImplementationOnce(async () => {
      order.push("clear");
    });

    await saveMeetingAndSignOut(clear);

    expect(order).toEqual(["save", "clear"]);
  });

  it("clears with no save set", async () => {
    await saveMeetingAndSignOut(clear);

    expect(clear).toHaveBeenCalledTimes(1);
  });

  it("reports a failed save to Sentry and still clears", async () => {
    const error = new Error("could not save meeting");
    clearSave = setSaveOpenMeeting(() => Promise.reject(error));

    await saveMeetingAndSignOut(clear);

    expect(Sentry.captureException).toHaveBeenCalledWith(error, { tags: {} });
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it("stays signing out until the next sign-in ends it", async () => {
    expect(isSigningOut()).toBe(false);

    await saveMeetingAndSignOut(clear);
    expect(isSigningOut()).toBe(true);

    endSignOut();
    expect(isSigningOut()).toBe(false);
  });

  it("ends the sign-out and rethrows when clearing fails", async () => {
    const error = new Error("user cancelled");
    clear.mockRejectedValueOnce(error);

    await expect(saveMeetingAndSignOut(clear)).rejects.toBe(error);

    expect(isSigningOut()).toBe(false);
  });

  it("saves once when two sign-outs overlap", async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    clearSave = setSaveOpenMeeting(save);

    await Promise.all([
      saveMeetingAndSignOut(clear),
      saveMeetingAndSignOut(clear),
    ]);

    expect(save).toHaveBeenCalledTimes(1);
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it("stops saving once the save is cleared", async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    setSaveOpenMeeting(save)();

    await saveMeetingAndSignOut(clear);

    expect(save).not.toHaveBeenCalled();
  });
});
