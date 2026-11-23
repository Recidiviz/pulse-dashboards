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

import { keepPreviousData } from "@tanstack/react-query";
import clsx from "clsx";
import { useEffect, useState } from "react";
import { TouchableOpacity, View } from "react-native";

import { trpc } from "~@meetings/app/shared/api";
import {
  DropdownContainer,
  DropdownOptionItem,
} from "~@meetings/app/shared/ui/Dropdown";
import { Typography } from "~@meetings/app/shared/ui/Typography";

import {
  FacilityFilter,
  FacilitySelection,
  facilitySelectionLabel,
} from "../lib/facilitySelection";
import { FacilityFilterOptions } from "./FacilityFilterOptions";

type Props = {
  facilityFilter: FacilityFilter;
  sortOptions: string[];
  sortBy: string;
  setSortBy: (value: string) => void;
  searchQuery: string;
};

export function ResidentsFilterSortMenu({
  facilityFilter,
  sortOptions,
  sortBy,
  setSortBy,
  searchQuery,
}: Props) {
  const buttonText = `${facilitySelectionLabel(facilityFilter.selection)} > ${sortBy}`;

  return (
    <DropdownContainer
      className="min-w-0 shrink"
      title="Filter & sort"
      buttonText={buttonText}
    >
      {({ close, isOpen }) => (
        <ResidentsFilterSortMenuContent
          facilityFilter={facilityFilter}
          sortOptions={sortOptions}
          sortBy={sortBy}
          searchQuery={searchQuery}
          isOpen={isOpen}
          onApply={(next) => {
            facilityFilter.onChange(next.selection);
            setSortBy(next.sortBy);
            close();
          }}
        />
      )}
    </DropdownContainer>
  );
}

function ResidentsFilterSortMenuContent({
  facilityFilter,
  sortOptions,
  sortBy,
  searchQuery,
  isOpen,
  onApply,
}: Omit<Props, "setSortBy"> & {
  isOpen: boolean;
  onApply: (next: { selection: FacilitySelection; sortBy: string }) => void;
}) {
  const [draftSelection, setDraftSelection] = useState(
    facilityFilter.selection,
  );
  const [draftSortBy, setDraftSortBy] = useState(sortBy);

  useEffect(() => {
    if (isOpen) {
      setDraftSelection(facilityFilter.selection);
      setDraftSortBy(sortBy);
    }
  }, [isOpen, facilityFilter.selection, sortBy]);

  const isNoneSelected = draftSelection?.length === 0;

  const { data: draftMatch } = trpc.v1.resident.list.useQuery(
    {
      size: 1,
      filters: {
        search: searchQuery,
        facilityIds: draftSelection ?? undefined,
      },
    },
    { enabled: isOpen && !isNoneSelected, placeholderData: keepPreviousData },
  );

  let applyLabel = "Apply";
  if (isNoneSelected) {
    applyLabel = "Select a facility";
  } else if (draftMatch) {
    applyLabel = `Show ${draftMatch.total} ${draftMatch.total === 1 ? "resident" : "residents"}`;
  }

  return (
    <View>
      <FacilityFilterOptions
        variant="sheet"
        options={facilityFilter.options}
        selection={draftSelection}
        onChange={setDraftSelection}
      />
      <Typography className="mb-1 mt-4 text-lg font-semibold text-primary">
        Sort
      </Typography>
      {sortOptions.map((option, i) => (
        <DropdownOptionItem
          key={option}
          option={option}
          isActive={option === draftSortBy}
          onSelect={() => setDraftSortBy(option)}
          isLast={i === sortOptions.length - 1}
        />
      ))}
      <TouchableOpacity
        className={clsx(
          "mt-6 h-fit w-full rounded-full px-4 py-3",
          isNoneSelected ? "bg-disabled" : "bg-brand",
        )}
        disabled={isNoneSelected}
        onPress={() =>
          onApply({ selection: draftSelection, sortBy: draftSortBy })
        }
      >
        <Typography className="text-center text-base font-semibold leading-[18px] text-on-brand">
          {applyLabel}
        </Typography>
      </TouchableOpacity>
    </View>
  );
}
