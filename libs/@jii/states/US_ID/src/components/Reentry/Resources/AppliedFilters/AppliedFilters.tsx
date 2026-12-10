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

import { useUsIdTranslations } from "~@jii/translation";
import { Button } from "~design-system";

import { RemovableChip } from "../Chips/Chips";
import { FilterKey, SelectedOption } from "../types";
import {
  ChipRow,
  ClearAllButton,
  ExpandToggle,
  Wrapper,
} from "./AppliedFilters.styles";

const MAX_VISIBLE_CHIPS = 4;

type AppliedFiltersProps = {
  selectedOptions: SelectedOption[];
  selectedOptionCount: number;
  onRemove: (filterKey: FilterKey, id: string) => void;
  onClearAll: () => void;
  onOpenSheet: () => void;
};

export const AppliedFilters: FC<AppliedFiltersProps> = ({
  selectedOptions,
  selectedOptionCount,
  onRemove,
  onClearAll,
  onOpenSheet,
}) => {
  const { t } = useUsIdTranslations();
  const [isExpanded, setIsExpanded] = useState(false);

  // Removing a chip removes the focused element, so focus moves here instead
  const filtersButtonRef = useRef<HTMLButtonElement>(null);

  const hiddenCount = Math.max(selectedOptionCount - MAX_VISIBLE_CHIPS, 0);
  const visibleOptions = isExpanded
    ? selectedOptions
    : selectedOptions.slice(0, MAX_VISIBLE_CHIPS);
  const expandLabel = isExpanded
    ? t(($) => $.reentry.resources.filters.applied.showLess)
    : t(($) => $.reentry.resources.filters.applied.more, {
        count: hiddenCount,
      });

  const removeFilter = (filterKey: FilterKey, id: string) => {
    filtersButtonRef.current?.focus();
    onRemove(filterKey, id);
  };

  const clearAll = () => {
    filtersButtonRef.current?.focus();
    onClearAll();
  };

  return (
    <Wrapper>
      <Button kind="secondary" ref={filtersButtonRef} onClick={onOpenSheet}>
        {t(($) => $.reentry.resources.filters.openButton, {
          count: selectedOptionCount,
        })}
      </Button>

      {selectedOptionCount > 0 && (
        <ChipRow>
          {visibleOptions.map(({ filterKey, option }) => (
            <RemovableChip
              key={`${filterKey}:${option.id}`}
              removeLabel={t(
                ($) => $.reentry.resources.filters.applied.remove,
                { label: option.label(t) },
              )}
              onRemove={() => removeFilter(filterKey, option.id)}
            >
              {option.label(t)}
            </RemovableChip>
          ))}

          {hiddenCount > 0 && (
            <ExpandToggle
              type="button"
              aria-expanded={isExpanded}
              onClick={() => setIsExpanded(!isExpanded)}
            >
              {expandLabel}
            </ExpandToggle>
          )}

          {selectedOptionCount >= 2 && (
            <ClearAllButton kind="link" onClick={clearAll}>
              {t(($) => $.reentry.resources.filters.applied.clearAll)}
            </ClearAllButton>
          )}
        </ChipRow>
      )}
    </Wrapper>
  );
};
