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

import { useCallback } from "react";

import {
  type AnalyticsEventName,
  useAnalytics,
} from "~@meetings/app/shared/analytics";

import { useAudioUploadStore } from "./store";

export function useTrackAudioUploadEvent() {
  const { track } = useAnalytics();
  const meetingId = useAudioUploadStore((s) => s.meetingId);
  const person = useAudioUploadStore((s) => s.person);

  return useCallback(
    (event: AnalyticsEventName, metadata?: Record<string, unknown>) =>
      track(event, {
        meetingId,
        personId: person?.personId.toString(),
        ...metadata,
      }),
    [track, meetingId, person],
  );
}
