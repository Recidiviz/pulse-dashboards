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

import { Tab, TabList, TabPanel, Tabs } from "@recidiviz/design-system";
import { observer } from "mobx-react-lite";
import { Link } from "react-router-dom";

import { Button } from "~design-system";

import NotFound from "../../components/NotFound";
import { useUserStore } from "../../components/StoreProvider";
import { useSlotRegistrations } from "../../modules/slotRegistry";
import CoreStoreProvider from "../CoreStoreProvider";
import MobileNavigation from "../MobileNavigation";
import PageTemplate from "../PageTemplate";

const TITLE = "Admin Panel";

function AdminPanel() {
  const { isRecidivizUser } = useUserStore();
  const panels = useSlotRegistrations("adminPanel");

  if (!isRecidivizUser || !import.meta.env.VITE_MODULE_BACKEND_URL)
    return <NotFound />;

  return (
    <CoreStoreProvider>
      <PageTemplate mobileNavigation={<MobileNavigation title={TITLE} />}>
        <h1>{TITLE}</h1>
        <Tabs>
          <TabList>
            {panels.map(({ module, title }) => (
              <Tab key={module}>{title}</Tab>
            ))}
          </TabList>
          {panels.map(({ module, Component }) => (
            <TabPanel key={module}>
              <Component />
            </TabPanel>
          ))}
        </Tabs>
        <div>
          <Link to="/">
            <Button>Back to dashboard</Button>
          </Link>
        </div>
      </PageTemplate>
    </CoreStoreProvider>
  );
}

export default observer(AdminPanel);
