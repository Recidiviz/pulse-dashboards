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

import { omit } from "lodash";
import { useState } from "react";

import { DescriptionOfCrimesInput, ParoleOffense } from "~datatypes";

import StyledToaster from "../../../../components/StyledToaster";
import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { resolveDescriptionOfCrimes } from "../../../../ParoleStore/report/descriptionOfCrimes";
import { ParoleSectionCard } from "../ParoleCaseProfileStyles";
import { UsIdDescriptionOfCrimesSection } from "./UsIdDescriptionOfCrimesSection";

// Required by the custom CSF indexer. Title auto-derives from the file path.
export default {};

type Rows = NonNullable<DescriptionOfCrimesInput["rows"]>;

const offense = (fields: Partial<ParoleOffense>): ParoleOffense => ({
  county: "Canyon County",
  docket: "CR25-08-1142",
  conviction: "Robbery",
  classFelony: "Felony",
  sentence: "10 years DOC",
  dateOfOffense: "2025-06-01",
  convictionDate: "2025-08-12",
  ...fields,
});

// The three instant offenses the design draws.
const OFFENSES: ParoleOffense[] = [
  offense({ id: "1001", statute: "18-6501" }),
  offense({
    id: "1002",
    docket: "CR25-08-1143",
    conviction: "Possession of a Controlled Substance With Intent to Deliver",
    statute: "37-2732(a)",
  }),
  offense({
    id: "1003",
    docket: "CR25-11-0877",
    conviction: "Escape",
    statute: "18-2505",
  }),
];

// The placeholder the profile shows for a resident with no sentences.
const NO_OFFENSES: ParoleOffense[] = [
  offense({ docket: "Unknown", conviction: "Unknown" }),
];

const phiValue = <T,>(value: T) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: new Date("2026-11-18T15:00:00Z"),
});

const DESCRIBED_ROBBERY: Rows = {
  "1001": {
    source: "ATLAS",
    atlasLabel: "Robbery §18-6501, Case # CR25-08-1142",
    fields: {
      description: phiValue(
        "On the night of August 3, 2025, the resident showed a store clerk " +
          "a handgun and demanded the cash in the register. They left with " +
          "about $300.\n\nPolice stopped their car two blocks away.",
      ),
      residentComments: phiValue(
        "Says they needed money for rent and regrets frightening the clerk.",
      ),
    },
  },
};

// An offense the PHI described that has since dropped out of Atlas.
const GONE_BURGLARY: Rows = {
  "0998": {
    source: "ATLAS",
    atlasLabel: "Burglary §18-1401, Case # 2019-CF-0077",
    fields: {
      description: phiValue("Entered a closed business at night."),
    },
  },
};

/**
 * Description of Crime(s) backed by local state, so the boxes save and the
 * no-longer-in-Atlas card removes as they would against the report.
 */
function DescriptionOfCrimes({
  mode,
  offenses = OFFENSES,
  startingRows = {},
}: {
  mode: ParoleBoardReportMode;
  offenses?: ParoleOffense[];
  startingRows?: Rows;
}) {
  const [rows, setRows] = useState<Rows>(startingRows);

  return (
    <div style={{ width: 1000, padding: 24 }}>
      <ParoleSectionCard>
        <UsIdDescriptionOfCrimesSection
          mode={mode}
          section={resolveDescriptionOfCrimes(offenses, { rows })}
          onSave={async (row, field, value) =>
            setRows((current) => ({
              ...current,
              [row.id]: {
                source: "ATLAS",
                atlasLabel: row.label ?? undefined,
                fields: {
                  ...current[row.id]?.fields,
                  [field]: phiValue(value),
                },
              },
            }))
          }
          onRemove={(row) => {
            const removed = rows[row.id];
            setRows((current) => omit(current, row.id));
            return {
              done: Promise.resolve(),
              undo: async () => {
                if (!removed) return;
                setRows((current) => ({ ...current, [row.id]: removed }));
              },
            };
          }}
        />
      </ParoleSectionCard>
      <StyledToaster />
    </div>
  );
}

export const EditMode = () => (
  <DescriptionOfCrimes mode="EDIT" startingRows={DESCRIBED_ROBBERY} />
);

export const EmptyBoxes = () => <DescriptionOfCrimes mode="EDIT" />;

export const NoLongerInAtlas = () => (
  <DescriptionOfCrimes
    mode="EDIT"
    startingRows={{ ...DESCRIBED_ROBBERY, ...GONE_BURGLARY }}
  />
);

export const ReadMode = () => (
  <DescriptionOfCrimes
    mode="READ"
    startingRows={{ ...DESCRIBED_ROBBERY, ...GONE_BURGLARY }}
  />
);

export const NoInstantOffenses = () => (
  <DescriptionOfCrimes mode="EDIT" offenses={NO_OFFENSES} />
);
