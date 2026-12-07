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

import { rem, rgba } from "polished";
import styled from "styled-components";

import { palette, typography } from "~design-system";
import { formatDate } from "~utils";

const Banner = styled.div.attrs({ role: "status" })`
  ${typography.Sans14}
  color: ${palette.pine2};
  background: ${rgba(palette.logoBlue, 0.07)};
  border-left: ${rem(4)} solid ${palette.logoBlue};
  padding: ${rem(16)} ${rem(16)} ${rem(16)} ${rem(22)};
`;

/**
 * The banner above a published PHI report, which says when the PHI published
 * it and that it can't be edited, such as "This investigation was published
 * on 12/04/2026 and can no longer be edited."
 *
 * @param publishedAt - When the PHI published the report, or undefined until
 *   the report loads, when the banner leaves the date out.
 */
export function UsIdPublishedReportBanner({
  publishedAt,
}: {
  publishedAt: Date | undefined;
}) {
  return (
    <Banner>
      {publishedAt
        ? `This investigation was published on ${formatDate(publishedAt, "MM/dd/yyyy")} and can no longer be edited.`
        : "This investigation was published and can no longer be edited."}
    </Banner>
  );
}
