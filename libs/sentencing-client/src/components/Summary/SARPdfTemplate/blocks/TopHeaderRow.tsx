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

import { Text, View } from "@react-pdf/renderer";
import React from "react";

import { formatJudgeName, formatPersonName } from "../../../../utils/utils";
import { isPSRVictimImpactOnly } from "../../../SARDetails/utils";
import { docNumber } from "../derive";
import { useSAR } from "../SARContext";
import type { PdfStyle } from "../SARPdfTemplate.types";
import { styles } from "./TopHeaderRow.styles";

/** One labeled cell of the header row. divided draws the rule on its right. */
const HeaderCell: React.FC<{
  label: string;
  value: string;
  divided?: boolean;
}> = ({ label, value, divided = false }) => (
  <View style={divided ? [styles.cell, styles.dividedCell] : styles.cell}>
    <Text style={styles.label}>{label}</Text>
    <Text style={styles.value}>{value}</Text>
  </View>
);

export const TopHeaderRow: React.FC<{ style?: PdfStyle }> = ({
  style = {},
}) => {
  const { sar } = useSAR();
  const docNum = docNumber(sar.externalId);
  const judge = sar.requestingJudgeName
    ? `Honorable ${formatJudgeName(sar.requestingJudgeName)}`
    : "—";
  // Victim-impact-only officers don't get a Case Information section in the
  // builder tool, so there's no way for them to enter judge or division info
  // — this column would always render blank for them, so per product it's
  // hidden entirely instead.
  const victimImpactOnly = isPSRVictimImpactOnly(
    sar.isVictimImpactOnly,
    sar.reportType,
  );
  return (
    <View style={[styles.row, style]}>
      <HeaderCell
        label="Defendant"
        value={
          sar.client?.fullName
            ? formatPersonName(sar.client?.fullName)
            : "Unknown"
        }
        divided
      />
      {!victimImpactOnly && (
        <HeaderCell
          label="To"
          value={`${judge} / ${sar.division ? sar.division : "—"}`}
          divided
        />
      )}
      <HeaderCell label="DOC Number" value={docNum ? `#${docNum}` : "—"} />
    </View>
  );
};
