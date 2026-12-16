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

import { palette } from "~design-system";

import { UsIaEarlyDischargeStatus } from "../../../../WorkflowsStore/Opportunity/UsIa/UsIaEarlyDischargeOpportunity/types";
import { PaletteKey } from "../../../BadgePill/BadgePill";

type StatusDisplay = {
  dotColor: string;
  pill?: { text: string; palette: PaletteKey };
  /**
   * Returns the status line, given the formatted date (undefined when the
   * status has none), the name of the supervisor reviewing the report, and
   * the name of the supervisor who sent it back (each undefined when it can't
   * be found). Undefined means the block shows no line.
   */
  line: (details: StatusLineDetails) => string | undefined;
  lineIsError?: boolean;
};

type StatusLineDetails = {
  date: string | undefined;
  supervisorName: string | undefined;
  revisionsRequestedBy: string | undefined;
};

// Returns a line that appends the date after the joiner, or the text alone
// when there is no date.
const withOptionalDate =
  (text: string, joiner = " ") =>
  ({ date }: StatusLineDetails) =>
    date ? `${text}${joiner}${date}` : text;

export const STATUS_DISPLAY: Record<UsIaEarlyDischargeStatus, StatusDisplay> = {
  ELIGIBLE: {
    dotColor: palette.pine4,
    line: () => undefined,
  },
  SUPERVISOR_REVIEW: {
    dotColor: palette.data.gold1,
    pill: { text: "Supervisor approval in progress", palette: "ORANGE" },
    line: (details) => {
      const text = details.supervisorName
        ? `Sent to ${details.supervisorName}`
        : "Sent for supervisor review";
      return withOptionalDate(text, " on ")(details);
    },
  },
  REVISIONS_REQUESTED: {
    dotColor: palette.pine4,
    pill: { text: "Revisions requested", palette: "ORANGE" },
    line: (details) => {
      const text = details.revisionsRequestedBy
        ? `Sent back by ${details.revisionsRequestedBy}`
        : "Sent back for revisions";
      return withOptionalDate(text, " on ")(details);
    },
  },
  IN_PROGRESS: {
    dotColor: palette.signal.notification,
    pill: { text: "Submitted to ICON — pending", palette: "BLUE" },
    line: withOptionalDate("Sent to ICON"),
  },
  SUCCESS: {
    dotColor: palette.pine4,
    pill: { text: "Submitted to ICON", palette: "GREEN" },
    line: withOptionalDate("Accepted by ICON"),
  },
  FAILURE: {
    dotColor: palette.signal.error,
    pill: { text: "Submission failed", palette: "RED" },
    line: withOptionalDate("Failed"),
  },
  UNKNOWN: {
    dotColor: palette.signal.error,
    line: () => "Unknown status",
    lineIsError: true,
  },
};
