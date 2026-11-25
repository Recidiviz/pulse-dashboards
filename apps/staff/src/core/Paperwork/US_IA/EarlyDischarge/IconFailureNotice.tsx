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

import { spacing, typography } from "@recidiviz/design-system";
import { rem } from "polished";
import styled from "styled-components";

import { palette } from "~design-system";

import { ErrorMessage } from "./ErrorMessage";

// ICON's error text may name the client, so FullStory excludes it.
const IconError = styled.p.attrs({ className: "fs-exclude" })`
  ${typography.Sans14}
  margin: 0 0 0 ${rem(spacing.lg)};
  color: ${palette.slate80};

  code {
    color: ${palette.pine1};
  }
`;

/**
 * Tells the officer that ICON rejected a report and to enter it by hand,
 * followed by ICON's own error when the backend recorded one. The message
 * defaults to the wording for a failed report's own block.
 */
export function IconFailureNotice({
  errorMessage,
  message = "ICON didn't accept this report. Enter it in ICON by hand.",
}: {
  errorMessage?: string;
  message?: string;
}) {
  return (
    <>
      <ErrorMessage announce={false}>{message}</ErrorMessage>
      {errorMessage && (
        <IconError>
          <span>ICON error:</span> <code>{errorMessage}</code>
        </IconError>
      )}
    </>
  );
}
