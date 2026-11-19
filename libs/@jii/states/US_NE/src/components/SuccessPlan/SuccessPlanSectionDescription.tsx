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
import { FC } from "react";
import styled from "styled-components";

import { SlateCopy } from "~@jii/common-ui";
import { spacing, typography } from "~design-system";

const Heading = styled.h2`
  ${typography.Serif24}
  margin-bottom: ${rem(spacing.sm)};
`;

const Description = styled(SlateCopy)`
  margin-bottom: ${rem(spacing.lg)};
`;

type SectionDescriptionProps = { heading: string; description: string };

export const SuccessPlanSectionDescription: FC<SectionDescriptionProps> = ({
  heading,
  description,
}) => {
  return (
    <>
      <Heading>{heading}</Heading>
      <Description options={{ forceBlock: true }}>{description}</Description>
    </>
  );
};
