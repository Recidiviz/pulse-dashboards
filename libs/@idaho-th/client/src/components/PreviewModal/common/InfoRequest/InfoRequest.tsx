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

import { ActionButton } from "~@idaho-th/client/components/common/buttons";
import { Button2 } from "~@idaho-th/client/styles";

import HouseIcon from "../../../assets/house-icon.svg?react";
import QuotesIcon from "../../../assets/quotes-icon.svg?react";
import * as Styled from "./InfoRequest.styles";

export interface InfoRequestAction {
  label: string;
  onClick: () => void;
}

interface InfoRequestProps {
  message: string;
  requesterName?: string;
  showRequester?: boolean;
  buttonVariant?: "primary" | "secondary";
  /** A button for acting on the request (Provide Info); omit when it can't be. */
  action?: InfoRequestAction;
}

export const InfoRequest: React.FC<InfoRequestProps> = ({
  message,
  requesterName,
  showRequester = false,
  buttonVariant = "primary",
  action,
}) => (
  <Styled.InfoRequestRoot>
    <Styled.MessageRow>
      <Styled.VerticalDivider />
      {showRequester ? (
        <Styled.MessageColumn>
          <Styled.RequesterRow>
            <Styled.IconWrapper>
              <HouseIcon />
            </Styled.IconWrapper>
            <Styled.RequesterName>{requesterName}</Styled.RequesterName>
          </Styled.RequesterRow>
          <Styled.ScrollableText>{message}</Styled.ScrollableText>
        </Styled.MessageColumn>
      ) : (
        <Styled.ScrollableText>{message}</Styled.ScrollableText>
      )}
      <QuotesIcon />
    </Styled.MessageRow>
    {action && (
      <ActionButton
        height="32px"
        onClick={action.onClick}
        variant={buttonVariant}
      >
        <Button2>{action.label}</Button2>
      </ActionButton>
    )}
  </Styled.InfoRequestRoot>
);
