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
import { useMemo } from "react";

import {
  ResidentPageLayout,
  ResidentPresenter,
  useResidentPresenter,
} from "~@time-calculation/common";
import { withPresenterManager } from "~hydration-utils";

import { createUsAzApiClient } from "../client";
import { UsAzResidentDetail } from "../types";
import { CalculationHistorySection } from "./CalculationHistorySection";
import { CurrentSentencesSection } from "./CurrentSentencesSection";
import { ResidentSidebar } from "./ResidentSidebar";
import { SentenceCalculationSection } from "./SentenceCalculationSection";

function usePresenter() {
  const client = useMemo(createUsAzApiClient, []);
  return useResidentPresenter(client);
}

/**
 * The main column: the sentence calculation, the current sentences, then the
 * calculation history.
 */
function ResidentMain({ resident }: { resident: UsAzResidentDetail }) {
  return (
    <>
      <SentenceCalculationSection resident={resident} />
      <CurrentSentencesSection resident={resident} />
      <CalculationHistorySection history={resident.history} />
    </>
  );
}

const ManagedComponent = observer(function ResidentPage({
  presenter,
}: {
  presenter: ResidentPresenter<UsAzResidentDetail>;
}) {
  return (
    <ResidentPageLayout
      presenter={presenter}
      Sidebar={ResidentSidebar}
      Main={ResidentMain}
    />
  );
});

/**
 * One Arizona resident's page: the info card, the sentence calculation, the
 * current sentences, and the calculation history.
 */
export const ResidentPage = withPresenterManager({
  usePresenter,
  ManagedComponent,
  managerIsObserver: true,
});
