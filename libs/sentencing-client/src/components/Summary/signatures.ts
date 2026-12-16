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

import type { SAR } from "../../api";

export interface SignatureData {
  signature: string | null;
  title: string | null;
  lastSignedAt: Date | null;
}

/** Returns whether a signature has a name, title, and signed date. */
export const isSignatureComplete = (
  data: SignatureData,
): data is { signature: string; title: string; lastSignedAt: Date } =>
  !!data.signature && !!data.title && !!data.lastSignedAt;

/** Returns the officer's signature fields from a SAR. */
export const officerSignatureData = (sar: SAR): SignatureData => ({
  signature: sar.officerSignature ?? null,
  title: sar.officerTitle ?? null,
  lastSignedAt: sar.officerLastSignedAt ?? null,
});

/** Returns the supervisor's signature fields from a SAR. */
export const supervisorSignatureData = (sar: SAR): SignatureData => ({
  signature: sar.supervisorSignature ?? null,
  title: sar.supervisorTitle ?? null,
  lastSignedAt: sar.supervisorLastSignedAt ?? null,
});
