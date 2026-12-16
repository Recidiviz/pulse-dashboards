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

// Numbered strategy items render from a data-driven array in stable order;
// array indices are safe React keys here.
/* eslint-disable react/no-array-index-key */

import { Text, View } from "@react-pdf/renderer";
import React from "react";

import { nonBlankText } from "../../../../utils/utils";
import { SARSection } from "../../../SARDetails/constants";
import { shouldShowInSARReport } from "../../../SARDetails/utils";
import { sectionSkipped, splitParagraphs } from "../derive";
import { Banner, type BannerProps } from "../primitives/Banner";
import { ContinuableSection } from "../primitives/ContinuableSection";
import { HomeIcon } from "../primitives/icons/HomeIcon";
import { Paragraph } from "../primitives/Paragraph";
import { UnderlinedHeading } from "../primitives/UnderlinedHeading";
import { useSAR } from "../SARContext";
import type { PdfStyle } from "../SARPdfTemplate.types";
import { space } from "../tokens";
import { styles } from "./RecommendationAndPlan.styles";

const DECLINED_TEXT =
  "This officer is unable to complete this section due to the fact that the defendant declined to participate in the assessment process.";

/** The Home Plan title row. Has no hooks, so ContinuableSection can draw it
 * as the continued heading. */
const HomePlanTitle = ({ continued = false }: { continued?: boolean }) => (
  <View style={styles.homePlanTitleRow}>
    <View style={styles.homePlanIcon}>
      <HomeIcon />
    </View>
    <Text style={styles.homePlanTitle}>
      {continued ? "Home Plan (continued)" : "Home Plan"}
    </Text>
  </View>
);

/**
 * The Home Plan box. When it runs onto another page, each page's part gets a
 * closed border, and each part after the first starts with "Home Plan
 * (continued)".
 */
const HomePlanBox: React.FC<{ text: string }> = ({ text }) => (
  <ContinuableSection
    style={styles.homePlan}
    frameStyle={styles.homePlanFrame}
    heading={<HomePlanTitle />}
    continuedHeading={<HomePlanTitle continued />}
  >
    <Paragraph>{text}</Paragraph>
  </ContinuableSection>
);

export const RecommendationAndPlan: React.FC<{ style?: PdfStyle }> = ({
  style = {},
}) => {
  const { sar } = useSAR();
  if (!shouldShowInSARReport(SARSection.RECOMMENDATION, sar)) return null;

  // Mirror the DOM report (ReportRecommendation): a declined defendant gets a
  // fixed fallback line; an explicitly skipped section is omitted entirely;
  // otherwise render whichever strategy groups have content.
  if (sar.defendantDeclinedToParticipate) {
    return (
      <View style={style} wrap={false}>
        <UnderlinedHeading>
          Recommendation and Supervision Plan
        </UnderlinedHeading>
        <Paragraph>{DECLINED_TEXT}</Paragraph>
      </View>
    );
  }

  if (sectionSkipped(sar, "recommendation")) return null;

  const homePlan = nonBlankText(sar.homePlan);
  const strategies = splitParagraphs(sar.communityStrategyRecommendation);
  const institutionalPlan = splitParagraphs(
    sar.institutionalStrategyRecommendation,
  );
  const hasCommunity = !!(strategies.length || homePlan);
  const hasInstitutional = !!institutionalPlan.length;
  if (!hasCommunity && !hasInstitutional) return null;

  // Build the banners in render order so the heading can be kept attached to
  // the first one (community when present, else institutional).
  const banners: (BannerProps & { key: string })[] = [];
  if (hasCommunity) {
    banners.push({
      key: "community",
      title: "Community Strategies",
      children: (
        <>
          {strategies.map((s, i) => (
            <Paragraph key={i}>{s}</Paragraph>
          ))}
          {homePlan ? <HomePlanBox text={homePlan} /> : null}
        </>
      ),
    });
  }
  if (hasInstitutional) {
    banners.push({
      key: "institutional",
      title: "Institutional Strategies",
      // This makes sure the banner moves to the next page whole, instead of
      // splitting, on a page break.
      minPresenceAhead: space.keepTogetherMinPresence,
      children: institutionalPlan.map((s, i) => (
        <Paragraph key={i}>{s}</Paragraph>
      )),
    });
  }

  // This makes sure the heading stays with the first banner on a page break.
  const headingMinPresence =
    space.headingBeforeHeadingMinPresence + (banners[0].minPresenceAhead ?? 0);

  return (
    <View style={style}>
      <UnderlinedHeading minPresenceAhead={headingMinPresence}>
        Recommendation and Supervision Plan
      </UnderlinedHeading>
      {banners.map(({ key, ...props }) => (
        <Banner key={key} {...props} />
      ))}
    </View>
  );
};
