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

const formatCount = (count: number) => count.toLocaleString("en-US");

export function noteOverLimit(note: string, limit: number): number {
  return Math.max(0, note.length - limit);
}

/** "Note is N characters over {omsName}'s {limit} limit.", or null when the note fits. */
export function overLimitHint(
  note: string,
  limit: number,
  omsName: string,
): string | null {
  const over = noteOverLimit(note, limit);
  if (over === 0) return null;
  const characters = over === 1 ? "character" : "characters";
  return `Note is ${formatCount(over)} ${characters} over ${omsName}'s ${formatCount(limit)} limit.`;
}
