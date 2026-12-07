// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

import { Navigate, Route, Routes } from "react-router-dom";

import { NotFound } from "~@jii/common-ui";
import { useSingleResidentContext } from "~@jii/data";
import { UsIdReentry } from "~@jii/paths";

import { PageUsIdReentryOverview } from "./pages/PageUsIdReentryOverview";
import { PageUsIdResourceDetail } from "./pages/PageUsIdResourceDetail";
import { PageUsIdResourceList } from "./pages/PageUsIdResourceList";
import { ReentryLayout } from "./Reentry/ReentryLayout/ReentryLayout";

export const UsIdRouter = () => {
  const { residentFlags } = useSingleResidentContext();

  return (
    <Routes>
      {residentFlags.usIdReentry && (
        <>
          <Route
            index
            element={
              <Navigate to={UsIdReentry.buildRelativePath({})} replace />
            }
          />
          <Route path={UsIdReentry.path} element={<ReentryLayout />}>
            <Route index element={<PageUsIdReentryOverview />} />
            <Route
              path={UsIdReentry.Resources.CategoryResults.path}
              element={<PageUsIdResourceList />}
            />
            <Route
              path={UsIdReentry.Resources.CategoryResults.Detail.path}
              element={<PageUsIdResourceDetail />}
            />
          </Route>
        </>
      )}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};
