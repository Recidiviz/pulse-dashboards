// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

import debounce from "lodash/debounce";
import startCase from "lodash/startCase";
import { ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, TouchableOpacity, View } from "react-native";

import { SortOption } from "~@meetings/app/entities/person";
import { CaseloadScope, PersonType } from "~@meetings/app/shared/api";
import Dropdown, {
  DropdownContainer,
  DropdownOptionItem,
} from "~@meetings/app/shared/ui/Dropdown";
import SearchBar from "~@meetings/app/shared/ui/SearchBar";
import { Typography } from "~@meetings/app/shared/ui/Typography";

import { FacilityFilter } from "../lib/facilitySelection";
import { FacilityFilterDropdown } from "./FacilityFilterDropdown";
import { ResidentsFilterSortMenu } from "./ResidentsFilterSortMenu";

const CASELOAD_OPTIONS = [
  { id: "mine", label: "My Caseload" },
  { id: "all", label: "All Caseloads" },
] as const;

type Props = {
  personType: PersonType;
  description: string;
  personsCount: number;
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  sortBy?: string;
  setSortBy?: (value: string, caseload?: CaseloadScope) => void;
  isFetching?: boolean;
  caseloadSort?: CaseloadScope;
  setCaseloadSort?: (caseload: CaseloadScope) => void;
  facilityFilter?: FacilityFilter;
};

export function PersonsHeaderContent({
  personType,
  description,
  personsCount,
  searchQuery,
  setSearchQuery,
  sortBy,
  setSortBy,
  isFetching,
  caseloadSort,
  setCaseloadSort,
  facilityFilter,
}: Props) {
  const [inputValue, setInputValue] = useState(searchQuery);

  const debouncedSetSearchQuery = useMemo(
    () => debounce(setSearchQuery, 500),
    [setSearchQuery],
  );

  useEffect(
    () => () => debouncedSetSearchQuery.cancel(),
    [debouncedSetSearchQuery],
  );

  const handleChange = useCallback(
    (value: string) => {
      setInputValue(value);
      debouncedSetSearchQuery(value);
    },
    [debouncedSetSearchQuery],
  );

  const options = useMemo(() => {
    if (personType === "client") {
      return Object.values(SortOption).filter(
        (option) => option !== SortOption.Facility,
      );
    }
    if (personType === "resident") {
      return Object.values(SortOption).filter(
        (option) => option !== SortOption.SupervisionType,
      );
    }
    return Object.values(SortOption);
  }, [personType]);

  const personsCountString =
    personsCount === 1 ? `1 ${personType}` : `${personsCount} ${personType}s`;

  const showFacilityFilter =
    !!facilityFilter && facilityFilter.options.length > 1;
  const isFacilityFiltered = (facilityFilter?.selection ?? null) !== null;
  const hasNoPersons =
    !searchQuery && !isFacilityFiltered && personsCount === 0;

  if (hasNoPersons) {
    return (
      <View className="mb-4 rounded-b-[24px] bg-primary p-4 sm:flex-row sm:justify-between sm:gap-x-4 md:bg-transparent md:px-0 md:pb-0 md:pt-10">
        <View>
          <Typography className="font-libre-baskerville text-3xl font-semibold text-primary">
            {startCase(personType)}s
          </Typography>
        </View>
      </View>
    );
  }

  let sortControl: ReactNode = null;
  if (setSortBy && showFacilityFilter) {
    sortControl = (
      <ResidentsFilterSortMenu
        facilityFilter={facilityFilter}
        sortOptions={options}
        sortBy={sortBy ?? options[0]}
        setSortBy={setSortBy}
        searchQuery={searchQuery}
      />
    );
  } else if (setSortBy && caseloadSort && setCaseloadSort) {
    sortControl = (
      <PersonsSortMenu
        sortOptions={options}
        sortBy={sortBy ?? options[0]}
        caseloadSort={caseloadSort}
        onApply={(next) => {
          setSortBy(next.sortBy, next.caseloadSort);
          setCaseloadSort(next.caseloadSort);
        }}
      />
    );
  } else if (setSortBy) {
    sortControl = (
      <Dropdown label="Sort by" options={options} onSelect={setSortBy} />
    );
  }

  return (
    <>
      <View className="mb-4 rounded-b-[24px] bg-primary p-4 sm:flex-row sm:justify-between sm:gap-x-4 md:bg-transparent md:px-0 md:pb-0 md:pt-10">
        <View>
          <Typography className="font-libre-baskerville text-3xl font-semibold text-primary">
            {startCase(personType)}s
          </Typography>
          <Typography variant="body-s-regular" className="mt-2">
            {description}
          </Typography>
        </View>
        <View className="mt-3 w-full flex-1 flex-row items-center justify-end sm:mt-0">
          <View className="flex-1 sm:max-w-[300px]">
            <SearchBar
              value={inputValue}
              onChange={handleChange}
              placeholder="Search by name or ID"
              onExit={() => {
                debouncedSetSearchQuery.cancel();
                setInputValue("");
                setSearchQuery("");
              }}
            />
          </View>
        </View>
      </View>
      <View className="z-10 mb-3 flex-row items-center justify-between gap-x-3 px-4 md:my-0 md:px-0">
        {personType === "resident" && (
          <View className="mt-2 shrink-0 flex-row items-center gap-x-2">
            <Typography variant="body-s-regular" className="leading-4">
              {personsCountString}
            </Typography>
            {isFetching && <ActivityIndicator size="small" />}
          </View>
        )}
        {/* Desktop sorts from the table headers */}
        {!setSortBy && showFacilityFilter && (
          <FacilityFilterDropdown filter={facilityFilter} />
        )}
        {sortControl}
      </View>
    </>
  );
}

