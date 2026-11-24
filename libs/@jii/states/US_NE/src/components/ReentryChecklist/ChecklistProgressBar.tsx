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

import { spacing, typography } from "@recidiviz/design-system";
import { rem } from "polished";
import styled from "styled-components";

import { ProgressBar } from "~@jii/common-ui";
import { useUsNeTranslations } from "~@jii/translation";
import { palette } from "~design-system";

const Container = styled.div``;

const Footer = styled.div`
  margin-top: ${rem(spacing.xs)};
  display: flex;
  justify-content: space-between;
  ${typography.Sans14};
  color: ${palette.slate70};
`;

interface ChecklistProgressBarProps {
  completedItems: number;
  totalItems: number;
  completedSections: number;
  totalSections: number;
  lastSavedTimestamp?: Date;
}

export function ChecklistProgressBar({
  completedItems,
  totalItems,
  completedSections,
  totalSections,
  lastSavedTimestamp,
}: ChecklistProgressBarProps) {
  const { t } = useUsNeTranslations();
  const progressPercentage =
    totalItems > 0 ? (completedItems / totalItems) * 100 : 0;

  return (
    <Container>
      <ProgressBar percentDone={progressPercentage} />
      <Footer>
        <span>
          {t(($) => $.reentryChecklist.progressBar.sectionsComplete, {
            completedSections,
            totalSections,
          })}
        </span>
        {lastSavedTimestamp && (
          <span>
            {t(($) => $.reentryChecklist.progressBar.lastSaved, {
              date: lastSavedTimestamp,
            })}
          </span>
        )}
      </Footer>
    </Container>
  );
}
