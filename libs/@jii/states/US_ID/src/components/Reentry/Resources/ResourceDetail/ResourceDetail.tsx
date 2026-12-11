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

import { FC } from "react";
import { useNavigate } from "react-router-dom";

import { usePageTitle } from "~@jii/common-ui";
import { useUsIdTranslations } from "~@jii/translation";
import { Button } from "~design-system";

import { useResource } from "../../../../hooks/useResource";
import { Chip } from "../Chips/Chips";
import { KeyDetails } from "../KeyDetails/KeyDetails";
import { getKeyDetails, getSubcategories } from "../utils";
import {
  AddressLabel,
  AddressRow,
  AddressValue,
  BackButtonWrapper,
  ChipList,
  Disclaimer,
  Heading,
  Section,
  SectionHeading,
  Subtitle,
  TitleBlock,
} from "./ResourceDetail.styles";

type ResourceDetailProps = {
  locationId: number;
  category: string;
  backPath: string;
};

export const ResourceDetail: FC<ResourceDetailProps> = ({
  locationId,
  category,
  backPath,
}) => {
  const { t } = useUsIdTranslations();
  const navigate = useNavigate();
  const resource = useResource(locationId);
  usePageTitle(resource.name);

  const subcategories = getSubcategories([resource], category);

  return (
    <>
      <TitleBlock>
        <Heading>{resource.name}</Heading>
        <Subtitle>{t(($) => $.reentry.resources.detail.sources)}</Subtitle>
      </TitleBlock>

      {subcategories.length > 0 && (
        <Section aria-labelledby="type-of-housing-heading">
          <SectionHeading id="type-of-housing-heading">
            {t(($) => $.reentry.resources.detail.typeOfHousingHeading)}
          </SectionHeading>
          <ChipList>
            {subcategories.map((subcategory) => (
              <Chip key={subcategory}>{subcategory}</Chip>
            ))}
          </ChipList>
        </Section>
      )}

      <Section aria-labelledby="key-details-heading">
        <SectionHeading id="key-details-heading">
          {t(($) => $.reentry.resources.detail.keyDetails.heading)}
        </SectionHeading>
        <KeyDetails details={getKeyDetails(resource.tags, t)} />
        <Disclaimer>
          {t(($) => $.reentry.resources.detail.keyDetails.disclaimer)}
        </Disclaimer>
      </Section>

      {resource.city && (
        <Section aria-labelledby="address-heading">
          <SectionHeading id="address-heading">
            {t(($) => $.reentry.resources.detail.address.heading)}
          </SectionHeading>
          <AddressRow>
            <AddressLabel>
              {t(($) => $.reentry.resources.detail.address.city)}:
            </AddressLabel>
            <AddressValue>{resource.city}</AddressValue>
          </AddressRow>
        </Section>
      )}

      <BackButtonWrapper>
        <Button kind="secondary" onClick={() => navigate(backPath)}>
          {t(($) => $.reentry.resources.detail.backToAllResources)}
        </Button>
      </BackButtonWrapper>
    </>
  );
};
