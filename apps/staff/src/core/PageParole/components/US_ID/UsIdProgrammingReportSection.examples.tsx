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

import { ParoleBoardReport, ParoleDocProgram } from "~datatypes";

import StyledToaster from "../../../../components/StyledToaster";
import {
  ParoleBoardReportMode,
  reportRowFor,
} from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import {
  programRevertFields,
  resolveProgramming,
} from "../../../../ParoleStore/report/programming";
import { useLocalReportPresenter } from "./__fixtures__/localReportPresenter";
import { UsIdProgrammingReportSection } from "./UsIdProgrammingReportSection";

// Required by the custom CSF indexer. Title auto-derives from the file path.
export default {};

type Sections = ParoleBoardReport["sections"];

const program = (
  fields: Partial<ParoleDocProgram> &
    Pick<ParoleDocProgram, "name" | "status" | "externalId" | "statusRawText">,
): ParoleDocProgram => ({
  type: "Treatment",
  criminogenicNeed: "Antisocial Thinking",
  completionDate: null,
  ...fields,
});

// One program of each Atlas status the table treats differently. The IDs
// are synthetic.
const PROGRAMS: ParoleDocProgram[] = [
  program({
    name: "Thinking for a Change",
    status: "IN_PROGRESS",
    statusRawText: "ENROLLED",
    externalId: "800101",
    startDate: "2026-01-05",
    requiredForRelease: true,
  }),
  program({
    name: "Advanced Practices",
    status: "PENDING",
    statusRawText: "WAITLISTED",
    externalId: "800102",
    referralDate: "2026-02-10",
  }),
  program({
    name: "GED Preparation",
    status: "DISCHARGED_UNSUCCESSFUL",
    statusRawText: "REMOVED: DISCIPLINARY",
    externalId: "800103",
    startDate: "2025-03-03",
    completionDate: "2025-09-18",
    requiredForRelease: true,
  }),
  program({
    name: "Anger Management",
    status: "DISCHARGED_SUCCESSFUL",
    statusRawText: "COMPLETE",
    externalId: "800104",
    completionDate: "2024-06-12",
  }),
  program({
    name: "Moral Reconation Therapy",
    status: "INTERNAL_UNKNOWN",
    statusRawText: "SUSPENDED",
    externalId: "800105",
    startDate: "2025-11-01",
  }),
  program({
    name: "Parenting Inside Out",
    status: "DENIED",
    statusRawText: "REMOVED FROM WAIT LIST",
    externalId: "800106",
    referralDate: "2025-02-01",
    completionDate: "2025-04-01",
    requiredForRelease: false,
  }),
];

const phiValue = <Value,>(value: Value) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: new Date("2026-11-18T15:00:00Z"),
});

// The PHI renamed one program, dated another (which saved its status too),
// removed a third, added one of their own, and had dated a program that has
// since left Atlas.
const EDITED: Sections = {
  programming: {
    fields: {
      residentComments: phiValue(
        "Says they were moved off the GED waitlist when they changed units, " +
          "and wants to start again.",
      ),
    },
    rows: {
      "800101": {
        source: "ATLAS",
        atlasLabel: "Thinking for a Change, Enrolled 01/05/2026",
        fields: { program: phiValue("Thinking for a Change 4.0") },
      },
      "800102": {
        source: "ATLAS",
        atlasLabel: "Advanced Practices, Waitlisted 02/10/2026",
        fields: {
          date: phiValue("2026-02-12"),
          status: phiValue("WAITLISTED" as const),
        },
      },
      "800104": {
        source: "ATLAS",
        atlasLabel: "Anger Management, Completed 06/12/2024",
        removed: { by: "phi@us_id.gov", at: new Date("2026-11-18T15:00:00Z") },
      },
      "800099": {
        source: "ATLAS",
        atlasLabel: "Welding I, Enrolled 03/01/2024",
        fields: { date: phiValue("2024-03-04") },
      },
      phi_1793800000000_a1b2c3d4: {
        source: "PHI",
        fields: {
          program: phiValue("Resume Writing"),
          status: phiValue("COMPLETED" as const),
          date: phiValue("2025-06-12"),
        },
      },
    },
  },
};

/**
 * Programming backed by local state, so edits, reverts, removals, and undo
 * work as they would against the report.
 */
function Programming({
  mode,
  programs = PROGRAMS,
  startingSections,
}: {
  mode: ParoleBoardReportMode;
  programs?: ParoleDocProgram[];
  startingSections?: Sections;
}) {
  const presenter = useLocalReportPresenter(startingSections);

  return (
    <div style={{ width: 1000, padding: 24 }}>
      <UsIdProgrammingReportSection
        mode={mode}
        section={resolveProgramming(
          programs,
          presenter.report.sections.programming,
        )}
        onSaveRow={(row, changes) =>
          presenter.setRowValues("programming", reportRowFor(row), changes)
        }
        onRevert={(row, field) =>
          presenter.revertRowValue(
            "programming",
            row.id,
            ...programRevertFields(row, field),
          )
        }
        onRemove={(row) => presenter.removeRow("programming", row)}
        onSaveComments={(value) =>
          presenter.setFieldValue("programming", "residentComments", value)
        }
      />
      <StyledToaster />
    </div>
  );
}

export const EditMode = () => (
  <Programming mode="EDIT" startingSections={EDITED} />
);

export const AtlasOnly = () => <Programming mode="EDIT" />;

export const NoPrograms = () => <Programming mode="EDIT" programs={[]} />;

export const ReadMode = () => (
  <Programming mode="READ" startingSections={EDITED} />
);
