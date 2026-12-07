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

import { usePageTitle } from "~@jii/common-ui";
import { useUsIdTranslations } from "~@jii/translation";

// TODO(REE-227): Replace this placeholder with the house detail page.
export function PageUsIdResourceDetail() {
  const { t } = useUsIdTranslations();
  usePageTitle(t(($) => $.reentry.navBar.resourceExplorer));

  return <div>Hi, I'm the resource detail page</div>;
}
