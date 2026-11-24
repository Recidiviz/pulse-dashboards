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

import { formattedClientName, sortedCharges } from "../derive";
import { useSAR } from "../SARContext";
import type { PdfStyle } from "../SARPdfTemplate.types";
import { styles } from "./SARFooter.styles";

const MAX_FOOTER_CAUSES = 3;

/**
 * Fixed footer, declared once as a direct child of `<Page>` — react-pdf repeats
 * it on every physical page and re-runs the render callback with that page's
 * number. Reads the SAR from context.
 */
export const SARFooter: React.FC<{ style?: PdfStyle }> = ({ style = {} }) => {
  const { sar } = useSAR();
  // Several charges often share one cause number, so list each number once.
  const causeNums = [
    ...new Set(
      sortedCharges(sar)
        .map((c) => c.causeNum)
        .filter(Boolean),
    ),
  ];
  const causes =
    causeNums
      .slice(0, MAX_FOOTER_CAUSES)
      .map((n) => `#${n}`)
      .join(", ") + (causeNums.length > MAX_FOOTER_CAUSES ? ", ..." : "");

  const footerText = `Defendant: ${formattedClientName(sar)} | Cause: ${causes}`;
  return (
    <View style={[styles.footer, style]} fixed>
      <Text style={styles.caseText}>{footerText}</Text>
      <Text
        style={styles.pageNumber}
        render={({ pageNumber, totalPages }) =>
          `Page ${pageNumber} of ${totalPages}`
        }
      />
    </View>
  );
};
