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

import { View } from "@react-pdf/renderer";
import React from "react";

import { formatDisplayDate } from "../../../../utils/utils";
import { GenderToDisplayName } from "../../../CaseDetails/constants";
import { SARSection } from "../../../SARDetails/constants";
import { shouldShowInSARReport } from "../../../SARDetails/utils";
import { formattedRace, sortedCharges } from "../derive";
import { Chip } from "../primitives/Chip";
import { ContinuableSection } from "../primitives/ContinuableSection";
import {
  ContinuedUnderlinedHeading,
  UnderlinedHeading,
} from "../primitives/UnderlinedHeading";
import { useSAR } from "../SARContext";
import type { PdfStyle } from "../SARPdfTemplate.types";
import { space } from "../tokens";
import { valueOrDash as v } from "../utils";
import { OffenseBlock } from "./OffenseBlock";

const SECTION_TITLE = "Offender / Court Information";

/** Client details plus one card per offense. */
export const OffenderInfoSection: React.FC<{ style?: PdfStyle }> = ({
  style = {},
}) => {
  const { sar } = useSAR();
  if (!shouldShowInSARReport(SARSection.CASE_INFORMATION, sar)) return null;
  const gender = sar.client?.gender;
  return (
    <ContinuableSection
      continuedHeading={<ContinuedUnderlinedHeading title={SECTION_TITLE} />}
      style={style}
      heading={<UnderlinedHeading>{SECTION_TITLE}</UnderlinedHeading>}
    >
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: space[6],
          paddingVertical: space[4],
        }}
      >
        <Chip>Gender: {gender ? GenderToDisplayName[gender] : v(gender)}</Chip>
        <Chip>Race: {formattedRace(sar)}</Chip>
        <Chip>Date of Birth: {formatDisplayDate(sar.client?.birthDate)}</Chip>
        <Chip>DOC ID: {v(sar.client?.externalId)}</Chip>
      </View>
      <View style={{ marginTop: space.blockGap }}>
        {sortedCharges(sar).map((charge, i) => (
          <OffenseBlock key={charge.id} charge={charge} index={i} />
        ))}
      </View>
    </ContinuableSection>
  );
};
