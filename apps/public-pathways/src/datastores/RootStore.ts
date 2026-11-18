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

import { Auth0ClientOptions } from "@auth0/auth0-spa-js";
import { captureException } from "@sentry/react";
import { makeAutoObservable, onReactionError } from "mobx";

import {
  DEFAULT_PATHWAYS_PAGE,
  DEFAULT_PATHWAYS_SECTION_BY_PAGE,
  PathwaysSection,
  PathwaysTenantId,
} from "~shared-pathways";

import AnalyticsStore from "./AnalyticsStore";
import { PublicPathwaysDashboardPage } from "./dashboards";
import {
  DEFAULT_EVENT_TYPE,
  EventType,
  isSectionAvailableForEventType,
} from "./eventTypes";
import FiltersStore from "./FiltersStore";
import MetricsStore from "./MetricsStore";
import UserStore from "./UserStore";

// global error handling for Mobx reactions
onReactionError((error) => {
  captureException(error);
});

/**
 * Whether the dashboard requires Auth0 login. Auth is disabled in production,
 * where the dashboard is publicly accessible, and kept on for staging and local
 * development.
 */
export const AUTH_ENABLED = import.meta.env.MODE !== "production";

/**
 * Returns the auth settings configured for the current environment, if any.
 */
export function getAuthSettings(): Auth0ClientOptions | undefined {
  const clientId = import.meta.env["VITE_PUBLIC_PATHWAYS_AUTH0_CLIENT_ID"];
  const domain = import.meta.env["VITE_PUBLIC_PATHWAYS_AUTH0_DOMAIN"];
  const audience = import.meta.env["VITE_PUBLIC_PATHWAYS_AUTH0_AUDIENCE"];
  if (!clientId || !domain || !audience) return undefined;

  return {
    clientId,
    domain,
    legacySameSiteCookie: false,
    authorizationParams: {
      audience,
      redirect_uri: `${window.location.origin}`,
    },
  };
}

export class RootStore {
  userStore: UserStore;

  filtersStore: FiltersStore;

  metricsStore: MetricsStore;

  analyticsStore: AnalyticsStore;

  page: PublicPathwaysDashboardPage = DEFAULT_PATHWAYS_PAGE;

  section: PathwaysSection =
    DEFAULT_PATHWAYS_SECTION_BY_PAGE[DEFAULT_PATHWAYS_PAGE];

  eventType: EventType = DEFAULT_EVENT_TYPE;

  currentTenantId = "US_NY" as PathwaysTenantId;

  setSection(section: PathwaysSection): void {
    this.section = section;
  }

  constructor() {
    makeAutoObservable(this);

    this.userStore = new UserStore({
      authSettings: getAuthSettings(),
      rootStore: this,
    });
    this.filtersStore = new FiltersStore({ rootStore: this });
    this.metricsStore = new MetricsStore({ rootStore: this });
    this.analyticsStore = new AnalyticsStore({ rootStore: this });
  }

  setPage(page: PublicPathwaysDashboardPage): void {
    this.page = page;
  }

  setEventType(eventType: EventType): void {
    this.eventType = eventType;
    // The section in view may not apply to the new event type, so send the
    // reader back to a section that every event type covers.
    if (!isSectionAvailableForEventType(this.section, eventType)) {
      this.section = DEFAULT_PATHWAYS_SECTION_BY_PAGE[this.page];
    }
  }
}
