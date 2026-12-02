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

import { BottomSheet, CollapsibleSection } from "~@jii/common-ui";
import { useTrackEvent } from "~@jii/data";
import { ResourceExplorer, State } from "~@jii/paths";
import { Button } from "~design-system";
import { pluralize } from "~utils";

import { Chip } from "../../components/Chip/Chip";
import { EmptyFilterState } from "../../components/EmptyFilterState/EmptyFilterState";
import { ResourceCard } from "../../components/ResourceCard/ResourceCard";
import { SearchHeader } from "../../components/SearchHeader/SearchHeader";
import { useResourceFilters } from "../../hooks/useResourceFilters";
import { useResources } from "../../hooks/useResources";
import { buildCategoryLinks, resourceChips } from "../../hooks/utils";
import { FilterGroup } from "./FilterGroup";
import {
  AccordionItem,
  AccordionList,
  ActiveChipsRow,
  DismissIcon,
  FilterBar,
  PageContainer,
  PageHeader,
  PageSubtitle,
  PageTitle,
  ResourceCount,
  ResourceList,
  SheetSubtitle,
  SheetTitle,
} from "./PageUsNycResourceList.styles";

const COPY = {
  pageTitle: (category: string) => `${category} Resources`,
  pageSubtitle: (category: string) =>
    `Browse resources for ${category} by topic. Use Filters to narrow the list.`,
  filtersButton: (activeCount: number) =>
    activeCount > 0 ? `Filters (${activeCount})` : "Filters",
  resourceCount: (count: number, sectionCount: number) =>
    sectionCount > 1
      ? `Showing ${pluralize(count, "resource")} (some may appear in multiple sections)`
      : `Showing ${pluralize(count, "resource")}`,
  badgeLabel: (count: number) => pluralize(count, "resource"),
  filterSheet: {
    title: "Filters",
    subtitle:
      "Tap options below to narrow the list. Selected filters apply together.",
    boroughGroup: "Borough",
    boroughDescription: "Shows resources in any borough you select",
    labelsGroup: "Labels",
    typeGroup: "Type",
    closeLabel: "Done",
    ariaLabel: "Filter resources",
  },
};

export function PageUsNycResourceList() {
  const trackEvent = useTrackEvent();

  const residentParams = useTypedParams(State.Resident);
  const { category } = useTypedParams(ResourceExplorer.CategoryResults);
  const location = useLocation();

  const [isFilterSheetOpen, setFilterSheetOpen] = useState(false);

  const landingPath = State.Resident.ResourceExplorer.buildPath(residentParams);

  const { data, helpCategories, demographicCategories } = useResources();

  const {
    filteredCategoryResources,
    subcategoryGroupEntries,
    availableSubcategories,
    availableTags,
    availableBoroughs,
    activeFilterCount,
    hasActiveFilters,
    selectedSubcategories,
    selectedTags,
    selectedBoroughs,
    toggleSubcategory,
    toggleTag,
    toggleBorough,
    clearFilters,
  } = useResourceFilters(data);

  const categoryResultsPath =
    State.Resident.ResourceExplorer.CategoryResults.buildPath({
      ...residentParams,
      category,
    });

  const listUrlWithFilters = encodeURIComponent(
    `${categoryResultsPath}${location.search}`,
  );

  const detailPath = (resourceId: number) => {
    const path =
      State.Resident.ResourceExplorer.CategoryResults.Detail.buildPath({
        ...residentParams,
        category,
        resourceId,
      });
    return `${path}?backTarget=${listUrlWithFilters}`;
  };

  const categoryPath = (name: string) =>
    State.Resident.ResourceExplorer.CategoryResults.buildPath({
      ...residentParams,
      category: name,
    });

  const categoryLinks = buildCategoryLinks(
    { helpCategories, demographicCategories },
    categoryPath,
    category,
  );

  return (
    <PageContainer>
      <SearchHeader backTo={landingPath} />
      <PageHeader>
        <PageTitle>{COPY.pageTitle(category)}</PageTitle>
        <PageSubtitle>{COPY.pageSubtitle(category)}</PageSubtitle>
      </PageHeader>

      <FilterBar>
        <Button
          kind="secondary"
          shape="block"
          onClick={() => setFilterSheetOpen(true)}
        >
          {COPY.filtersButton(activeFilterCount)}
        </Button>

        {hasActiveFilters && (
          <ActiveChipsRow>
            {selectedBoroughs.map((borough) => (
              <Chip
                key={borough}
                selected
                onClick={() => toggleBorough(borough)}
                inverted
              >
                {borough} <DismissIcon />
              </Chip>
            ))}
            {selectedSubcategories.map((sub) => (
              <Chip
                key={sub}
                selected
                onClick={() => toggleSubcategory(sub)}
                inverted
              >
                {sub} <DismissIcon />
              </Chip>
            ))}
            {selectedTags.map((tag) => (
              <Chip key={tag} selected onClick={() => toggleTag(tag)} inverted>
                {tag} <DismissIcon />
              </Chip>
            ))}
          </ActiveChipsRow>
        )}
      </FilterBar>

      {filteredCategoryResources.length > 0 && (
        <ResourceCount>
          {COPY.resourceCount(
            filteredCategoryResources.length,
            subcategoryGroupEntries.length,
          )}
        </ResourceCount>
      )}

      {filteredCategoryResources.length === 0 ? (
        <EmptyFilterState
          onClearFilters={clearFilters}
          categoryLinks={categoryLinks}
        />
      ) : (
        <AccordionList>
          {subcategoryGroupEntries.map(([subcategory, resources]) => (
            <AccordionItem key={subcategory}>
              <CollapsibleSection
                title={subcategory}
                badgeLabel={COPY.badgeLabel(resources.length)}
                headerBorder
                onToggle={(isOpen) =>
                  trackEvent("frontend_cre_subcategory_selected", {
                    category,
                    subcategory,
                    isOpen,
                  })
                }
              >
                <ResourceList>
                  {resources.map((resource) => (
                    <ResourceCard
                      key={resource.organizationId}
                      name={resource.name}
                      to={detailPath(resource.organizationId)}
                      description={resource.description}
                      primaryContact={resource.primaryContactValue}
                      chips={resourceChips(resource)}
                      onClick={() =>
                        trackEvent("frontend_cre_resource_viewed", {
                          resourceId: resource.organizationId,
                          resourceName: resource.name,
                          source: "category_list",
                        })
                      }
                    />
                  ))}
                </ResourceList>
              </CollapsibleSection>
            </AccordionItem>
          ))}
        </AccordionList>
      )}

      <BottomSheet
        isOpen={isFilterSheetOpen}
        onRequestClose={() => setFilterSheetOpen(false)}
        closeLabel={COPY.filterSheet.closeLabel}
        ariaLabel={COPY.filterSheet.ariaLabel}
      >
        <SheetTitle>{COPY.filterSheet.title}</SheetTitle>
        <SheetSubtitle>{COPY.filterSheet.subtitle}</SheetSubtitle>

        <FilterGroup
          label={COPY.filterSheet.boroughGroup}
          description={COPY.filterSheet.boroughDescription}
          items={availableBoroughs}
          selectedItems={selectedBoroughs}
          onToggle={toggleBorough}
        />
        <FilterGroup
          label={COPY.filterSheet.labelsGroup}
          items={availableTags}
          selectedItems={selectedTags}
          onToggle={toggleTag}
        />
        <FilterGroup
          label={COPY.filterSheet.typeGroup}
          items={availableSubcategories}
          selectedItems={selectedSubcategories}
          onToggle={toggleSubcategory}
        />
      </BottomSheet>
    </PageContainer>
  );
}
