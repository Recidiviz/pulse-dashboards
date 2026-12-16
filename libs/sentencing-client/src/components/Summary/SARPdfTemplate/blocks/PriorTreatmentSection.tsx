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
import React from "react";

import { SARSection } from "../../../SARDetails/constants";
import { shouldShowInSARReport } from "../../../SARDetails/utils";
import { docTreatmentGroups } from "../derive";
import { BoldSubheading } from "../primitives/BoldSubheading";
import { Paragraph } from "../primitives/Paragraph";
import { UnderlinedContinuableSection } from "../primitives/UnderlinedContinuableSection";
import { UnderlinedHeading } from "../primitives/UnderlinedHeading";
import { useSAR } from "../SARContext";
import type { PdfStyle } from "../SARPdfTemplate.types";
import { color, font, space } from "../tokens";
import { CommunityTreatmentTable } from "./CommunityTreatmentTable";

const SECTION_TITLE = "Prior Treatment and Programming History";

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

  // The DOC block (heading + subheading + tile grid) lands on one page, since
  // splitting the tile grid mid-column produces an orphan row across the page
  // break. The community block can run longer than a page, so it wraps.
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
      <View
        style={{
          flexDirection: "row",
          gap: space[8],
          marginTop: space[6],
        }}
      >
        {groups.map((g, gi) => (
          <View
            key={gi}
            style={{
              flex: 1,
              backgroundColor: color.surface.section,
              paddingVertical: space[8],
              paddingHorizontal: space[10],
            }}
          >
            <Text
              style={{
                fontSize: font.size.md,
                fontWeight: font.weight.bold,
                marginBottom: space[6],
              }}
            >
              {g.title}
            </Text>
            {g.entries.map((e, ei) => (
              <View
                key={ei}
                style={{
                  marginBottom: space[6],
                  fontSize: font.size.base,
                }}
              >
                {e.date ? <Text>{e.date}</Text> : null}
                <Text>{e.name}</Text>
              </View>
            ))}
            {g.overflowCount > 0 ? (
              <Text
                style={{
                  fontSize: font.size.base,
                  fontStyle: "italic",
                }}
              >
                and {g.overflowCount} more
              </Text>
            ) : null}
          </View>
        ))}
      </View>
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
              <Text style={{ fontSize: font.size.base, marginTop: space[2] }}>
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
