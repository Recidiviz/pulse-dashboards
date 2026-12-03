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

import { AnnouncementBanner } from "~@jii/common-ui";
import { useUsNeTranslations } from "~@jii/translation";

import { SuccessPlan } from "../../fixtures/sampleSuccessPlan";
import { EmptySuccessPlanArea } from "./EmptySuccessPlanArea";
import { SuccessPlanSectionDescription } from "./SuccessPlanSectionDescription";
import { UsNeFocusArea } from "./UsNeFocusArea";

export type FocusAreas = SuccessPlan["focusAreas"];

type FocusAreasSectionProps = {
  areas: FocusAreas;
  isInteractive: boolean;
};

export const UsNeFocusAreasSection: FC<FocusAreasSectionProps> = ({
  areas,
  isInteractive,
}) => {
  const { t } = useUsNeTranslations();
  const { heading, exampleHeading, description, empty, notice } = t(
    ($) => $.successPlan.focusAreas,
    {
      returnObjects: true,
    },
  );

  return (
    <section>
      <SuccessPlanSectionDescription
        heading={isInteractive ? heading : exampleHeading}
        description={description}
      />

      {areas.length === 0 ? (
        <EmptySuccessPlanArea {...empty} />
      ) : (
        <>
          {isInteractive && <AnnouncementBanner message={notice} />}
          {areas.map((area, i) => {
            return (
              <UsNeFocusArea
                key={area.description}
                area={area}
                index={i}
                numAreas={areas.length}
                isInteractive={isInteractive}
              />
            );
          })}
        </>
      )}
    </section>
  );
};
