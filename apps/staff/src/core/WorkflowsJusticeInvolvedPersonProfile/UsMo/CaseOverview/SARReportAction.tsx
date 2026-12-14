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

import React, { useState } from "react";

import { SARByClient, sarUrl } from "~sentencing-client";

import { RowActionButton, RowActionLink } from "./styles";

/** Label for the in-place download action on a Completed in the tool and locked SAR. */
const DOWNLOAD_ACTION_LABEL = "Download Report";

/** Label shown on the download button while the PDF is being generated. */
const DOWNLOADING_LABEL = "Downloading…";

/** Label text for the link on any other SAR row. */
const ACTIVE_ACTION_LABEL = "Go to SAR Builder";

/** In-tool deep-link to the SAR Builder for a SAR that isn't Complete and
 * locked. Returns
 * `undefined` if the SAR has no associated staff record -- shouldn't happen
 * for a row already gated on `currentUserHasAccess` (see `getSARsByClient`),
 * but Prisma's relation is optional at the type level regardless. */
function builderHref(sar: SARByClient): string | undefined {
  if (!sar.staff) return undefined;
  return `${sarUrl("sarDetails", {
    staffPseudoId: sar.staff.pseudonymizedId,
    sarId: sar.id,
  })}${window.location.search}`;
}

type SARReportActionProps = {
  sar: SARByClient;
  /** Render + download the SAR PDF (Complete and locked rows). Awaited so this
   * component knows when generation finishes and can clear its in-flight lock. */
  onDownload: (sar: SARByClient) => Promise<void>;
  /** Warm the SAR data on hover/focus so the download is instant (Complete
   * and locked rows). */
  onPrefetch: (sar: SARByClient) => void;
  /** Track the "Go to SAR Builder" link click (all other rows). */
  onBuilderLinkClick: (sar: SARByClient) => void;
};

/**
 * Per-row action for a single SAR on the US_MO Case Overview "Reports" section.
 *
 * - No access (`currentUserHasAccess` false): no action, just the status
 *   label from `SARReportsSection`.
 * - Complete and locked SAR (isFinished, from getSARsByClient): a "Download
 *   Report" button that renders + saves the PDF in place (prefetched on
 *   hover/focus).
 * - Any other SAR, including one the officer unlocked to edit: a "Go to SAR
 *   Builder" link that navigates to the builder.
 *
 * The in-flight download lock (`isDownloading`) is **owned by this component**,
 * not the shared download hook, so each row disables only its own button. A
 * single hook-level `downloadingId` would be overwritten the moment a second
 * row was clicked (re-enabling the first mid-download) and cleared for every
 * row by whichever download finished first — so the per-row lock here is what
 * actually prevents a double-click, even with overlapping downloads.
 */
export function SARReportAction({
  sar,
  onDownload,
  onPrefetch,
  onBuilderLinkClick,
}: SARReportActionProps): React.ReactElement | null {
  const [isDownloading, setIsDownloading] = useState(false);

  if (!sar.currentUserHasAccess) return null;

  if (!sar.isFinished) {
    return (
      <RowActionLink
        href={builderHref(sar)}
        onClick={() => onBuilderLinkClick(sar)}
      >
        {ACTIVE_ACTION_LABEL}
      </RowActionLink>
    );
  }

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      await onDownload(sar);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <RowActionButton
      onMouseEnter={() => onPrefetch(sar)}
      onFocus={() => onPrefetch(sar)}
      onClick={handleDownload}
      disabled={isDownloading}
    >
      {isDownloading ? DOWNLOADING_LABEL : DOWNLOAD_ACTION_LABEL}
    </RowActionButton>
  );
}

export default SARReportAction;
