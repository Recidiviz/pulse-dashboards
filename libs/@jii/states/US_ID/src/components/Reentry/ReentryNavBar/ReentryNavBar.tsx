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

import { NavLink, useMatch } from "react-router-dom";
import { useTypedParams } from "react-router-typesafe-routes/dom";

import type { ReentryPage } from "~@jii/data";
import { useTrackEvent } from "~@jii/data";
import { State } from "~@jii/paths";
import { useUsIdTranslations } from "~@jii/translation";

import { HOUSING_CATEGORY } from "../constants";
import { Links, Wrapper } from "./ReentryNavBar.styles";

export const ReentryNavBar = () => {
  const trackEvent = useTrackEvent();

  const { t } = useUsIdTranslations();
  const routeParams = useTypedParams(State.Resident);

  const isResourcesPage = !!useMatch(
    `${State.Resident.UsIdReentry.Resources.path}/*`,
  );

  const overviewPath =
    State.Resident.UsIdReentry.Overview.buildPath(routeParams);
  const resourceExplorerPath =
    State.Resident.UsIdReentry.Resources.CategoryResults.buildPath({
      ...routeParams,
      // Idaho has no category picker, so the nav goes straight to housing's list
      category: HOUSING_CATEGORY,
    });

  const trackClick = (destination: "home" | "resource_explorer") => {
    const departurePage: ReentryPage = isResourcesPage
      ? "resource_explorer"
      : "home";
    trackEvent("frontend_reentry_local_nav_clicked", {
      departurePage,
      destination,
    });
  };

  return (
    <Wrapper aria-label={t(($) => $.reentry.navBar.sectionLabel)}>
      <Links>
        <NavLink to={overviewPath} end onClick={() => trackClick("home")}>
          {t(($) => $.reentry.navBar.overview)}
        </NavLink>
        <NavLink
          to={resourceExplorerPath}
          onClick={() => trackClick("resource_explorer")}
        >
          {t(($) => $.reentry.navBar.resourceExplorer)}
        </NavLink>
      </Links>
    </Wrapper>
  );
};
