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

// Per test file, not per run: `isolate: true` in libs/@idaho-th/trpc/vite.config.mts
// gives each file a fresh copy of this module, so every file starts opted out.
let optedIn = false;

export function optIntoDb(): void {
  optedIn = true;
}

export function isOptedIntoDb(): boolean {
  return optedIn;
}
