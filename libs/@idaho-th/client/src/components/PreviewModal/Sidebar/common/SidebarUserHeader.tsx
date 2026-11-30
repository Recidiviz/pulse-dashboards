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

import { useIsTruncated } from "../../../../hooks/useIsTruncated";
import { getAvatarInitials } from "../../../HousingApplications/ApplicationsTable/utils";
import * as Styled from "../../PreviewModal.styles";
import { EMPTY_VALUE } from "./constants";

interface SidebarUserHeaderProps {
  clientName: string | undefined;
  idocNumber?: string | null;
}

export const SidebarUserHeader: React.FC<SidebarUserHeaderProps> =
  function SidebarUserHeader({ clientName, idocNumber }) {
    const initials = getAvatarInitials(clientName ?? "");
    const [nameRef, isNameTruncated] =
      useIsTruncated<HTMLHeadingElement>(clientName);

    return (
      <Styled.UserNameRow>
        <Styled.UserNameInner>
          <Styled.Avatar>{initials}</Styled.Avatar>
          <Styled.ClientNameRow>
            <Styled.NameTooltipTrigger
              contents={isNameTruncated ? clientName ?? EMPTY_VALUE : null}
            >
              <Styled.ClientName ref={nameRef}>
                {clientName ?? EMPTY_VALUE}
              </Styled.ClientName>
            </Styled.NameTooltipTrigger>
            {idocNumber ? (
              <Styled.IdocNumber>IDOC# {idocNumber}</Styled.IdocNumber>
            ) : null}
          </Styled.ClientNameRow>
        </Styled.UserNameInner>
      </Styled.UserNameRow>
    );
  };
