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

import { create } from "zustand";

import { captureError } from "../errors";

type SignOutState = {
  saveOpenMeeting: (() => Promise<void>) | null;
  // True from the start of a sign-out until the next sign-in. Work that needs
  // the signed-in session, such as draining the offline queue, checks this so
  // it doesn't start a request that sign-out will cut off.
  isSigningOut: boolean;
  // The sign-out in progress, which concurrent callers share.
  inFlight: Promise<void> | null;

  /** Sets saveOpenMeeting and returns a function that clears it. */
  setSaveOpenMeeting: (saveFn: () => Promise<void>) => () => void;
  /** Saves the open meeting, then runs clear to sign the user out. */
  saveMeetingAndSignOut: (clear: () => Promise<void>) => Promise<void>;
  /** Marks the start of a sign-in, which ends any earlier sign-out. */
  endSignOut: () => void;
};

export const useSignOutStore = create<SignOutState>()((set, get) => ({
  saveOpenMeeting: null,
  isSigningOut: false,
  inFlight: null,

  setSaveOpenMeeting: (saveFn) => {
    set({ saveOpenMeeting: saveFn });
    return () => set({ saveOpenMeeting: null });
  },

  saveMeetingAndSignOut: (clear) => {
    // Concurrent callers share one sign-out, so the meeting is saved once.
    const { inFlight } = get();
    if (inFlight) return inFlight;
    set({ isSigningOut: true });

    const signingOut = (async () => {
      // A failed save mustn't keep the user signed in, so report it and go on.
      try {
        await get().saveOpenMeeting?.();
      } catch (error) {
        captureError({ message: "auth.save_before_sign_out.error", error });
      }
      // If clear fails, for example because the user cancels the iOS sign-out
      // sheet, the user is still signed in, so end the sign-out and pass
      // clear's error on to the caller.
      try {
        await clear();
      } catch (error) {
        set({ isSigningOut: false });
        throw error;
      }
    })().finally(() => set({ inFlight: null }));

    set({ inFlight: signingOut });
    return signingOut;
  },

  endSignOut: () => set({ isSigningOut: false }),
}));
