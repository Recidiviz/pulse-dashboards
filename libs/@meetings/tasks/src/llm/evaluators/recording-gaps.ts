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

/**
 * Returns how much of the meeting's wall-clock span the audio doesn't cover,
 * or null when that can't be known.
 */
export function computeMissingMs(
  startTime: Date,
  endTime: Date | null,
  durationMs: number | null,
): number | null {
  if (endTime === null || durationMs === null) return null;
  const spanMs = endTime.getTime() - startTime.getTime();
  // Return null to indicate that we're uncertain whether there's a gap in two
  // cases:
  // 1. Start-to-end time span is exactly equal to audio length, which doesn't
  //    happen naturally (usually there's at least a small difference) and is
  //    likely due to endTime being programmatically filled in as startTime +
  //    durationMs, which happens e.g. when the audio is uploaded.
  // 2. Audio length is greater than the time span, which is impossible and
  //    likely due to a bug (MM-832) and either way means we can't conclude
  //    anything about gaps.
  if (spanMs <= durationMs) return null;
  return spanMs - durationMs;
}
