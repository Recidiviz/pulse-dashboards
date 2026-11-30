// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2024 Recidiviz, Inc.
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
import React from "react";
import { NavLink, useLocation } from "react-router-dom";

import { SystemId } from "~datatypes";

import {
  useFeatureVariants,
  useRootStore,
} from "../../components/StoreProvider";
import useIsMobile from "../../hooks/useIsMobile";
import { toTitleCase } from "../../utils";
import { getJusticeInvolvedPersonTitle } from "../../WorkflowsStore/utils";
import {
  DASHBOARD_PATHS,
  DASHBOARD_VIEWS,
  DIRECTOR_DASHBOARD_PATHS,
  paroleUrl,
  WorkflowsPathSection,
  workflowsUrl,
} from "../views";

export const SYSTEM_ID_TO_PATH: Record<SystemId, WorkflowsPathSection> = {
  SUPERVISION: "clients",
  INCARCERATION: "residents",
  ALL: "home",
} as const;

export const OverviewNavLinks: React.FC = observer(function OverviewNavLinks() {
  const { pathname } = useLocation();
  const { isMobile } = useIsMobile(true);
  const { hideWorkflowsOpportunities, usMoMyCaseload } = useFeatureVariants();

  const {
    workflowsStore,
    workflowsStore: {
      isSupervisionTasksLinkEnabled,
      workflowsSupportedSystems,
      supportsMultipleSystems,
      homepage,
      homepageNameOverride,
      activeSystem,
    },
    userStore: { userAllowedNavigation },
    tenantStore: { directorDashboardConfig, calendarConfig },
  } = useRootStore();

  const enableWorkflows =
    (userAllowedNavigation?.workflows || []).length > 0 &&
    !hideWorkflowsOpportunities;
  const enableMilestones = (userAllowedNavigation?.workflows || []).includes(
    "milestones",
  );
  const enabledInsights = (userAllowedNavigation?.insights || []).length > 0;
  const enabledParole = (userAllowedNavigation?.parole || []).includes(
    "docket",
  );
  const enabledParoleResidents = (userAllowedNavigation?.parole || []).includes(
    "residents",
  );
  const enabledParolePublicCalendar = (
    userAllowedNavigation?.parole || []
  ).includes("publicCalendar");
  const enabledDirectorDashboard =
    (userAllowedNavigation?.directorDashboard || []).length > 0;
  const enabledTimeCalculation = !!userAllowedNavigation?.timeCalculation;
  const enableSystems = !supportsMultipleSystems || !isMobile;
  const enableRNA =
    activeSystem !== "SUPERVISION" &&
    !!(userAllowedNavigation?.workflows || []).includes("rna");

  const workflowsHomepageName = homepageNameOverride ?? "Opportunities";

  // TODO(#7613): Dynamically dedupe nav links when homepage is a normal tab
  // and/or consider using userAllowedNavigation.workflows[0] instead of homepage
  return (
    <>
      {enabledDirectorDashboard && directorDashboardConfig && (
        <NavLink to={DIRECTOR_DASHBOARD_PATHS.supervision} role="menuitem">
          {directorDashboardConfig.navTitle}
        </NavLink>
      )}
      {enabledInsights && (
        <NavLink to={`/${DASHBOARD_VIEWS.insights}`} role="menuitem">
          Overview
        </NavLink>
      )}
      {enabledParole && (
        <NavLink to={paroleUrl("docket")} role="menuitem">
          Parole
        </NavLink>
      )}
      {enabledParoleResidents && (
        <NavLink to={paroleUrl("residents")} role="menuitem">
          Residents
        </NavLink>
      )}
      {enabledParolePublicCalendar && calendarConfig && (
        <NavLink to={paroleUrl("publicCalendar")} role="menuitem">
          {calendarConfig.navTitle}
        </NavLink>
      )}
      {enabledTimeCalculation && (
        <NavLink to={DASHBOARD_PATHS.timeCalculation} role="menuitem">
          Time Comp
        </NavLink>
      )}
      {enableWorkflows && (
        <NavLink
          to={workflowsUrl(homepage)}
          end={
            (enableSystems &&
              workflowsSupportedSystems?.some((systemId: SystemId) =>
                pathname.includes(getJusticeInvolvedPersonTitle(systemId)),
              )) ||
            pathname.includes("tasks")
          }
          role="menuitem"
        >
          {usMoMyCaseload ? "My Caseload" : workflowsHomepageName}
        </NavLink>
      )}
      {usMoMyCaseload &&
        (userAllowedNavigation?.workflows || []).includes("opportunities") && (
          <NavLink to={workflowsUrl("opportunities")} role="menuitem">
            Opportunities
          </NavLink>
        )}
      {enableRNA && (
        <NavLink to={workflowsUrl("rna")} role="menuitem">
          Self-Report Viewer
        </NavLink>
      )}
      {enableMilestones && (
        <NavLink to={workflowsUrl("milestones")} role="menuitem">
          Kudos
        </NavLink>
      )}
      {isSupervisionTasksLinkEnabled && !usMoMyCaseload && (
        <NavLink
          to={workflowsUrl("tasks")}
          onClick={() => workflowsStore.updateActiveSystem("SUPERVISION")}
          role="menuitem"
        >
          Tasks
        </NavLink>
      )}
      {enableSystems
        ? workflowsSupportedSystems?.map((systemId: SystemId) => {
            const path = SYSTEM_ID_TO_PATH[systemId];

            // Don't duplicate the "Home" nav link.
            // When hideWorkflowsOpportunities is set, we don't render the "Home" link,
            // so there's no duplication.
            if (path === homepage && !hideWorkflowsOpportunities) {
              return null;
            }

            // Don't show Clients/Residents links when the user does not have access to
            // the page.
            if (!userAllowedNavigation?.workflows?.includes(path)) {
              return null;
            }

            // When the US_MO My Caseload page replaces the supervision Clients
            // tab, hide the Clients link to avoid duplication.
            if (usMoMyCaseload && path === "clients") {
              return null;
            }
            return (
              <NavLink
                key={systemId}
                to={workflowsUrl(path)}
                onClick={() => workflowsStore.updateActiveSystem(systemId)}
                role="menuitem"
              >
                {toTitleCase(getJusticeInvolvedPersonTitle(systemId))}s
              </NavLink>
            );
          })
        : null}
    </>
  );
});
