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

import { rem } from "polished";
import styled from "styled-components";

import { formatIsoDate, SyncedLabel } from "~@time-calculation/common";
import { palette, spacing, typography } from "~design-system";

import { UsNvResidentDetail } from "../types";

const Header = styled.div`
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: ${rem(12)};
  justify-content: space-between;
  margin-bottom: ${rem(18)};
`;

// The sidebar's resident name is the page's h1.
const Title = styled.h2`
  ${typography.Sans24}

  color: ${palette.pine1};
  margin: 0;
`;

const Note = styled.div`
  ${typography.Sans14}

  border: 1px dashed ${palette.slate30};
  border-radius: ${rem(8)};
  color: ${palette.slate70};
  padding: ${rem(spacing.md)};
`;

/**
 * The resident page's main column: when OSM last synced, then the resident's
 * dates, which come next.
 */
export function ResidentDatesSection({
  lastSyncedDate,
}: {
  resident: UsNvResidentDetail;
  lastSyncedDate: string;
}) {
  return (
    <section>
      <Header>
        <Title>Sentence Management</Title>
        <SyncedLabel>
          OSM data last synced {formatIsoDate(lastSyncedDate)}
        </SyncedLabel>
      </Header>
      <Note>Dates are not shown yet.</Note>
    </section>
  );
}
