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

import * as Sentry from "@sentry/react";
import React, { type JSX, useEffect } from "react";
import {
  createRoutesFromChildren,
  matchRoutes,
  useLocation,
  useNavigationType,
} from "react-router-dom";

import {
  isUnloadCancellation,
  trackPageUnload,
} from "../core/utils/exceptions";
import ErrorMessage from "./ErrorMessage";

interface Props {
  children: React.ReactElement<any>;
  handleBeforeCapture?: (scope: Sentry.Scope) => void;
}

/**
 * `True` for any non-`production` environment (i.e. `dev`, `staging`, etc.).
 */
const IS_DEBUG = import.meta.env.VITE_DEPLOY_ENV
  ? !["production", "demo"].includes(import.meta.env.VITE_DEPLOY_ENV)
  : false;

function SentryErrorBoundary({
  children,
  handleBeforeCapture,
}: Props): JSX.Element {
  useEffect(() => {
    trackPageUnload();
    // The app nests several of these boundaries, and each init call would
    // replace the client and register tracing again.
    if (Sentry.getClient()) return;
    Sentry.init({
      environment: import.meta.env.VITE_SENTRY_ENV,
      dsn: import.meta.env.VITE_SENTRY_DSN,
      integrations: [
        // See docs for support of different versions of variation of react router
        // https://docs.sentry.io/platforms/javascript/guides/react/configuration/integrations/react-router/
        Sentry.reactRouterV6BrowserTracingIntegration({
          useEffect: React.useEffect,
          useLocation,
          useNavigationType,
          createRoutesFromChildren,
          matchRoutes,
        }),
      ],
      beforeSend: (event, hint) => {
        if (IS_DEBUG)
          console.error(hint.originalException || hint.syntheticException); // log the error in the console.
        if (isUnloadCancellation(hint.originalException)) return null;
        return event; // send the error to sentry
      },
      tracesSampleRate: 0.1,
      maxValueLength: 1000, // default is 250, this lets us see longer error messages
    });
  }, []);
  return (
    <Sentry.ErrorBoundary
      fallback={ErrorMessage}
      beforeCapture={handleBeforeCapture}
    >
      {children}
    </Sentry.ErrorBoundary>
  );
}

export default SentryErrorBoundary;
