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

import { useTypedParams } from "react-router-typesafe-routes/dom";

import { CallToActionCard } from "~@jii/common-ui";
import { useTrackEvent } from "~@jii/data";
import { State } from "~@jii/paths";
import { useUsIdTranslations } from "~@jii/translation";

import { HOUSING_CATEGORY } from "../../constants";
import {
  HOUSING_ILLUSTRATION_BACKGROUND,
  SectionLabel,
  Wrapper,
} from "./HousingCta.styles";
import housingIllustration from "./housingIllustration.svg";

export const HousingCta = () => {
  const trackEvent = useTrackEvent();

  const { t } = useUsIdTranslations();
  const routeParams = useTypedParams(State.Resident);

  const housingPath =
    State.Resident.UsIdReentry.Resources.CategoryResults.buildPath({
      ...routeParams,
      category: HOUSING_CATEGORY,
    });

  return (
    <Wrapper>
      <SectionLabel>
        {t(($) => $.reentry.overview.resourceCategories.sectionLabel)}
      </SectionLabel>
      <CallToActionCard
        linkTo={housingPath}
        heading={t(
          ($) => $.reentry.overview.resourceCategories.housing.heading,
        )}
        description={t(
          ($) => $.reentry.overview.resourceCategories.housing.description,
        )}
        linkText={t(($) => $.reentry.overview.resourceCategories.housing.cta)}
        illustrationSrc={housingIllustration}
        illustrationBackground={HOUSING_ILLUSTRATION_BACKGROUND}
        onLinkClick={() =>
          trackEvent("frontend_reentry_home_cta_clicked", {
            cta: "resource_explorer",
          })
        }
      />
    </Wrapper>
  );
};
