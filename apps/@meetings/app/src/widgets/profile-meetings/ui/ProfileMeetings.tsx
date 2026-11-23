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

import { StackActions, useIsFocused } from "@react-navigation/native";
import { format } from "date-fns";
import React, {
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Platform, ScrollView, View } from "react-native";
import ChevronLeftIcon from "react-native-heroicons/outline/ChevronLeftIcon";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import { useAgencyConfigs } from "~@meetings/app/entities/agency-config";
import {
  ClientMeetings,
  getFlaggedSections,
  ResidentMeetings,
  useCreateMeeting,
  useDiscardMeeting,
} from "~@meetings/app/entities/meeting";
import {
  useMeetingTypeStore,
  validateAndStart,
} from "~@meetings/app/entities/meeting-type";
import { useStateSelection } from "~@meetings/app/entities/state-code";
import { useIsSuccessPlannerVisible } from "~@meetings/app/entities/success-planner";
import { useAudioUploadStore } from "~@meetings/app/features/audio-upload";
import { useFeedbackLauncherBottomOffset } from "~@meetings/app/features/intercom";
import {
  MeetingControlsMobile,
  useActiveMeetingStore,
  useAudioRecording,
} from "~@meetings/app/features/recording";
import { useAnalytics } from "~@meetings/app/shared/analytics";
import { Person, PersonType } from "~@meetings/app/shared/api";
import { useErrorCapture } from "~@meetings/app/shared/lib/errors";
import { useIsMobileWidth } from "~@meetings/app/shared/lib/platform";
import { BlockLink } from "~@meetings/app/shared/ui/BlockLink";
import { ErrorState } from "~@meetings/app/shared/ui/ErrorState";
import { Typography } from "~@meetings/app/shared/ui/Typography";

import MeetingsHeaderContent from "./MeetingsHeaderContent";
import MeetingsMobileList from "./MeetingsMobileList";
import MeetingsPlaceholder from "./MeetingsPlaceholder";
import MeetingsTable from "./MeetingsTable.web";
import { NewMeetingOptionsModal } from "./NewMeetingOptionsModal";
import { NewMeetingRecordingSheet } from "./NewMeetingRecordingSheet";
import { SendSuccessPlannerButton } from "./SendSuccessPlannerButton";

enum MeetingsSort {
  NEWEST_FIRST = "Date (Latest first)",
  OLDEST_FIRST = "Date (Oldest first)",
  DURATION = "Duration",
}

type Props = {
  person: Person;
  personType: PersonType;
  rawMeetings?: ClientMeetings | ResidentMeetings;
  isLoading: boolean;
  isFetching: boolean;
  error: unknown;
  refetch: () => void;
  header: ReactNode;
};