function PersonsSortMenu({
  sortOptions,
  sortBy,
  caseloadSort,
  onApply,
}: {
  sortOptions: string[];
  sortBy: string;
  caseloadSort: CaseloadScope;
  onApply: (next: { sortBy: string; caseloadSort: CaseloadScope }) => void;
}) {
  const caseloadLabel = CASELOAD_OPTIONS.find(
    (o) => o.id === caseloadSort,
  )?.label;
  const buttonText = [caseloadLabel, sortBy].filter(Boolean).join(" > ");

  return (
    <DropdownContainer
      className="min-w-0 shrink"
      label="Sort by"
      title="Sort by"
      buttonText={buttonText}
    >
      {({ close, isOpen }) => (
        <PersonsSortMenuContent
          sortOptions={sortOptions}
          sortBy={sortBy}
          caseloadSort={caseloadSort}
          isOpen={isOpen}
          onApply={(next) => {
            onApply(next);
            close();
          }}
        />
      )}
    </DropdownContainer>
  );
}

function PersonsSortMenuContent({
  sortOptions,
  sortBy,
  caseloadSort,
  isOpen,
  onApply,
}: {
  sortOptions: string[];
  sortBy: string;
  caseloadSort: CaseloadScope;
  isOpen: boolean;
  onApply: (next: { sortBy: string; caseloadSort: CaseloadScope }) => void;
}) {
  const [draftSortBy, setDraftSortBy] = useState(sortBy);
  const [draftCaseloadSort, setDraftCaseloadSort] = useState(caseloadSort);

  useEffect(() => {
    if (isOpen) {
      setDraftSortBy(sortBy);
      setDraftCaseloadSort(caseloadSort);
    }
  }, [isOpen, sortBy, caseloadSort]);

  return (
    <View>
      <FilterGroupHeading>Caseload</FilterGroupHeading>
      {CASELOAD_OPTIONS.map((option, i) => (
        <DropdownOptionItem
          key={option.id}
          option={option.label}
          isActive={option.id === draftCaseloadSort}
          onSelect={() => setDraftCaseloadSort(option.id)}
          isLast={i === CASELOAD_OPTIONS.length - 1}
        />
      ))}
      <FilterGroupHeading>Sort</FilterGroupHeading>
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
        className="mt-6 h-fit w-full rounded-full bg-brand px-4 py-3"
        onPress={() =>
          onApply({ sortBy: draftSortBy, caseloadSort: draftCaseloadSort })
        }
      >
        <Typography className="text-center text-base font-semibold leading-[18px] text-on-brand">
          Apply
        </Typography>
      </TouchableOpacity>
    </View>
  );
}

function FilterGroupHeading({ children }: { children: ReactNode }) {
  return (
    <Typography className="mb-1 mt-4 text-lg font-semibold text-primary">
      {children}
    </Typography>
  );
}
