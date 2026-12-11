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

import styled from "styled-components";

import { palette } from "~design-system";

import { Banner } from "../shared/styles/Banner";
import { MAIN_CONTENT_WIDTH } from "./constants";

export const PageContainer = styled.div`
  height: 100vh;
  overflow: auto;
  overflow-anchor: none;
  display: flex;
  flex-direction: column;
  background-color: ${palette.marble1};
`;

export const ContentLayout = styled.div`
  display: flex;
  flex-direction: column;
  gap: 32px;
`;

export const ReportBuilderLayout = styled.div`
  flex: 1;
  display: flex;
  gap: 24px;
  padding-left: 7rem;
  padding-top: 1.5rem;
  padding-bottom: 2rem;
  background: ${palette.marble3};
  z-index: 0;
  position: relative;
`;

export const SectionContainer = styled.div`
  display: flex;
  flex-direction: column;
  width: ${MAIN_CONTENT_WIDTH};
  height: fit-content;
  padding-bottom: 1.5rem;
  gap: 1.5rem;
`;

export const MainContent = styled.div`
  display: flex;
  flex-direction: column;
  width: ${MAIN_CONTENT_WIDTH};
  height: fit-content;
  background: ${palette.white};
  border-radius: 0.625rem;
  border: 1px solid ${palette.slate10};
  box-shadow: 0 0 1px 0 rgba(0, 0, 0, 0.35) inset;
  padding-top: 2rem;
  padding-bottom: 2rem;
  gap: 32px;
`;

export const ReportBanner = styled(Banner)`
  width: ${MAIN_CONTENT_WIDTH};
`;
