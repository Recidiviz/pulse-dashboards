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

import { USER_ROLE } from "~@idaho-th/shared";

import {
  useHousingApplicationsStore,
  useUserStore,
} from "../../../datastores/IdahoTHStoreContext";
import { useUnreadMessageCount } from "../../../hooks/messages";
import { TabBadge } from "../PreviewModal.styles";

/** Unread messages from the other side; clears only when the thread is opened. */
export const MessagesTabBadge = observer(function MessagesTabBadge({
  detailLoaded = false,
}: {
  detailLoaded?: boolean;
}) {
  const { currentApplicationId } = useHousingApplicationsStore();
  const isStaff = useUserStore().user?.role !== USER_ROLE.PROVIDER;
  const count = useUnreadMessageCount(
    currentApplicationId,
    isStaff,
    detailLoaded,
  );

  if (count === 0) return null;

  return <TabBadge>{count > 99 ? "99+" : count}</TabBadge>;
});
