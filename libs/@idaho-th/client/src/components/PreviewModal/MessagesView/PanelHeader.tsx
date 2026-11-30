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

import ArrowLeftIcon from "../../assets/arrow-left.svg?react";
import * as PanelStyled from "../PreviewModal.styles";
import * as Styled from "./MessagesView.styles";

export const PanelHeader: React.FC<{ title: string; onBack?: () => void }> = ({
  title,
  onBack,
}) => (
  <PanelStyled.PanelHeader>
    <Styled.HeaderTitleRow>
      {onBack && (
        <Styled.BackButton
          type="button"
          aria-label="Back to all conversations"
          onClick={onBack}
        >
          <ArrowLeftIcon />
        </Styled.BackButton>
      )}
      <PanelStyled.PanelTitle>{title}</PanelStyled.PanelTitle>
    </Styled.HeaderTitleRow>
  </PanelStyled.PanelHeader>
);
