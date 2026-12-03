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

import {
  ResidentPageLayout,
  ResidentPresenter,
  useResidentPresenter,
} from "~@time-calculation/common";
import { withPresenterManager } from "~hydration-utils";

import { useUsNvApiClient } from "../client";
import { UsNvResidentDetail } from "../types";
import { ResidentDatesSection } from "./ResidentDatesSection";
import { ResidentSidebar } from "./ResidentSidebar";

function usePresenter() {
  return useResidentPresenter(useUsNvApiClient());
}

const ManagedComponent = observer(function ResidentPage({
  presenter,
}: {
  presenter: ResidentPresenter<UsNvResidentDetail>;
}) {
  return (
    <ResidentPageLayout
      presenter={presenter}
      Sidebar={ResidentSidebar}
      Main={ResidentDatesSection}
    />
  );
});

/** One Nevada resident's page: the info card and their dates under each regime. */
export const ResidentPage = withPresenterManager({
  usePresenter,
  ManagedComponent,
  managerIsObserver: true,
});
