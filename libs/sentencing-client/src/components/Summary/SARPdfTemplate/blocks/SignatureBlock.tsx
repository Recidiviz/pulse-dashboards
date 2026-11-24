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

import { formatDisplayDate } from "../../../../utils/utils";
import {
  isSignatureComplete,
  officerSignatureData,
  type SignatureData,
  supervisorSignatureData,
} from "../derive";
import { SignatureField } from "../primitives/SignatureField";
import { useSAR } from "../SARContext";
import type { PdfStyle } from "../SARPdfTemplate.types";
import { styles } from "./SignatureBlock.styles";

/**
 * One signatory column. When the signature is in place it renders the typed
 * "/s/ name" on the line plus the signer's title and signed date; otherwise it
 * falls back to the blank Printed Name / Date fill-in fields. Mirrors the DOM
 * report's per-signatory signed/unsigned logic (ReportSignature.tsx) — officer
 * and supervisor are independent, so one can be signed while the other is not.
 */
const SignatoryColumn: React.FC<{
  data: SignatureData;
  defaultTitle: string;
}> = ({ data, defaultTitle }) => {
  if (isSignatureComplete(data)) {
    return (
      <View style={styles.column}>
        <View style={[styles.signatureLine, styles.signedLine]} />
        {data.signature ? (
          <Text style={styles.signedText}>/s/ {data.signature}</Text>
        ) : null}
        <Text style={styles.signedText}>{data.title}</Text>
        <Text style={styles.signedText}>
          Date: {formatDisplayDate(data.lastSignedAt, { local: true })}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.column}>
      <View style={styles.signatureLine} />
      <Text style={styles.defaultTitle}>{defaultTitle}</Text>
      <SignatureField label="Printed Name:" />
      <SignatureField label="Date:" />
    </View>
  );
};

/**
 * Signature block. Reads the raw SAR and renders each signatory signed or blank
 * based on whether an active signature is in place.
 */
export const SignatureBlock: React.FC<{ style?: PdfStyle }> = ({
  style = {},
}) => {
  const { sar } = useSAR();
  return (
    <View style={style} wrap={false}>
      <Text style={styles.submitted}>Respectfully submitted,</Text>
      <View style={styles.signatories}>
        <SignatoryColumn
          data={officerSignatureData(sar)}
          defaultTitle="Probation & Parole Officer"
        />
        <SignatoryColumn
          data={supervisorSignatureData(sar)}
          defaultTitle="Unit Supervisor"
        />
      </View>
      <Text style={styles.dateCreated}>
        Date Created: {formatDisplayDate(new Date(), { local: true })}
      </Text>
    </View>
  );
};
