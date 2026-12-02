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
import { ComponentType, useMemo } from "react";
import { useParams } from "react-router-dom";

import { Hydrator } from "~hydration-utils";

import { TIME_CALCULATION_PATHS } from "../routing";
import {
  BackLink,
  CaseProfileLayout,
  MainColumn,
  Message,
  SidebarColumn,
  Wrapper,
} from "./caseProfileStyles";
import { ResidentDetailClient, ResidentPresenter } from "./ResidentPresenter";

/**
 * Returns the presenter for the resident in the page's URL, made again when
 * the URL's pseudonymized ID or the client changes.
 *
 * @param client The state's client. Keep it stable across renders, such as
 *   with useMemo, or the resident reloads on every render.
 */
export function useResidentPresenter<TDetail>(
  client: ResidentDetailClient<TDetail>,
): ResidentPresenter<TDetail> {
  const { pseudonymizedId = "" } = useParams();
  return useMemo(
    () => new ResidentPresenter(client, pseudonymizedId),
    [client, pseudonymizedId],
  );
}

type Props<TDetail> = {
  presenter: ResidentPresenter<TDetail>;
  /** The info card beside the main column. */
  Sidebar: ComponentType<{ resident: TDetail }>;
  /** The resident's dates and sentences. */
  Main: ComponentType<{ resident: TDetail; lastSyncedDate: string }>;
};

/**
 * A state's resident page, laid out like the parole case profile: a back link
 * to the list, the state's info card in a sidebar, and its main column. The
 * page shell (background, width, nav) comes from the staff app.
 */
function ResidentPageLayoutComponent<TDetail>({
  presenter,
  Sidebar,
  Main,
}: Props<TDetail>) {
  const { response } = presenter;
  return (
    <Wrapper>
      <BackLink to={TIME_CALCULATION_PATHS.timeCalculation}>
        <i className="fa fa-angle-left" />
        Back
      </BackLink>
      <Hydrator
        hydratable={presenter}
        failed={
          <Message role="alert">
            This resident could not be loaded. Try again in a moment.
          </Message>
        }
      >
        {response && (
          <CaseProfileLayout>
            <SidebarColumn>
              <Sidebar resident={response.resident} />
            </SidebarColumn>
            <MainColumn>
              <Main
                resident={response.resident}
                lastSyncedDate={response.lastSyncedDate}
              />
            </MainColumn>
          </CaseProfileLayout>
        )}
      </Hydrator>
    </Wrapper>
  );
}

export const ResidentPageLayout = observer(
  ResidentPageLayoutComponent,
) as typeof ResidentPageLayoutComponent;
