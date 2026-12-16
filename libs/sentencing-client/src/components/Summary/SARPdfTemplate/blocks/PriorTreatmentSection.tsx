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

// Treatment tiles and entries render in a stable, data-driven order; array
// indices are safe React keys here.
/* eslint-disable react/no-array-index-key */

import { Text, View } from "@react-pdf/renderer";
import { chunk } from "lodash";
import React from "react";

import { MAX_DOC_CATEGORIES_PER_ROW } from "../../../OffenderAssessment/PriorTreatmentHistory/constants";
import { SARSection } from "../../../SARDetails/constants";
import { shouldShowInSARReport } from "../../../SARDetails/utils";
import { type DocTreatmentGroup, docTreatmentGroups } from "../derive";
import { BoldSubheading } from "../primitives/BoldSubheading";
import { Paragraph } from "../primitives/Paragraph";
import { UnderlinedContinuableSection } from "../primitives/UnderlinedContinuableSection";
import { UnderlinedHeading } from "../primitives/UnderlinedHeading";
import { useSAR } from "../SARContext";
import type { PdfStyle } from "../SARPdfTemplate.types";
import { CommunityTreatmentTable } from "./CommunityTreatmentTable";
import { styles } from "./PriorTreatmentSection.styles";

const SECTION_TITLE = "Prior Treatment and Programming History";

/** One DOC program category: its count and label, then its programs. */
const DOCTile: React.FC<{ group: DocTreatmentGroup }> = ({ group }) => (
  <View style={styles.tile}>
    <Text style={styles.tileTitle}>{group.title}</Text>
    {group.entries.map((e, ei) => (
      <View key={ei} style={styles.tileEntry}>
        {e.date ? <Text>{e.date}</Text> : null}
        <Text>{e.name}</Text>
      </View>
    ))}
    {group.overflowCount > 0 ? (
      <Text style={styles.tileOverflow}>and {group.overflowCount} more</Text>
    ) : null}
  </View>
);

/**
 * One row of DOC tiles. A row can't split across pages, since splitting it
 * mid-column leaves part of each tile on each page. A row with fewer groups
 * than columns gets empty space after its tiles, so they match the width of
 * the tiles in the full rows above.
 */
const DOCTileRow: React.FC<{
  groups: DocTreatmentGroup[];
  columns: number;
}> = ({ groups, columns }) => (
  <View wrap={false} style={styles.tileRow}>
    {groups.map((g, gi) => (
      <DOCTile key={gi} group={g} />
    ))}
    {Array.from({ length: columns - groups.length }, (_, i) => (
      <View key={`pad-${i}`} style={styles.tilePad} />
    ))}
  </View>
);

export const PriorTreatmentSection: React.FC<{ style?: PdfStyle }> = ({
  style = {},
}) => {
  const { sar } = useSAR();
  if (!shouldShowInSARReport(SARSection.PRIOR_TREATMENT_HISTORY, sar)) {
    return null;
  }
  const groups = docTreatmentGroups(sar);
  const communitySummary = sar.priorTreatmentHistorySummary;
  const communityHistories = sar.priorTreatmentHistories ?? [];
  // The community block (summary + history table) is suppressed entirely when
  // the defendant declined to participate.
  const hasCommunity =
    !sar.defendantDeclinedToParticipate &&
    (communityHistories.length > 0 || !!communitySummary);
  if (!groups.length && !hasCommunity) return null;

  const heading = <UnderlinedHeading>{SECTION_TITLE}</UnderlinedHeading>;
  // Keep the subheading a direct sibling of the content it introduces. Its
  // KeepWithNext needs that content after it in the same parent, or it can sit
  // alone at the bottom of a page.
  const communityHeading = (
    <BoldSubheading startsNewBlock>
      Community Treatments and Programming
    </BoldSubheading>
  );

  const tileRows = chunk(groups, MAX_DOC_CATEGORIES_PER_ROW);
  // A single row of a few tiles fills the page width. With more than one row,
  // every row has MAX_DOC_CATEGORIES_PER_ROW columns.
  const columns =
    tileRows.length > 1 ? MAX_DOC_CATEGORIES_PER_ROW : groups.length;

  // The DOC heading, subheading, description and first row of tiles land on
  // one page. Later rows and the community block can move to the next page.
  const openingBlock = groups.length ? (
    <View wrap={false}>
      {heading}
      <BoldSubheading>
        Department of Corrections Incarceration Program Completion History
      </BoldSubheading>
      <Text>
        The defendant has participated in the following treatments/programs
        while previously incarcerated. Records limited to DOC-tracked
        programming only. This summary does not account for external, private,
        or non-DOC-affiliated services completed by the defendant.
      </Text>
      <DOCTileRow groups={tileRows[0]} columns={columns} />
    </View>
  ) : (
    // Without DOC tiles, the community subheading comes directly under the
    // heading, so it joins the heading's opening block and the two can't be
    // split across pages.
    <>
      {heading}
      {communityHeading}
    </>
  );

  return (
    <UnderlinedContinuableSection
      title={SECTION_TITLE}
      style={style}
      heading={openingBlock}
    >
      {tileRows.slice(1).map((row, ri) => (
        <DOCTileRow key={ri} groups={row} columns={columns} />
      ))}
      {hasCommunity ? (
        <>
          {groups.length ? communityHeading : null}
          {communitySummary ? <Paragraph>{communitySummary}</Paragraph> : null}
          {communityHistories.length ? (
            <>
              <Paragraph>
                The defendant has shared that they participated in the following
                community based treatments/programs.
              </Paragraph>
              <CommunityTreatmentTable rows={communityHistories} />
              <Text style={styles.verificationNote}>
                * The defendant&apos;s community treatment participation was
                verified through independent documentation (such as program
                certificates or discharge summaries), direct communication with
                the provider, or other reliable corroborating evidence.
              </Text>
            </>
          ) : null}
        </>
      ) : null}
    </UnderlinedContinuableSection>
  );
};
