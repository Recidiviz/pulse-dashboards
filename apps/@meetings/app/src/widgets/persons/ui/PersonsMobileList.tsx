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

import { useIsFocused } from "@react-navigation/native";
import { FlashList } from "@shopify/flash-list";
import { keepPreviousData } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { View } from "react-native";

import {
  deserializeClient,
  deserializeResident,
  serializeSort,
  SortDirection,
  SortOption,
} from "~@meetings/app/entities/person";
import { feedbackLauncherScrollProps } from "~@meetings/app/features/intercom";
import { useActiveMeetingStore } from "~@meetings/app/features/recording";
import { useAnalytics } from "~@meetings/app/shared/analytics";
import {
  CaseloadScope,
  Person,
  PersonType,
  trpc,
} from "~@meetings/app/shared/api";

import { FacilityFilter } from "../lib/facilitySelection";
import { PersonCardItem } from "./PersonCardItem";
import { PersonsHeaderContent } from "./PersonsHeaderContent";
import { PersonsPlaceholder } from "./PersonsPlaceholder";

const PAGE_SIZE = 20;

type Props = {
  personType: PersonType;
  sort: { sortBy: string; direction: SortDirection };
  recordingState: string;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  setSort: (sort: { sortBy: string; direction: SortDirection }) => void;
  facilityFilter?: FacilityFilter;
};

export function PersonsMobileList({
  personType,
  sort,
  recordingState,
  searchQuery,
  setSearchQuery,
  setSort,
  facilityFilter,
}: Props) {
  const facilitySelection = facilityFilter?.selection ?? null;
  const isFocused = useIsFocused();
  const { track } = useAnalytics();
  const serializedSortBy = serializeSort(sort.sortBy as SortOption);
  const { meetingId } = useActiveMeetingStore();
  const recordingMeetingId =
    recordingState !== "idle" && meetingId ? meetingId : undefined;

  const caseloadProbe = trpc.v1.client.list.useQuery(
    { size: 1, filters: { caseload: "mine" } },
    { enabled: isFocused && personType === "client" },
  );
  const hasCaseload = (caseloadProbe.data?.total ?? 0) > 0;

  const [caseloadSort, setCaseloadSort] = useState<CaseloadScope>("mine");

  const clientQuery = trpc.v1.client.list.useInfiniteQuery(
    {
      size: PAGE_SIZE,
      filters: {
        search: searchQuery,
      },
      sort: {
        sortBy: serializedSortBy,
        sortDirection: sort.direction,
        caseload: caseloadSort,
      },
      activeMeetingId: recordingMeetingId,
    },
    {
      enabled: isFocused && personType === "client",
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? null,
      placeholderData: keepPreviousData,
    },
  );

  const residentQuery = trpc.v1.resident.list.useInfiniteQuery(
    {
      size: PAGE_SIZE,
      filters: {
        search: searchQuery,
        facilityIds: facilitySelection ?? undefined,
      },
      sort: { sortBy: serializedSortBy, sortDirection: sort.direction },
      activeMeetingId: recordingMeetingId,
    },
    {
      enabled: isFocused && personType === "resident",
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? null,
      placeholderData: keepPreviousData,
    },
  );

  const activeQuery = personType === "client" ? clientQuery : residentQuery;

  const persons: Person[] = useMemo(() => {
    if (personType === "client") {
      return (clientQuery.data?.pages ?? [])
        .flatMap((p) => p.data)
        .map(deserializeClient);
    }
    return (residentQuery.data?.pages ?? [])
      .flatMap((p) => p.data)
      .map(deserializeResident);
  }, [clientQuery.data, residentQuery.data, personType]);

  const total = activeQuery.data?.pages[0]?.total ?? 0;

  const caseloadSortProps = hasCaseload
    ? { caseloadSort, setCaseloadSort }
    : undefined;

  const headerDescription =
    personType === "client"
      ? "All clients on your caseload are displayed below"
      : "All residents are displayed below";

  return (
    <FlashList
      {...feedbackLauncherScrollProps}
      maintainVisibleContentPosition={{ disabled: true }}
      data={persons}
      keyExtractor={(item: Person) => item.personId.toString()}
      renderItem={({ item }: { item: Person }) => (
        <PersonCardItem
          person={item}
          recordingState={recordingState}
          personType={personType}
        />
      )}
      onEndReached={() => {
        if (activeQuery.hasNextPage && !activeQuery.isFetchingNextPage) {
          activeQuery.fetchNextPage();
        }
      }}
      onEndReachedThreshold={0.5}
      ListEmptyComponent={
        <PersonsPlaceholder
          personType={personType}
          isSearchResultEmpty={
            searchQuery.trim().length > 0 || facilitySelection !== null
          }
          onSelectAllFacilities={
            facilitySelection?.length === 0
              ? () => facilityFilter?.onChange(null)
              : undefined
          }
        />
      }
      ListHeaderComponentStyle={{ zIndex: 50, flex: 1 }}
      ListHeaderComponent={
        <View className="mx-auto w-full max-w-[960px]">
          <PersonsHeaderContent
            personType={personType}
            description={headerDescription}
            personsCount={total}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            sortBy={sort.sortBy}
            setSortBy={(value: string, caseload?: CaseloadScope) => {
              const direction =
                value === SortOption.LastMeeting
                  ? SortDirection.Descending
                  : SortDirection.Ascending;
              track("persons_list_sorted", {
                personType,
                caseload,
                sortBy: value,
                direction,
              });
              setSort({ sortBy: value, direction });
            }}
            {...caseloadSortProps}
            facilityFilter={facilityFilter}
            isFetching={activeQuery.isFetching}
          />
        </View>
      }
    />
  );
}
