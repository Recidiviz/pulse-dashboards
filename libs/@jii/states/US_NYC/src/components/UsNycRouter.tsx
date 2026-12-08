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

import { Route, Routes } from "react-router-dom";

import { NotFound } from "~@jii/common-ui";
import { useSingleResidentContext } from "~@jii/data";
import { ProgramAttendance, ResourceExplorer } from "~@jii/paths";

import { PageUsNycCRELanding } from "../pages/PageUsNycCRELanding/PageUsNycCRELanding";
import { PageUsNycHome } from "../pages/PageUsNycHome/PageUsNycHome";
import { PageUsNycProgramAttendance } from "../pages/PageUsNycProgramAttendance/PageUsNycProgramAttendance";
import { PageUsNycResourceDetail } from "../pages/PageUsNycResourceDetail/PageUsNycResourceDetail";
import { PageUsNycResourceList } from "../pages/PageUsNycResourceList/PageUsNycResourceList";
import { UsNycResourcesLayout } from "./UsNycResourcesLayout";

export function UsNycRouter() {
  const { residentFlags } = useSingleResidentContext();

  return (
    <Routes>
      <Route index element={<PageUsNycHome />} />
      {residentFlags.usNycProgramAttendance && (
        <Route
          path={ProgramAttendance.path}
          element={<PageUsNycProgramAttendance />}
        />
      )}
      <Route path={ResourceExplorer.path} element={<UsNycResourcesLayout />}>
        <Route index element={<PageUsNycCRELanding />} />

        <Route
          path={ResourceExplorer.CategoryResults.path}
          element={<PageUsNycResourceList />}
        />
        <Route
          path={ResourceExplorer.CategoryResults.Detail.path}
          element={<PageUsNycResourceDetail />}
        />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