export const ProfileMeetings = ({
  person,
  personType,
  rawMeetings,
  isLoading,
  isFetching,
  error,
  refetch,
  header,
}: Props) => {
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const isMobileWidth = useIsMobileWidth();
  const { agencyConfigs } = useAgencyConfigs();
  const { stateCode } = useStateSelection();
  const meetingTypes = agencyConfigs[stateCode].meetingTypes;
  const isPlannerVisible = useIsSuccessPlannerVisible(personType === "client");
  const { track } = useAnalytics();
  const { openMeeting, setNote: setRecordingNote } = useActiveMeetingStore();
  const { tryStartRecording, state: recordingState } = useAudioRecording();
  const discardMeeting = useDiscardMeeting();
  const { captureError } = useErrorCapture();

  const openAudioUpload = useAudioUploadStore((s) => s.open);
  const setUploadNotepadNotes = useAudioUploadStore(
    (s) => s.setUserNotepadNotes,
  );
  const audioUploadStatus = useAudioUploadStore((s) => s.status);
  const {
    meetingType: meetingTypeValue,
    meetingTypeCategory: meetingTypeCategoryValue,
    meetingTypeCategoryError,
    setMeetingType: setMeetingTypeValue,
    setMeetingTypeCategory: setMeetingTypeCategoryValue,
    setMeetingTypeCategoryError,
    reset: resetMeetingTypeStore,
  } = useMeetingTypeStore();
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState(MeetingsSort.NEWEST_FIRST as string);
  const [page, setPage] = useState(1);
  const [isNewMeetingSheetOpen, setIsNewMeetingSheetOpen] = useState(false);
  const [isNewMeetingModalOpen, setIsNewMeetingModalOpen] = useState(false);
  const [preMeetingNote, setPreMeetingNote] = useState("");
  const [controlsHeight, setControlsHeight] = useState(0);
  useFeedbackLauncherBottomOffset(controlsHeight);

  const handleAudioUpload = useCallback(() => {
    const startUpload = () => {
      track("audio_upload_started", {
        personId: person.personId.toString(),
        personType,
        meetingType: meetingTypeValue,
        meetingTypeCategory: meetingTypeCategoryValue,
        hasPreMeetingNote: !!preMeetingNote,
      });
      setIsNewMeetingModalOpen(false);
      setIsNewMeetingSheetOpen(false);
      openAudioUpload({
        person,
        personType,
        meetingType: meetingTypeValue,
        meetingTypeCategory: meetingTypeCategoryValue,
      });
      if (preMeetingNote) setUploadNotepadNotes(preMeetingNote);
      setPreMeetingNote("");
      resetMeetingTypeStore(meetingTypes[0]?.type ?? undefined);
    };
    validateAndStart({
      meetingTypes,
      meetingType: meetingTypeValue,
      meetingTypeCategoryValue,
      setMeetingTypeCategoryError,
      startCallback: startUpload,
    });
  }, [
    meetingTypes,
    meetingTypeValue,
    openAudioUpload,
    person,
    personType,
    meetingTypeCategoryValue,
    preMeetingNote,
    resetMeetingTypeStore,
    setMeetingTypeCategoryError,
    setUploadNotepadNotes,
    track,
  ]);

  const { handleCreateMeeting, isCreating } = useCreateMeeting({
    person,
    meetingType: meetingTypeValue,
    meetingTypeCategory: meetingTypeCategoryValue,
    personType: personType,
    onSuccess: async (meetingId) => {
      // Open the meeting only once the recorder is running; otherwise the user
      // is left in a meeting that has no audio to save.
      //
      // TODO(MM-768): Consider only creating meetings once the audio uploads rather
      // than discarding a meeting where the recorder did not succesfully start.
      const started = await tryStartRecording();
      if (!started) {
        try {
          await discardMeeting.mutateAsync({
            meetingId,
            personId: person.personId,
            personType,
          });
        } catch (error) {
          captureError({
            message: "meeting.discard.error",
            error,
            params: { meetingId },
          });
        }
        return;
      }

      track("meeting_started", {
        meetingId,
        personId: person.personId.toString(),
        personType,
        meetingType: meetingTypeValue,
        meetingTypeCategory: meetingTypeCategoryValue,
        hasPreMeetingNote: !!preMeetingNote,
      });
      openMeeting({
        meetingId,
        meetingType: meetingTypeValue,
        meetingTypeCategory: meetingTypeCategoryValue,
        person,
      });
      // The pre-meeting notepad is web-only, so this is empty on iOS and Android.
      setRecordingNote(preMeetingNote);
      setPreMeetingNote("");
      resetMeetingTypeStore(meetingTypes[0]?.type ?? undefined);
    },
  });

  useEffect(() => {
    if (recordingState) {
      refetch();
    }
  }, [recordingState, refetch]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, sortBy]);

  const handleSortChange = (value: string) => {
    track("meetings_list_sorted", {
      personId: person.personId.toString(),
      sortBy: value,
    });
    setSortBy(value);
  };

  useEffect(() => {
    if (meetingTypes.length > 0) {
      setMeetingTypeValue(meetingTypes[0].type);
    }
  }, [meetingTypes, meetingTypes.length, setMeetingTypeValue]);

  useEffect(() => {
    if (isNewMeetingModalOpen && isMobileWidth && Platform.OS === "web") {
      setIsNewMeetingModalOpen(false);
      setIsNewMeetingSheetOpen(true);
    }
    if (isNewMeetingSheetOpen && !isMobileWidth && Platform.OS === "web") {
      setIsNewMeetingSheetOpen(false);
      setIsNewMeetingModalOpen(true);
    }
  }, [isMobileWidth, isNewMeetingModalOpen, isNewMeetingSheetOpen]);

  // Processed meetings
  const processedMeetings = useMemo(() => {
    if (!recordingState) return [];

    return (
      rawMeetings?.map((m) => {
        const start = new Date(m.startTime);
        const end = m.endTime ? new Date(m.endTime) : null;

        let duration: string | null = null;

        if (m.durationMs) {
          const totalSeconds = Math.floor(m.durationMs / 1000);
          const hours = Math.floor(totalSeconds / 3600);
          const minutes = Math.floor((totalSeconds % 3600) / 60);
          const seconds = totalSeconds % 60;
          duration = [hours, minutes, seconds]
            .map((v) => String(v).padStart(2, "0"))
            .join(":");
        } else if (end) {
          duration = new Date(end.getTime() - start.getTime())
            .toISOString()
            .substring(11, 19);
        }

        const date = format(start, "EEEE MMM dd");
        const time = `${format(start, "HH:mm")}${
          end ? ` - ${format(end, "HH:mm")}` : ""
        }`;

        return {
          id: m.id,
          meetingType: m.meetingType,
          meetingTypeCategory: m.meetingTypeCategory,
          date,
          time,
          start,
          end,
          duration,
          content: m.caseNote?.replace(/\n/g, " ") || "",
          status: m.postMeetingProcessingStatus,
          validationErrorType: m.validationErrorType,
          approvals: m.approvals,
          isCaseNoteFlagged: getFlaggedSections(m).caseNote.needsEdit,
          isActive: !end,
          caseNote: m.caseNote,
          staffEmail: m.staffEmail,
        };
      }) || []
    );
  }, [rawMeetings, recordingState]);

  // Sort meetings
  const sortedMeetings = useMemo(() => {
    if (!processedMeetings) return [];
    return [...processedMeetings].sort((a, b) => {
      if (sortBy === MeetingsSort.NEWEST_FIRST) {
        return new Date(b.start).getTime() - new Date(a.start).getTime();
      } else if (sortBy === MeetingsSort.OLDEST_FIRST) {
        return new Date(a.start).getTime() - new Date(b.start).getTime();
      } else {
        const parseDuration = (duration: string | null) => {
          if (!duration) return 0;
          const [hh, mm, ss] = duration.split(":").map(Number);
          return hh * 3600 + mm * 60 + ss;
        };
        return parseDuration(b.duration) - parseDuration(a.duration);
      }
    });
  }, [sortBy, processedMeetings]);

  // Filter meetings based on search query and active filters
  const filteredMeetings = sortedMeetings.filter((meeting) => {
    const matchesSearch =
      searchQuery === "" ||
      meeting.date?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      meeting.content?.toLowerCase().includes(searchQuery.toLowerCase());

    return matchesSearch;
  });

  const hasFailed = !!error && !rawMeetings;

  if (isLoading || (hasFailed && isFetching)) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <Typography className="text-base text-gray-700">
          Loading meetings...
        </Typography>
      </View>
    );
  }

  if (hasFailed) {
    return (
      <SafeAreaView className="flex-1">
        <View className="flex-1" style={{ marginTop: -insets.top }}>
          {header}
          <ErrorState
            message="We couldn't load meetings. Please check your connection and try again."
            onRetry={refetch}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1">
      <View className="flex-1" style={{ marginTop: -insets.top }}>
        {header}
        {Platform.select({
          native: (
            <>
              <MeetingsMobileList
                meetings={filteredMeetings}
                person={person}
                handleOpenBottomSheet={() => setIsNewMeetingSheetOpen(true)}
                handleOpenModal={() => setIsNewMeetingModalOpen(true)}
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
                sortOptions={Object.values(MeetingsSort)}
                setSortBy={handleSortChange}
                personType={personType}
              />
              <MeetingControlsMobile onHeightChange={setControlsHeight} />
            </>
          ),
          web: (
            <View className="flex-1 pb-4">
              {isFocused && isMobileWidth && (
                <View className="flex-1">
                  <MeetingsMobileList
                    meetings={filteredMeetings}
                    person={person}
                    handleOpenBottomSheet={() => setIsNewMeetingSheetOpen(true)}
                    handleOpenModal={() => setIsNewMeetingModalOpen(true)}
                    searchQuery={searchQuery}
                    setSearchQuery={setSearchQuery}
                    sortOptions={Object.values(MeetingsSort)}
                    setSortBy={handleSortChange}
                    personType={personType}
                  />
                </View>
              )}
              {isFocused && !isMobileWidth && (
                <ScrollView className="flex-1">
                  <View className="mx-auto w-full max-w-[960px] flex-1">
                    <View className="flex flex-1 flex-row pt-10">
                      <BlockLink
                        className="flex flex-row items-center gap-2"
                        screen={
                          personType === "client" ? "Clients" : "Residents"
                        }
                        params={{}}
                        action={StackActions.popTo(
                          personType === "client" ? "Clients" : "Residents",
                        )}
                      >
                        <ChevronLeftIcon className="size-3 stroke-primary stroke-[3px]" />
                        <Typography variant="body-s-medium">Back</Typography>
                      </BlockLink>
                    </View>
                    <MeetingsHeaderContent
                      person={person}
                      meetingsCount={filteredMeetings.length}
                      handleOpenBottomSheet={() =>
                        setIsNewMeetingSheetOpen(true)
                      }
                      handleOpenModal={() => setIsNewMeetingModalOpen(true)}
                      searchQuery={searchQuery}
                      setSearchQuery={setSearchQuery}
                      sortOptions={Object.values(MeetingsSort)}
                      setSortBy={handleSortChange}
                    />
                    {filteredMeetings.length === 0 ? (
                      <MeetingsPlaceholder
                        handleCreateMeeting={() =>
                          setIsNewMeetingModalOpen(true)
                        }
                        isSearchResultEmpty={searchQuery.trim().length > 0}
                        secondaryAction={
                          isPlannerVisible && (
                            <SendSuccessPlannerButton person={person} />
                          )
                        }
                      />
                    ) : (
                      <MeetingsTable
                        meetings={filteredMeetings}
                        person={person}
                        personType={personType}
                        hasMeetingTypes={meetingTypes.length > 0}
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
      <NewMeetingRecordingSheet
        visible={isNewMeetingSheetOpen && !audioUploadStatus}
        person={person}
        onClose={() => setIsNewMeetingSheetOpen(false)}
        onStartMeeting={() => {
          const startMeeting = () => {
            setIsNewMeetingSheetOpen(false);
            handleCreateMeeting();
          };

          validateAndStart({
            meetingTypes,
            meetingType: meetingTypeValue,
            meetingTypeCategoryValue,
            setMeetingTypeCategoryError,
            startCallback: startMeeting,
          });
        }}
        onUploadFile={handleAudioUpload}
        isMeetingCreating={isCreating}
        meetingTypeValue={meetingTypeValue}
        meetingTypes={meetingTypes}
        setMeetingType={setMeetingTypeValue}
        meetingTypeCategory={meetingTypeCategoryValue}
        setMeetingTypeCategory={setMeetingTypeCategoryValue}
        meetingTypeCategoryError={meetingTypeCategoryError}
      />
      {isNewMeetingModalOpen && (
        <NewMeetingOptionsModal
          person={person}
          onClose={() => {
            setIsNewMeetingModalOpen(false);
            setPreMeetingNote("");
          }}
          onStartMeeting={() => {
            const startMeeting = () => {
              setIsNewMeetingModalOpen(false);
              handleCreateMeeting();
            };

            validateAndStart({
              meetingTypes,
              meetingType: meetingTypeValue,
              meetingTypeCategoryValue,
              setMeetingTypeCategoryError,
              startCallback: startMeeting,
            });
          }}
          onUploadFile={handleAudioUpload}
          isMeetingCreating={isCreating}
          meetingTypeValue={meetingTypeValue}
          meetingTypes={meetingTypes}
          setMeetingType={setMeetingTypeValue}
          meetingTypeCategory={meetingTypeCategoryValue}
          setMeetingTypeCategory={setMeetingTypeCategoryValue}
          meetingTypeCategoryError={meetingTypeCategoryError}
          note={preMeetingNote}
          setNote={setPreMeetingNote}
        />
      )}
    </SafeAreaView>
  );
};
