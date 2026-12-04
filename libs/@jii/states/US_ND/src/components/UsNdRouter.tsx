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

import { observer } from "mobx-react-lite";
import { Route, Routes } from "react-router-dom";

import { NotFound } from "~@jii/common-ui";
import { ProgramCatalog, UsNdMoreInformation } from "~@jii/paths";
import { useProgramCatalogV2 } from "~@jii/program-catalog";

import { DrilldownPage } from "./DrilldownPage/DrilldownPage";
import { ProgramCatalogPage } from "./ProgramCatalog/ProgramCatalogPage";
import { ResidentHomepage } from "./ResidentHomepage/ResidentHomepage";

export const UsNdRouter = observer(function UsNdRouter() {
  return (
    <Routes>
      <Route index element={<ResidentHomepage />} />
      <Route path={UsNdMoreInformation.path} element={<DrilldownPage />} />
      {useProgramCatalogV2() && (
        <Route path={ProgramCatalog.path} element={<ProgramCatalogPage />} />
      )}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
});
