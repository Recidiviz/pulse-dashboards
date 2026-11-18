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
  type AnalyticsEventName,
  useAnalytics,
} from "~@meetings/app/shared/analytics";

import { useActiveMeetingStore } from "./activeMeetingStore";

export type RecordingControlsSource =
  | "mobile_controls"
  | "full_size_modal"
  | "minimized_modal"
  | "in_progress_bar";

export function useTrackRecordingEvent() {
  const { track } = useAnalytics();
  const { meetingId, person } = useActiveMeetingStore();

  return (event: AnalyticsEventName, metadata?: Record<string, unknown>) =>
    track(event, {
      meetingId,
      personId: person?.personId.toString(),
      ...metadata,
    });
}
