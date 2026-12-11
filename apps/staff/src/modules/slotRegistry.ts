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

import { userSettingsManifest } from "~@modules/UserSettings/staff-components";
import { usTnReclassificationManifest } from "~@modules/UsTnReclassification/staff-components";
import { createSlotRegistry } from "~@modules-frontend/staff-slots";

import { useModuleInfo } from "../components/StoreProvider";

// Add module manifests here to plug them into slots implemented in the staff app
export const { useSlotRegistrations } = createSlotRegistry(
  {
    UserSettings: userSettingsManifest,
    UsTnReclassification: usTnReclassificationManifest,
  },
  { useHostContext: useModuleInfo, wrapComponent: observer },
);
