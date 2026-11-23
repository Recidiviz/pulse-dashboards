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
  AdminRootContent,
  UsCoParoleCalendarAdmin,
} from "~@parole-board/us-co";
import { isDemoMode, isOfflineMode } from "~client-env-utils";
import { useModuleTrpcQuerier } from "~trpc-client-utils";

import { useRootStore } from "../../../components/StoreProvider";
import { createParoleBoardHost } from "./createParoleBoardHost";

function LiveAdmin() {
  const rootStore = useRootStore();
  const querier = useModuleTrpcQuerier("Calendar").usCo.paroleBoard;
  const host = useMemo(
    () => createParoleBoardHost(rootStore, querier),
    [rootStore, querier],
  );
  return <UsCoParoleCalendarAdmin host={host} />;
}

/**
 * The US_CO admin tool with a host built from the staff RootStore.
 * UsCoParolePublicCalendarView loads this module lazily, so the calendar
 * client and the rest of the Parole Board libraries stay in the admin tool's
 * chunk rather than the main bundle.
 *
 * Without VITE_MODULE_BACKEND_URL, as in offline mode, it shows the offline
 * or not-configured message and never builds the Calendar module's querier,
 * which throws without a URL.
 */
const UsCoParoleCalendarAdminWithHost = observer(
  function UsCoParoleCalendarAdminWithHost() {
    if (!import.meta.env.VITE_MODULE_BACKEND_URL) {
      return (
        <AdminRootContent
          mode={isOfflineMode() || isDemoMode() ? "offline" : "notConfigured"}
        />
      );
    }
    return <LiveAdmin />;
  },
);

export default UsCoParoleCalendarAdminWithHost;
