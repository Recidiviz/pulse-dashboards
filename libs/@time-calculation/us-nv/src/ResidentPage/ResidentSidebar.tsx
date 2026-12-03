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

import {
  BannerSlot,
  formatFullName,
  IdentityBlock,
  IdentityDetail,
  IdentityDetails,
  InfoCard,
  InfoCardBody,
  PersonName,
  SectionStack,
  SidebarBanner,
} from "~@time-calculation/common";

import { UsNvResidentDetail } from "../types";

/** The Nevada resident info card: the name and IDs under the banner. */
// TODO(NV-80): Show the custody level and facility once they're ingested, and
// TODO(NV-125): the imprisonment status once its categories are defined.
export function ResidentSidebar({
  resident,
}: {
  resident: UsNvResidentDetail;
}) {
  const name = formatFullName(resident.fullName);
  return (
    <InfoCard>
      <BannerSlot>
        <SidebarBanner name={name} />
      </BannerSlot>
      <InfoCardBody>
        <SectionStack>
          <IdentityBlock>
            <PersonName>{name}</PersonName>
            <IdentityDetails>
              <IdentityDetail>NDOC ID {resident.ndocId}</IdentityDetail>
              <IdentityDetail>
                Booking # {resident.bookingNumber}
              </IdentityDetail>
            </IdentityDetails>
          </IdentityBlock>
        </SectionStack>
      </InfoCardBody>
    </InfoCard>
  );
}
