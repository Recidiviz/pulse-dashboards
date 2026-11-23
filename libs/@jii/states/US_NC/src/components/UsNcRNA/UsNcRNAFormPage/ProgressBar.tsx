// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

import { spacing } from "@recidiviz/design-system";
import { observer } from "mobx-react-lite";
import { rem } from "polished";
import styled from "styled-components";

import {
  HIDDEN_HEADER_OFFSET,
  PageContainer,
  ProgressBar,
  STICKY_HEADER_ZINDEX,
  stickyHeader,
} from "~@jii/common-ui";
import { useRootStore } from "~@jii/data";
import { useUsNcTranslations } from "~@jii/translation";
import { palette } from "~design-system";

const ProgressContainer = styled.div<{
  $hideHeader: boolean;
}>`
  ${stickyHeader}
  z-index: ${STICKY_HEADER_ZINDEX + 1};
  top: ${({ $hideHeader }) => rem($hideHeader ? 0 : HIDDEN_HEADER_OFFSET)};

  padding: ${rem(spacing.md)} 0;

  background-color: ${palette.marble1};
  border-bottom: 1px solid ${palette.slate20};
`;

const ProgressLabel = styled.div`
  display: flex;
  justify-content: space-between;
  margin-top: ${rem(spacing.sm)};
`;

export const ProgressHeader = observer(function ProgressHeader({
  section,
  totalSections,
  percentDone,
}: {
  section: number;
  totalSections: number;
  percentDone: number;
}) {
  const {
    uiStore: { hideHeaderBar },
  } = useRootStore();
  const { t } = useUsNcTranslations();
  const { sectionLabel, amountComplete } = t(($) => $.rna.page.progressBar, {
    section,
    totalSections,
    percentDone: Math.trunc(percentDone),
    returnObjects: true,
  });

  return (
    <ProgressContainer $hideHeader={hideHeaderBar}>
      <PageContainer>
        <ProgressBar percentDone={percentDone} />
        <ProgressLabel>
          <span>{sectionLabel}</span>
          <span>{amountComplete}</span>
        </ProgressLabel>
      </PageContainer>
    </ProgressContainer>
  );
});
