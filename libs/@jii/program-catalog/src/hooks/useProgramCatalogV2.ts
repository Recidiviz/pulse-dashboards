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

import { useResidentsContext, useSingleResidentContext } from "~@jii/data";

/**
 * V2 data can be gated by either a resident flag or a user flag.
 * Returns true if EITHER flag is active
 */
export function useProgramCatalogV2(): boolean {
  const {
    residentFlags: { programCatalogV2 },
  } = useSingleResidentContext();
  const {
    residentsStore: { userFlags },
  } = useResidentsContext();

  return !!(programCatalogV2 || userFlags?.programCatalogPreRelease);
}
