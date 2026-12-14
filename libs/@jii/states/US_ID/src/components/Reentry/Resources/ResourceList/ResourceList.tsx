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

import { useState } from "react";
import { useLocation } from "react-router-dom";
import { useTypedParams } from "react-router-typesafe-routes/dom";

import { BottomSheet, usePageTitle } from "~@jii/common-ui";
import { State } from "~@jii/paths";
import { useUsIdTranslations } from "~@jii/translation";

import { useResourceFilters } from "../../../../hooks/useResourceFilters";
import { useResources } from "../../../../hooks/useResources";
import { AppliedFilters } from "../AppliedFilters/AppliedFilters";
import { FilterSheet } from "../FilterSheet/FilterSheet";
import { SearchButton } from "../SearchButton/SearchButton";
import { groupResourcesBySubcategory } from "../utils";
import {
  AccordionList,
  EmptyState,
  Heading,
  PageHeader,
  PageSubtitle,
  ResourceCount,
  TitleRow,
  Wrapper,
} from "./ResourceList.styles";
import { SubcategorySection } from "./SubcategorySection";

export const ResourceList = () => {
  const { t } = useUsIdTranslations();
  usePageTitle(t(($) => $.reentry.resources.list.pageTitle));

  const { category, ...residentParams } = useTypedParams(
    State.Resident.UsIdReentry.Resources.CategoryResults,
  );
  const resources = useResources();
  const {
    filterGroups,
    filterSelection,
    filteredResources,
    selectedOptions,
    selectedOptionCount,
    applyFilterSelection,
    removeFilter,
    clearFilters,
  } = useResourceFilters(resources, category);
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false);

  const resourcesBySubcategory = groupResourcesBySubcategory(
    filteredResources,
    category,
  );
  const location = useLocation();

  const categoryResultsPath =
    State.Resident.UsIdReentry.Resources.CategoryResults.buildPath({
      ...residentParams,
      category,
    });
  const listUrlWithFilters = encodeURIComponent(
    `${categoryResultsPath}${location.search}`,
  );

  const hasSingleSubcategory =
    groupResourcesBySubcategory(resources, category).length === 1;

  const getDetailPath = (resourceId: number) => {
    const path =
      State.Resident.UsIdReentry.Resources.CategoryResults.Detail.buildPath({
        ...residentParams,
        category,
        resourceId,
      });
    return `${path}?backTarget=${listUrlWithFilters}`;
  };

  return (
    <Wrapper>
      <PageHeader>
        <TitleRow>
          <Heading>{t(($) => $.reentry.resources.list.pageTitle)}</Heading>
          <SearchButton />
        </TitleRow>
        <PageSubtitle>
          {t(($) => $.reentry.resources.list.subtitle)}
        </PageSubtitle>
      </PageHeader>

      <AppliedFilters
        selectedOptions={selectedOptions}
        selectedOptionCount={selectedOptionCount}
        onRemove={removeFilter}
        onClearAll={clearFilters}
        onOpenSheet={() => setIsFilterSheetOpen(true)}
      />

      {resourcesBySubcategory.length === 0 ? (
        <EmptyState>{t(($) => $.reentry.resources.list.emptyState)}</EmptyState>
      ) : (
        <div>
          <ResourceCount>
            {t(($) => $.reentry.resources.list.resultCount, {
              count: filteredResources.length,
            })}
          </ResourceCount>
          <AccordionList>
            {resourcesBySubcategory.map(
              ([subcategory, subcategoryResources]) => (
                <SubcategorySection
                  key={subcategory}
                  category={category}
                  subcategory={subcategory}
                  resources={subcategoryResources}
                  getDetailPath={getDetailPath}
                  defaultOpen={hasSingleSubcategory}
                />
              ),
            )}
          </AccordionList>
        </div>
      )}

      <BottomSheet
        isOpen={isFilterSheetOpen}
        onRequestClose={() => setIsFilterSheetOpen(false)}
        ariaLabel={t(($) => $.reentry.resources.filters.sheet.ariaLabel)}
        hideCloseButton
      >
        <FilterSheet
          groups={filterGroups}
          appliedSelection={filterSelection}
          onApply={applyFilterSelection}
          onClose={() => setIsFilterSheetOpen(false)}
        />
      </BottomSheet>
    </Wrapper>
  );
};
