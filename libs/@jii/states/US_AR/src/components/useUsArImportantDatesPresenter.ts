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

import { useResidentMetadata, useSingleResidentContext } from "~@jii/data";
import { useUsArTranslations } from "~@jii/translation";

import { UsArImportantDatesPresenter } from "./UsArImportantDatesPresenter";

export function useUsArImportantDatesPresenter() {
  const metadata = useResidentMetadata("US_AR");
  const { residentFlags } = useSingleResidentContext();
  const { t } = useUsArTranslations();

  return new UsArImportantDatesPresenter(metadata, residentFlags, t);
}
