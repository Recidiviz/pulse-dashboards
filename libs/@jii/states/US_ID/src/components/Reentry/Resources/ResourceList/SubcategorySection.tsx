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

import { CollapsibleSection } from "~@jii/common-ui";
import { useTrackEvent } from "~@jii/data";
import { useUsIdTranslations } from "~@jii/translation";

import { ResourceCard } from "../ResourceCard/ResourceCard";
import { ResourceSummary } from "../types";
import { getResourceChips } from "../utils";
import { AccordionItem, ResourceCardList } from "./ResourceList.styles";

type SubcategorySectionProps = {
  category: string;
  subcategory: string;
  resources: ResourceSummary[];
  defaultOpen: boolean;
  getDetailPath: (resourceId: number) => string;
};

export const SubcategorySection: FC<SubcategorySectionProps> = ({
  category,
  subcategory,
  resources,
  defaultOpen,
  getDetailPath,
}) => {
  const { t } = useUsIdTranslations();
  const trackEvent = useTrackEvent();

  return (
    <AccordionItem>
      <CollapsibleSection
        title={subcategory}
        badgeLabel={t(($) => $.reentry.resources.list.sectionCount, {
          count: resources.length,
        })}
        headerBorder
        onToggle={(isOpen) =>
          trackEvent("frontend_cre_subcategory_selected", {
            category,
            subcategory,
            isOpen,
          })
        }
        defaultOpen={defaultOpen}
      >
        <ResourceCardList>
          {resources.map((resource) => (
            <ResourceCard
              key={resource.locationId}
              name={resource.name}
              city={resource.city}
              to={getDetailPath(resource.locationId)}
              chips={getResourceChips(resource.tags, t)}
              onClick={() =>
                trackEvent("frontend_cre_resource_viewed", {
                  resourceId: resource.locationId,
                  resourceName: resource.name,
                  source: "category_list",
                })
              }
            />
          ))}
        </ResourceCardList>
      </CollapsibleSection>
    </AccordionItem>
  );
};
