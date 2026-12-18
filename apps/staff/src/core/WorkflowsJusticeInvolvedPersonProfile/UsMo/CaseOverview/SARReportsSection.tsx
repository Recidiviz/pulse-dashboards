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

import React from "react";

import {
  CaseStatusToDisplay,
  SARByClient,
  SARsByClient,
} from "~sentencing-client";
import { formatDate } from "~utils";

import { SARReportAction } from "./SARReportAction";
import { RowLabel, RowWithAction, Section, SectionHeading } from "./styles";

/** Map the wire-level SAR status enum to the display string used elsewhere in
 * the SAR product (`CaseStatusToDisplay` from `~sentencing-client`). Falls back
 * to the raw status if the value is unrecognized so we never render a blank. */
function humanStatus(status: SARByClient["status"]): string {
  return CaseStatusToDisplay[status] ?? status;
}

/** The row's label, which says why the row can or can't be downloaded. Both
 * dates are the lock date. A locked SAR that isn't Complete was locked by the
 * import, which used to lock SARs on the day MO closed the investigation in
 * OPII whether or not they were Complete. */
function rowLabel(sar: SARByClient): string {
  if (sar.lockedAt) {
    const date = formatDate(sar.lockedAt, "MM/dd/yyyy");
    return sar.isFinished
      ? `SAR - Completed ${date}`
      : `SAR - Closed in OPII ${date}`;
  }
  if (sar.isManuallyUnlocked) return "SAR - Reopened for edits";
  if (sar.status === "Complete") return "SAR - Complete, not yet downloaded";
  return `SAR - ${humanStatus(sar.status)}`;
}

type SARReportsSectionProps = {
  sars: SARsByClient;
  /** Render + download the SAR PDF (Complete and locked rows). */
  onDownload: (sar: SARByClient) => Promise<void>;
  /** Warm the SAR data on hover/focus so the download is instant (Complete
   * and locked rows). */
  onPrefetch: (sar: SARByClient) => void;
  /** Track the "Go to SAR Builder" link click (all other rows). */
  onBuilderLinkClick: (sar: SARByClient) => void;
};

/**
 * Presentational "Reports" section of the US_MO Case Overview card. Renders one
 * row per SAR assigned to the calling officer for the current client:
 *
 * - Completed in the tool and locked: "Completed {lock date}", with a "Download Report"
 *   button.
 * - Locked by the import but not Complete: "Closed in OPII {lock date}".
 * - Unlocked by the officer to edit: "Reopened for edits".
 * - Complete but not locked yet: "Complete, not yet downloaded".
 * - Anything else: the current status.
 *
 * Every row that isn't Complete and locked gets a "Go to SAR Builder" link
 * (SARReportAction picks the action).
 *
 * Pure/presentational — all data + side effects are injected by the container
 * (`SARReports`). Defensively returns `null` for an empty list so the section
 * never renders with just a heading.
 */
export function SARReportsSection({
  sars,
  onDownload,
  onPrefetch,
  onBuilderLinkClick,
}: SARReportsSectionProps): React.ReactElement | null {
  if (sars.length === 0) return null;

  return (
    <Section aria-labelledby="reports-heading">
      <SectionHeading id="reports-heading">Reports</SectionHeading>
      {sars.map((sar) => (
        <RowWithAction key={sar.id}>
          <RowLabel>{rowLabel(sar)}</RowLabel>
          <SARReportAction
            sar={sar}
            onDownload={onDownload}
            onPrefetch={onPrefetch}
            onBuilderLinkClick={onBuilderLinkClick}
          />
        </RowWithAction>
      ))}
    </Section>
  );
}

export default SARReportsSection;
