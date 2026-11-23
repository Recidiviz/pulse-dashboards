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
import { keepPreviousData } from "@tanstack/react-query";
import clsx from "clsx";
import { useEffect, useState } from "react";
import { Platform, ScrollView, View } from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { SortDirection, SortOption } from "~@meetings/app/entities/person";
import { useAudioRecording } from "~@meetings/app/features/recording";
import { trpc } from "~@meetings/app/shared/api";
import {
  useIsMobileWidth,
  useSetDocumentTitle,
} from "~@meetings/app/shared/lib/platform";
import { ErrorState } from "~@meetings/app/shared/ui/ErrorState";
import Loading from "~@meetings/app/shared/ui/Loading";
import { Header } from "~@meetings/app/widgets/header";
import {
  FacilityFilter,
  FacilitySelection,
  PersonsHeaderContent,
  PersonsMobileList,
  PersonsPlaceholder,
  PersonsTable,
} from "~@meetings/app/widgets/persons";

export function ResidentsScreen() {
  useSetDocumentTitle("Residents - Recidiviz Meetings");
  const insets = useSafeAreaInsets();
  const isMobileWidth = useIsMobileWidth();
  const { state: recordingState } = useAudioRecording();
  const isFocused = useIsFocused();

  const [search, setSearch] = useState("");
  const [sort, setSort] = useState({
    sortBy: SortOption.Name as string,
    direction: SortDirection.Ascending,
  });
  const [page, setPage] = useState(1);
  const [facilitySelection, setFacilitySelection] =
    useState<FacilitySelection>(null);
  const facilityIds = facilitySelection ?? undefined;

  useEffect(() => {
    setPage(1);
  }, [search, sort, facilitySelection]);

  const utils = trpc.useUtils();

  const { data: facilities } = trpc.v1.resident.facilities.useQuery(undefined, {
    enabled: isFocused,
  });

  const facilityFilter: FacilityFilter = {
    options: facilities ?? [],
    selection: facilitySelection,
    onChange: setFacilitySelection,
  };

  // Drives screen-level loading / empty states. PersonsTable / PersonsMobileList
  // run their own paginated queries for the actual rows.
  const {
    data: countData,
    isLoading,
    isFetching,
    error,
    refetch,
  } = trpc.v1.resident.list.useQuery(
    { size: 1, filters: { search, facilityIds } },
    { enabled: isFocused, placeholderData: keepPreviousData },
  );

  useEffect(() => {
    if (recordingState) {
      refetch();
    }
  }, [recordingState, refetch]);

  const hasFailed = !!error && !countData;

  if (isLoading || (hasFailed && isFetching)) {
    return <Loading message="Loading residents..." />;
  }

  if (hasFailed) {
    return (
      <SafeAreaView className="flex-1">
        <View className="flex-1" style={{ marginTop: -insets.top }}>
          <Header />
          <ErrorState
            message="We couldn't load residents. Please check your connection and try again."
            onRetry={() => utils.v1.resident.list.invalidate()}
          />
        </View>
      </SafeAreaView>
    );
  }

  const total = countData?.total ?? 0;

  return (
    <SafeAreaView className="flex-1">
      <View
        className={clsx(
          "flex-1",
          Platform.OS !== "web" && total === 0 && "bg-primary",
        )}
        style={{ marginTop: -insets.top }}
      >
        <Header />
        {Platform.select({
          native: (
            <PersonsMobileList
              personType="resident"
              sort={sort}
              recordingState={recordingState}
              searchQuery={search}
              setSearchQuery={setSearch}
              setSort={setSort}
              facilityFilter={facilityFilter}
            />
          ),
          web: (
            <View className="flex-1 pb-4">
              {isFocused && isMobileWidth && (
                <View className="flex-1">
                  <PersonsMobileList
                    personType="resident"
                    sort={sort}
                    setSort={setSort}
                    recordingState={recordingState}
                    searchQuery={search}
                    setSearchQuery={setSearch}
                    facilityFilter={facilityFilter}
                  />
                </View>
              )}
              {isFocused && !isMobileWidth && (
                <ScrollView className="flex-1">
                  <View className="mx-auto w-full max-w-[960px] flex-1">
                    <PersonsHeaderContent
                      personType="resident"
                      description="All residents are displayed below"
                      personsCount={total}
                      searchQuery={search}
                      setSearchQuery={setSearch}
                      isFetching={isFetching}
                      facilityFilter={facilityFilter}
                    />
                    {total === 0 ? (
                      <View className="flex h-[560px] w-full items-center justify-center">
                        <PersonsPlaceholder
                          personType="resident"
                          isSearchResultEmpty={
                            !!search || facilitySelection !== null
                          }
                          onSelectAllFacilities={
                            facilitySelection?.length === 0
                              ? () => setFacilitySelection(null)
                              : undefined
                          }
                        />
                      </View>
                    ) : (
                      <PersonsTable
                        type="resident"
                        search={search}
                        facilityIds={facilityIds}
                        sort={sort}
                        setSort={setSort}
                        page={page}
                        setPage={setPage}
                      />
                    )}
                  </View>
                </ScrollView>
              )}
            </View>
          ),
        })}
      </View>
      <View
        className={clsx(
          "absolute inset-x-0 bottom-0",
          Platform.OS !== "web" && total === 0 && "bg-primary",
        )}
        style={{ height: insets.bottom }}
      />
    </SafeAreaView>
  );
}
