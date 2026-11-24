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

import "@fontsource/public-sans/400.css";
import "@fontsource/public-sans/500.css";
import "@fontsource/public-sans/600.css";
import "@fontsource/public-sans/700.css";
import "@fontsource/libre-baskerville/index.css";

import { ErrorBoundary } from "@sentry/react";
import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import {
  PublicCalendarLoadError,
  PublicCalendarSkeleton,
} from "~@parole-board/common";
import { GlobalStyle } from "~design-system";

import { createPageCounts } from "./analytics/pageCounts";
import { createPublicCalendarTrpc } from "./api/client";
import { App } from "./App";
import { AUTH_GATE_ENABLED, getAuthSettings } from "./auth/authConfig";
import { initializeErrorReports } from "./monitoring/errorReports";
import { ROUTER_FUTURE } from "./routerFuture";

initializeErrorReports(
  import.meta.env.VITE_US_CO_PUBLIC_CALENDAR_SENTRY_DSN,
  import.meta.env.MODE,
);

// Loaded only when the gate is on, so a production build leaves out the gate
// and the Auth0 SDK.
const AuthGate = AUTH_GATE_ENABLED
  ? lazy(() =>
      import("./auth/AuthGate").then((module) => ({
        default: module.AuthGate,
      })),
    )
  : null;

const services = {
  trpc: createPublicCalendarTrpc(import.meta.env.VITE_MODULE_BACKEND_URL),
  pageCounts: createPageCounts(
    import.meta.env.VITE_US_CO_PUBLIC_CALENDAR_SEGMENT_WRITE_KEY,
    import.meta.env.MODE,
  ),
};

// Safe to assert that this exists; see index.html.
const container = document.getElementById("root") as HTMLElement;

const app = (
  <BrowserRouter future={ROUTER_FUTURE}>
    <App services={services} />
  </BrowserRouter>
);

// Reports and shows the load error for anything the routes' own
// SuspenseBoundary doesn't catch, such as the gate failing to load.
createRoot(container).render(
  <ErrorBoundary
    fallback={
      <>
        <GlobalStyle />
        <PublicCalendarLoadError />
      </>
    }
  >
    {AuthGate ? (
      <Suspense fallback={<PublicCalendarSkeleton />}>
        <AuthGate settings={getAuthSettings()}>{app}</AuthGate>
      </Suspense>
    ) : (
      app
    )}
  </ErrorBoundary>,
);
