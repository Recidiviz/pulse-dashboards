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
  PersonsHeaderContent,
  PersonsMobileList,
  PersonsPlaceholder,
  PersonsTable,
} from "~@meetings/app/widgets/persons";

const DEFAULT_SORT = {
  sortBy: SortOption.Name as string,
  direction: SortDirection.Ascending,
};

export function ClientsScreen() {
  useSetDocumentTitle("Clients - Recidiviz Meetings");
  const insets = useSafeAreaInsets();
  const isMobileWidth = useIsMobileWidth();
  const { state: recordingState } = useAudioRecording();
  const isFocused = useIsFocused();

  const [search, setSearch] = useState("");
  const [myCaseloadSort, setMyCaseloadSort] = useState(DEFAULT_SORT);
  const [otherCaseloadSort, setOtherCaseloadSort] = useState(DEFAULT_SORT);
  const [myCaseloadPage, setMyCaseloadPage] = useState(1);
  const [otherCaseloadPage, setOtherCaseloadPage] = useState(1);

  useEffect(() => {
    setMyCaseloadPage(1);
  }, [search, myCaseloadSort]);

  useEffect(() => {
    setOtherCaseloadPage(1);
  }, [search, otherCaseloadSort]);

  const utils = trpc.useUtils();

  // Drives screen-level loading / empty states. PersonsTable / PersonsMobileList
  // run their own paginated queries for the actual rows.
  const {
    data: countData,
    isLoading,
    isFetching,
    error,
    refetch,
  } = trpc.v1.client.list.useQuery(
    { size: 1, filters: { search } },
    { enabled: isFocused, placeholderData: keepPreviousData },
  );

  useEffect(() => {
    if (recordingState) {
      refetch();
    }
  }, [recordingState, refetch]);

  const hasFailed = !!error && !countData;

  if (isLoading || (hasFailed && isFetching)) {
    return <Loading message="Loading clients..." />;
  }

  if (hasFailed) {
    return (
      <SafeAreaView className="flex-1">
        <View className="flex-1" style={{ marginTop: -insets.top }}>
          <Header />
          <ErrorState
            message="We couldn't load clients. Please check your connection and try again."
            onRetry={() => utils.v1.client.list.invalidate()}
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
              personType="client"
              sort={myCaseloadSort}
              recordingState={recordingState}
              searchQuery={search}
              setSearchQuery={setSearch}
              setSort={setMyCaseloadSort}
            />
          ),
          web: (
            <View className="flex-1 pb-4">
              {isFocused && isMobileWidth && (
                <View className="flex-1">
                  <PersonsMobileList
                    personType="client"
                    sort={myCaseloadSort}
                    recordingState={recordingState}
                    searchQuery={search}
                    setSearchQuery={setSearch}
                    setSort={setMyCaseloadSort}
                  />
                </View>
              )}
              {isFocused && !isMobileWidth && (
                <ScrollView className="flex-1">
                  <View className="mx-auto w-full max-w-[960px] flex-1">
                    <PersonsHeaderContent
                      personType="client"
                      description="Search for clients across all caseloads"
                      personsCount={total}
                      searchQuery={search}
                      setSearchQuery={setSearch}
                      isFetching={isFetching}
                    />
                    <PersonsTable
                      type="client"
                      caseload="mine"
                      search={search}
                      sort={myCaseloadSort}
                      setSort={setMyCaseloadSort}
                      page={myCaseloadPage}
                      setPage={setMyCaseloadPage}
                      sectionTitle="My caseload results"
                    />
                    <PersonsTable
                      type="client"
                      caseload="others"
                      search={search}
                      sort={otherCaseloadSort}
                      setSort={setOtherCaseloadSort}
                      page={otherCaseloadPage}
                      setPage={setOtherCaseloadPage}
                      sectionTitle="Other caseload results"
                    />
                    {total === 0 && (
                      <View className="flex h-[560px] w-full items-center justify-center">
                        <PersonsPlaceholder
                          personType="client"
                          isSearchResultEmpty={!!search}
                        />
                      </View>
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
