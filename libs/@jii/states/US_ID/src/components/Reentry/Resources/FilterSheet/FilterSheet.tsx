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

import { useUsIdTranslations } from "~@jii/translation";
import { Button } from "~design-system";

import { useFilterDraft } from "../../../../hooks/useFilterDraft";
import { ToggleChip } from "../Chips/Chips";
import { FilterGroup, FilterSelection } from "../types";
import {
  GroupDescription,
  GroupHeading,
  GroupOptions,
  Header,
  HeaderActions,
  StickyHeader,
  Subtitle,
  Title,
} from "./FilterSheet.styles";

type FilterSheetProps = {
  groups: FilterGroup[];
  appliedSelection: FilterSelection;
  onApply: (selection: FilterSelection) => void;
  onClose: () => void;
};

export const FilterSheet: FC<FilterSheetProps> = ({
  groups,
  appliedSelection,
  onApply,
  onClose,
}) => {
  const { t } = useUsIdTranslations();
  const { draft, draftCount, hasChanges, isSelected, toggle, clearAll } =
    useFilterDraft(appliedSelection);

  const applyDraft = () => {
    onApply(draft);
    onClose();
  };

  return (
    <>
      <StickyHeader>
        <Header>
          <Title>{t(($) => $.reentry.resources.filters.sheet.title)}</Title>
          <HeaderActions>
            {draftCount > 0 && (
              <Button kind="link" onClick={clearAll}>
                {t(($) => $.reentry.resources.filters.sheet.clearAll)}
              </Button>
            )}
            <Button kind="secondary" onClick={onClose}>
              {t(($) => $.reentry.resources.filters.sheet.cancel)}
            </Button>
            <Button kind="primary" disabled={!hasChanges} onClick={applyDraft}>
              {t(($) => $.reentry.resources.filters.sheet.apply, {
                count: draftCount,
              })}
            </Button>
          </HeaderActions>
        </Header>
      </StickyHeader>
      <Subtitle>
        {t(($) => $.reentry.resources.filters.sheet.subtitle)}
      </Subtitle>

      {groups
        .filter(({ options }) => options.length > 1)
        .map(({ filterKey, heading, description, options }) => (
          <section
            key={filterKey}
            aria-labelledby={`filter-group-${filterKey}`}
          >
            <GroupHeading id={`filter-group-${filterKey}`}>
              {heading(t)}
            </GroupHeading>
            {description && (
              <GroupDescription>{description(t)}</GroupDescription>
            )}
            <GroupOptions>
              {options.map((option) => (
                <ToggleChip
                  key={option.id}
                  selected={isSelected(filterKey, option.id)}
                  onClick={() => toggle(filterKey, option.id)}
                >
                  {option.label(t)}
                </ToggleChip>
              ))}
            </GroupOptions>
          </section>
        ))}
    </>
  );
};
