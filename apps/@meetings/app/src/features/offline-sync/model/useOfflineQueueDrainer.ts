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

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useAuth0 } from "react-native-auth0";

import {
  useMeetingEventQueue,
  useProcessOfflineEvent,
} from "~@meetings/app/entities/meeting";
import { useSignOutStore } from "~@meetings/app/shared/lib/auth";
import { useSnackbar } from "~@meetings/app/shared/ui/Snackbar";

const TIMEOUT_MS = 500;
const RETRY_MAX = 3;

export function useOfflineQueueDrainer({ isOnline }: { isOnline: boolean }) {
  const [isDraining, setIsDraining] = useState(false);

  const { head, dequeue, events } = useMeetingEventQueue();
  const { processEvent } = useProcessOfflineEvent();
  const { clearSession } = useAuth0();
  const { showSnackbar } = useSnackbar();
  const saveMeetingAndSignOut = useSignOutStore(
    (state) => state.saveMeetingAndSignOut,
  );

  // A drain awaits across many renders, so read processEvent through a ref to
  // use the latest version partway through the loop.
  const processEventRef = useRef(processEvent);
  processEventRef.current = processEvent;

  const isDrainingRef = useRef(false);

  const drain = async () => {
    if (isDrainingRef.current) return;
    isDrainingRef.current = true;
    setIsDraining(true);

    let event = head();
    let retryCount = 0;
    while (event !== null) {
      // Exit the queue if we're signing out so that Ended events don't upload
      // audio, fail to end the meeting, and upload the audio again when it's
      // retried after the next sign-in.
      if (useSignOutStore.getState().isSigningOut) break;
      // Sequential awaits are intentional here
      // eslint-disable-next-line no-await-in-loop
      const res = await processEventRef.current(event);

      if (res.status === "error") {
        // If we've lost auth, force login before dequeueing
        if (res.unauthenticated) {
          isDrainingRef.current = false;
          setIsDraining(false);
          // eslint-disable-next-line no-await-in-loop
          await saveMeetingAndSignOut(clearSession);
          return;
        }
        // If we want to retry this event...
        if (retryCount < RETRY_MAX) {
          retryCount++;
          // eslint-disable-next-line no-await-in-loop
          await new Promise((resolve) => setTimeout(resolve, TIMEOUT_MS));
          continue;
        } else {
          // We're out of retries, event has failed. Stop draining and leave
          // the event at the head of the queue so it can be retried later
          // (through ReconnectStatus.tsx).
          console.error(
            `Failed to process event after ${RETRY_MAX} attempts:`,
            res.error,
          );
          showSnackbar(
            "Offline sync failed. Please retry when your connection is stable.",
          );
          break;
        }
      }

      retryCount = 0;
      dequeue();
      event = head();
    }

    isDrainingRef.current = false;
    setIsDraining(false);
  };

  // Calls the latest drain without making it a dependency of the effect below,
  // so a new drain identity on re-render doesn't start another drain.
  const startDrain = useEffectEvent(() => {
    drain();
  });

  // Drains on reconnect, and also for events queued while already online (a
  // failed audio upload queues its end event so it can be retried).
  useEffect(
    function onPendingEvents() {
      if (!isOnline || isDrainingRef.current || events.length === 0) {
        return;
      }
      startDrain();
    },
    [events.length, isOnline],
  );

  return { drain, isDraining };
}
