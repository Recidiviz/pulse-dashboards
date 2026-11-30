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

import type {
  ProviderHousingApplication,
  ProviderLabel,
} from "~@idaho-th/client/interfaces/common";
import { APPLICATION_SUB_STAGE } from "~@idaho-th/shared";

import { TextButton } from "../../../../common/buttons";
import { StatusBadge } from "../../../../StatusBadge/StatusBadge";
import { RevokedApprovalMessage } from "../../../common/InfoRequest";
import {
  ApplicationSubmittedDate,
  PreferredBadge,
  ProviderLabels,
} from "../../common";
import {
  CardLeftSection,
  CardRightSection,
  NameRow,
  ProviderName,
} from "../../common/styledComponents";
import * as Styled from "../ProviderResponses.styles";

interface ApprovalRevokedCardProps {
  providerName: string;
  labels?: ProviderLabel[];
  isPreferred?: boolean;
  approvalRevoked: ProviderHousingApplication["approvalRevoked"];
  sentAt?: Date | string | null;
  onClick?: () => void;
  onViewMessages?: () => void;
}

export const ApprovalRevokedCard: React.FC<ApprovalRevokedCardProps> = ({
  providerName,
  labels,
  isPreferred,
  approvalRevoked,
  sentAt,
  onClick,
  onViewMessages,
}) => (
  <Styled.ColumnCardWrapper>
    <Styled.CardTop
      onClick={onClick}
      style={{ cursor: onClick ? "pointer" : undefined }}
    >
      <CardLeftSection>
        <NameRow>
          <ProviderName>{providerName}</ProviderName>
          {isPreferred && <PreferredBadge />}
        </NameRow>
        <ApplicationSubmittedDate sentAt={sentAt} />
        {labels && <ProviderLabels labels={labels} />}
      </CardLeftSection>
      <CardRightSection>
        <StatusBadge
          status={APPLICATION_SUB_STAGE.CONDITIONAL_APPROVAL_REVOKED}
        />
      </CardRightSection>
    </Styled.CardTop>
    {approvalRevoked && (
      <>
        <Styled.Divider />
        <RevokedApprovalMessage message={approvalRevoked.message} />
      </>
    )}
    {onViewMessages && (
      <TextButton type="button" onClick={onViewMessages}>
        View in Messages
      </TextButton>
    )}
  </Styled.ColumnCardWrapper>
);
