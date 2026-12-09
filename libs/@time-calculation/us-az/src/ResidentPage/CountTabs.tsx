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

import { Tabs } from "react-tabs";

import { UsAzSentenceCount } from "../types";
import { Tab, TabBar, TabPanel } from "./currentSentencesStyles";
import { WorksheetTab } from "./WorksheetTab";

const TAB_LABELS = [
  "Worksheet",
  "Event ledger",
  "Discipline",
  "Court document",
] as const;

/**
 * The tabs under an opened count: the worksheet, the event ledger, the
 * discipline, and the court document. The panels after the worksheet are
 * placeholders until their own changes fill them. react-tabs links each tab
 * to its panel and moves the selection with the arrow keys.
 *
 * @param count The count the tabs belong to.
 */
export function CountTabs({ count }: { count: UsAzSentenceCount }) {
  return (
    <Tabs>
      <TabBar aria-label={`Count ${count.number} tabs`}>
        {TAB_LABELS.map((label) => (
          <Tab key={label}>{label}</Tab>
        ))}
      </TabBar>
      <TabPanel>
        <WorksheetTab count={count} />
      </TabPanel>
      <TabPanel>The event ledger is not available yet.</TabPanel>
      <TabPanel>The discipline is not available yet.</TabPanel>
      <TabPanel>The court document is not available yet.</TabPanel>
    </Tabs>
  );
}
