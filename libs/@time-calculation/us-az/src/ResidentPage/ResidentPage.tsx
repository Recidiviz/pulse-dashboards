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
import { useEffect, useMemo } from "react";
import { useParams } from "react-router-dom";

import { TIME_CALCULATION_PATHS, TimeCalculationHost } from "~time-calculation";

import { createUsAzApiClient } from "../client";
import {
  BackLink,
  CaseProfileLayout,
  MainColumn,
  Message,
  SidebarColumn,
  Wrapper,
} from "./caseProfileStyles";
import { ResidentPresenter } from "./ResidentPresenter";
import { ResidentSidebar } from "./ResidentSidebar";

type Props = { host: TimeCalculationHost };

/**
 * One resident's page, laid out like the parole case profile: a back link to
 * the list, the resident info card in a sidebar, and a main column for the
 * sentence calculation, which has nothing to show yet.
 */
export const ResidentPage = observer(function ResidentPage(_props: Props) {
  const { pseudonymizedId = "" } = useParams();
  const presenter = useMemo(
    () => new ResidentPresenter(createUsAzApiClient(), pseudonymizedId),
    [pseudonymizedId],
  );
  useEffect(() => {
    presenter.hydrate();
  }, [presenter]);

  const { hydrationState, resident } = presenter;

  return (
    <Wrapper>
      <BackLink to={TIME_CALCULATION_PATHS.timeCalculation}>
        <i className="fa fa-angle-left" />
        Back
      </BackLink>
      {hydrationState.status === "failed" && (
        <Message role="alert">
          This resident could not be loaded. Try again in a moment.
        </Message>
      )}
      {hydrationState.status === "loading" && <Message>Loading…</Message>}
      {resident && (
        <CaseProfileLayout>
          <SidebarColumn>
            <ResidentSidebar resident={resident} />
          </SidebarColumn>
          <MainColumn>
            <Message>
              Sentence calculation details are not available yet.
            </Message>
          </MainColumn>
        </CaseProfileLayout>
      )}
    </Wrapper>
  );
});
