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

import { FC, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useTypedParams } from "react-router-typesafe-routes/dom";

import { useTrackEvent } from "~@jii/data";
import { State } from "~@jii/paths";
import { useUsIdTranslations } from "~@jii/translation";
import { Button } from "~design-system";

import { useAnonymousCreAnalytics } from "../../../../hooks/useAnonymousCreAnalytics";
import { useResourceSearch } from "../../../../hooks/useResourceSearch";
import { ResourceCard } from "../ResourceCard/ResourceCard";
import { ResourceSummary } from "../types";
import { getResourceChips } from "../utils";
import {
  BackToListLink,
  ClearButton,
  EmptyMessage,
  PageContainer,
  ResultList,
  SearchBar,
  SearchInput,
  StyledSearchOverlay,
  VisuallyHidden,
} from "./SearchOverlay.styles";

const { CategoryResults } = State.Resident.UsIdReentry.Resources;

type SearchOverlayProps = {
  resources: ResourceSummary[];
  isOpen: boolean;
  onRequestClose: () => void;
};

export const SearchOverlay: FC<SearchOverlayProps> = ({
  resources,
  isOpen,
  onRequestClose,
}) => {
  const trackEvent = useTrackEvent();
  const { category, ...residentParams } = useTypedParams(CategoryResults);
  const location = useLocation();
  const { trackSearchQueryAnonymously } = useAnonymousCreAnalytics();
  const { t } = useUsIdTranslations();

  const [query, setQuery] = useState("");

  const { results, isQueryPending } = useResourceSearch(
    resources,
    query,
    trackSearchQueryAnonymously,
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const shouldReturnFocusRef = useRef(true);

  const listPath = CategoryResults.buildPath({ ...residentParams, category });

  const trimmedQuery = query.trim();
  const hasSettledQuery = trimmedQuery !== "" && !isQueryPending;
  const hasNoMatches = hasSettledQuery && results.length === 0;
  const noMatchesMessage = t(($) => $.reentry.resources.search.noMatches, {
    query: trimmedQuery,
  });

  let resultAnnouncement = "";
  if (hasSettledQuery) {
    resultAnnouncement = hasNoMatches
      ? noMatchesMessage
      : t(($) => $.reentry.resources.search.resultCount, {
          count: results.length,
        });
  }

  const handleClose = () => {
    setQuery("");
    onRequestClose();
  };

  const handleNavigateAway = () => {
    // Skips react-modal's focus-return to "Search" when navigating to a new page as a screen
    // reader would announce the old page's trigger instead of the page we just navigated to.
    shouldReturnFocusRef.current = false;
    handleClose();
  };

  const getDetailPath = (resourceId: number) => {
    const path = CategoryResults.Detail.buildPath({
      ...residentParams,
      category,
      resourceId,
    });
    const backTarget = encodeURIComponent(
      `${location.pathname}${location.search}`,
    );
    return `${path}?backTarget=${backTarget}`;
  };

  return (
    <StyledSearchOverlay
      isOpen={isOpen}
      onRequestClose={handleClose}
      contentLabel={t(($) => $.reentry.resources.search.ariaLabel)}
      onAfterOpen={() => {
        inputRef.current?.focus();
        shouldReturnFocusRef.current = true;
      }}
      shouldReturnFocusAfterClose={shouldReturnFocusRef.current}
      closeTimeoutMS={0}
    >
      <SearchBar>
        <SearchInput
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(($) => $.reentry.resources.search.placeholder)}
          aria-label={t(($) => $.reentry.resources.search.placeholder)}
        />
        {query && (
          <ClearButton type="button" onClick={() => setQuery("")}>
            {t(($) => $.reentry.resources.search.clear)}
          </ClearButton>
        )}
        <Button kind="secondary" shape="block" onClick={handleClose}>
          {t(($) => $.reentry.resources.search.close)}
        </Button>
      </SearchBar>

      <VisuallyHidden role="status" aria-live="polite">
        {resultAnnouncement}
      </VisuallyHidden>

      <PageContainer>
        {results.length > 0 && (
          <ResultList>
            {results.map((resource) => (
              <ResourceCard
                key={resource.locationId}
                name={resource.name}
                city={resource.city}
                to={getDetailPath(resource.locationId)}
                chips={getResourceChips(resource.tags, t)}
                onClick={() => {
                  trackEvent("frontend_cre_resource_viewed", {
                    resourceId: resource.locationId,
                    resourceName: resource.name,
                    source: "search",
                  });
                  handleNavigateAway();
                }}
              />
            ))}
          </ResultList>
        )}
        {hasNoMatches && (
          <>
            <EmptyMessage>{noMatchesMessage}</EmptyMessage>
            <BackToListLink to={listPath} onClick={handleNavigateAway}>
              {t(($) => $.reentry.resources.search.backToList)}
            </BackToListLink>
          </>
        )}
      </PageContainer>
    </StyledSearchOverlay>
  );
};
