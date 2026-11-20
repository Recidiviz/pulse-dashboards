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

import { checkForUpdate, startUpdate } from "expo-in-app-updates";
import { useCallback, useEffect, useState } from "react";
import { AppState, Linking, Platform } from "react-native";

import { APP_STORE_URL, PLAY_STORE_URL } from "~@meetings/app/shared/config";

// Every screen mounts its own Header, and on iOS each check is a request to
// the App Store, so checks are shared across instances and throttled.
const RECHECK_INTERVAL_MS = 60 * 60 * 1000;

let lastCheckedAt = 0;
let lastResult = false;
let pendingCheck: Promise<boolean> | null = null;

function checkStore(): Promise<boolean> {
  if (pendingCheck && Date.now() - lastCheckedAt < RECHECK_INTERVAL_MS) {
    return pendingCheck;
  }
  lastCheckedAt = Date.now();
  pendingCheck = checkForUpdate()
    .then(({ updateAvailable }) => updateAvailable)
    // Lookup failures (offline, a build not in the store) just hide the banner.
    .catch(() => false)
    .then((available) => {
      lastResult = available;
      return available;
    });
  return pendingCheck;
}

export function useStoreUpdate() {
  const [isAvailable, setIsAvailable] = useState(lastResult);

  useEffect(() => {
    let isMounted = true;
    const refresh = () => {
      checkStore().then((available) => {
        if (isMounted) setIsAvailable(available);
      });
    };

    refresh();
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") refresh();
    });

    return () => {
      isMounted = false;
      subscription.remove();
    };
  }, []);

  const openStore = useCallback(async () => {
    try {
      // Immediate on Android: the default flexible flow restarts the app
      // unprompted once its background download finishes.
      if (await startUpdate(true)) return;
    } catch {
      // Not installed from the store; fall back to the store link.
    }
    const url = Platform.OS === "ios" ? APP_STORE_URL : PLAY_STORE_URL;
    Linking.openURL(url).catch(() => {
      // Nothing to fall back to; the banner stays so the user can retry.
    });
  }, []);

  return { isAvailable, openStore };
}
