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

import { spacing } from "@recidiviz/design-system";
import { rem } from "polished";
import styled from "styled-components";

import { palette } from "~design-system";

import { ParoleBoardReportMode } from "../../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import {
  DescriptionOfCrimeFields,
  ResolvedDescriptionOfCrimes,
} from "../../../../ParoleStore/report/descriptionOfCrimes";
import { ResolvedRow } from "../../../../ParoleStore/report/resolveSection";
import {
  paroleRecordCardStyles,
  ParoleRecordHeader,
  ParoleRecordHeaderDetail,
  ParoleRecordHeading,
  ParoleSectionTitle,
} from "../ParoleCaseProfileStyles";
import { EmptyState } from "../shared";
import { NoLongerInAtlasNote } from "./report/NoLongerInAtlasNote";
import { ReportTextBox, ReportTextBoxes } from "./report/ReportTextBoxes";
import { Removal, useRemoveWithUndo } from "./report/useRemoveWithUndo";

type TextField = "description" | "residentComments";

/** One instant offense's row of the PHI report's Description of Crime(s). */
export type DescriptionOfCrimeRow = ResolvedRow<DescriptionOfCrimeFields>;

// The data sheet's labels and character limits, with the design's
// placeholders.
export const DESCRIPTION_OF_CRIME_BOXES: ReadonlyArray<
  ReportTextBox<TextField>
> = [
  {
    field: "description",
    label: "Description",
    maxLength: 1500,
    placeholder: "Enter description",
  },
  {
    field: "residentComments",
    label: "Resident's Comments",
    maxLength: 1500,
    placeholder: "Enter notes",
  },
];

export const NO_INSTANT_OFFENSES_TEXT =
  "No instant offenses on record in Atlas";

// Stacks the title and the offense cards 24px apart.
const Body = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.lg)};
`;

// The design draws these cards white, where Offense Information's are grey.
const CrimeCard = styled.div`
  ${paroleRecordCardStyles}
  gap: ${rem(spacing.sm)};
  background-color: ${palette.white};
`;

// Holds the heading row and, under it, the no-longer-in-Atlas note.
const CrimeCardHeading = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.xs)};
`;

/**
 * Names an offense's card: its charge, statute, and case number from Atlas,
 * or the label saved with the PHI's first edit once it has left Atlas.
 */
function CrimeHeading({ row }: { row: DescriptionOfCrimeRow }) {
  if (row.status !== "IN_ATLAS") {
    return <ParoleRecordHeading>{row.label}</ParoleRecordHeading>;
  }
  const { conviction, statute, docket } = row.fields;
  return (
    <ParoleRecordHeader>
      <ParoleRecordHeading>
        {conviction.value}
        {statute.value && (
          <ParoleRecordHeaderDetail as="span">
            §{statute.value}
          </ParoleRecordHeaderDetail>
        )}
      </ParoleRecordHeading>
      <ParoleRecordHeaderDetail>Case # {docket.value}</ParoleRecordHeaderDetail>
    </ParoleRecordHeader>
  );
}

/**
 * US_ID's Description of Crime(s) card: one card per instant offense, in the
 * order Offense Information shows them, where the PHI describes the crime and
 * records the resident's comments on it. Each box saves as the PHI types.
 *
 * An offense the PHI wrote about that has since left Atlas keeps its card,
 * under its saved label, with the PHI's text shown read-only so they can copy
 * it. In edit mode, the card says the entries are saved and offers to remove
 * them, with a chance to undo.
 *
 * @param mode - EDIT or READ. The report presenter picks it.
 * @param section - The resolved Description of Crime(s) section.
 * @param onSave - Saves one box's text on an offense's row, or null when the
 *   PHI emptied the box.
 * @param onRemove - Removes the PHI's entries on an offense that's no longer
 *   in Atlas.
 * @param isMissing - Whether an offense's box is required and empty, which
 *   read mode marks Missing.
 */
export function UsIdDescriptionOfCrimesSection({
  mode,
  section,
  onSave,
  onRemove,
  isMissing,
}: {
  mode: ParoleBoardReportMode;
  section: ResolvedDescriptionOfCrimes;
  onSave: (
    row: DescriptionOfCrimeRow,
    field: TextField,
    value: string | null,
  ) => Promise<void>;
  onRemove: (row: DescriptionOfCrimeRow) => Removal;
  isMissing?: (field: TextField, rowId: string) => boolean;
}) {
  const { remove } = useRemoveWithUndo({
    removedMessage: "Offense removed",
    failedMessage: "Offense wasn't removed. Try again.",
    undoFailedMessage: "Offense wasn't restored.",
  });

  return (
    <Body>
      <ParoleSectionTitle>Description of Crime(s)</ParoleSectionTitle>
      {section.rows.length === 0 ? (
        <EmptyState>{NO_INSTANT_OFFENSES_TEXT}</EmptyState>
      ) : (
        section.rows.map((row) => {
          const inAtlas = row.status === "IN_ATLAS";
          return (
            // Every card has a Description box, so the group's name tells
            // a screen reader which offense a box belongs to.
            <CrimeCard
              key={row.id}
              role="group"
              aria-label={row.label ?? undefined}
            >
              <CrimeCardHeading>
                <CrimeHeading row={row} />
                {!inAtlas && mode === "EDIT" && (
                  <NoLongerInAtlasNote
                    label={row.label ?? "offense"}
                    onRemove={() => remove(row.id, () => onRemove(row))}
                  />
                )}
              </CrimeCardHeading>
              <ReportTextBoxes
                mode={inAtlas ? mode : "READ"}
                boxes={DESCRIPTION_OF_CRIME_BOXES}
                values={{
                  description: row.fields.description.value,
                  residentComments: row.fields.residentComments.value,
                }}
                onSave={(field, value) => onSave(row, field, value)}
                isMissing={(field) => !!isMissing?.(field, row.id)}
              />
            </CrimeCard>
          );
        })
      )}
    </Body>
  );
}
