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

import { Tab, TabBar, TabPanel } from "./currentSentencesStyles";

const TAB_LABELS = [
  "Worksheet",
  "Event ledger",
  "Discipline",
  "Court document",
] as const;

/**
 * The tabs under an opened count: the worksheet, the event ledger, the
 * discipline, and the court document. Each panel is a placeholder until its
 * own change fills it. react-tabs links each tab to its panel and moves the
 * selection with the arrow keys.
 *
 * @param countNumber The count the tabs belong to, for the tab list's name.
 */
export function CountTabs({ countNumber }: { countNumber: number }) {
  return (
    <Tabs>
      <TabBar aria-label={`Count ${countNumber} tabs`}>
        {TAB_LABELS.map((label) => (
          <Tab key={label}>{label}</Tab>
        ))}
      </TabBar>
      {TAB_LABELS.map((label) => (
        <TabPanel key={label}>
          The {label.toLowerCase()} is not available yet.
        </TabPanel>
      ))}
    </Tabs>
  );
}
