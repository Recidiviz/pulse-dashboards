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

import type { Auth0ClientOptions } from "@auth0/auth0-spa-js";
import { type ReactNode, useEffect, useState } from "react";

import { PublicCalendarSkeleton } from "~@parole-board/common";

import { authorize, type GateState } from "./authorize";

/**
 * Renders children only once Auth0 allows the visitor. Render it outside the
 * router, so the router starts from the address Auth0's redirect leaves
 * behind.
 */
export function AuthGate({
  settings,
  children,
}: {
  settings: Auth0ClientOptions | undefined;
  children: ReactNode;
}) {
  const [state, setState] = useState<GateState>({ status: "checking" });

  useEffect(() => {
    let current = true;
    authorize(settings).then(
      (next) => current && setState(next),
      (caught: unknown) =>
        current &&
        setState({
          status: "denied",
          message: `Sign-in failed: ${caught instanceof Error ? caught.message : String(caught)}`,
        }),
    );
    return () => {
      current = false;
    };
  }, [settings]);

  if (state.status === "allowed") return <>{children}</>;
  if (state.status === "checking") return <PublicCalendarSkeleton />;
  return <p role="alert">{state.message}</p>;
}
