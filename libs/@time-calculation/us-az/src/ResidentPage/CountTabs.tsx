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
import { precedingStage } from "./countDerivations";
import { Tab, TabBar, TabNote, TabPanel } from "./currentSentencesStyles";
import { DisciplineTab } from "./DisciplineTab";
import { EventLedgerTab } from "./EventLedgerTab";
import { WorksheetTab } from "./WorksheetTab";

const TAB_LABELS = [
  "Worksheet",
  "Event ledger",
  "Discipline",
  "Court document",
] as const;

/**
 * The tabs under an opened count: the worksheet, the event ledger, the
 * discipline, and the court document. The last is a placeholder until its
 * own change fills it. react-tabs links each tab to its panel and moves the
 * selection with the arrow keys.
 *
 * @param count The count the tabs belong to.
 * @param stages The counts served together at each stage.
 */
export function CountTabs({
  count,
  stages,
}: {
  count: UsAzSentenceCount;
  stages: number[][];
}) {
  const parentCounts = precedingStage(stages, count.number) ?? [];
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
      <TabPanel>
        <EventLedgerTab
          count={count}
          isRoot={parentCounts.length === 0}
          parentCounts={parentCounts}
        />
      </TabPanel>
      <TabPanel>
        <DisciplineTab count={count} parentCounts={parentCounts} />
      </TabPanel>
      <TabPanel>
        <TabNote>The court document is not available yet.</TabNote>
      </TabPanel>
    </Tabs>
  );
}
