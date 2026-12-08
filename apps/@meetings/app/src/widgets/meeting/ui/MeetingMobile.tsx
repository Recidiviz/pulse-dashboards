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

import { StackActions, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useState } from "react";
import {
  Alert,
  ImageBackground,
  Platform,
  Share,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import ChevronLeftIcon from "react-native-heroicons/outline/ChevronLeftIcon";
import ClockIcon from "react-native-heroicons/outline/ClockIcon";
import ShareIcon from "react-native-heroicons/outline/ShareIcon";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import Animated, {
  Easing,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import {
  formatMeetingDuration,
  formatMeetingStartDate,
  getFlaggedSections,
  MeetingDetails,
} from "~@meetings/app/entities/meeting";
import { MeetingTypeTag } from "~@meetings/app/entities/meeting-type";
import { useUserContext } from "~@meetings/app/entities/user";
import {
  notifyFeedbackLauncherOfScroll,
  useIsFeedbackLauncherPresent,
} from "~@meetings/app/features/intercom";
import { ReviewBeforeCopyModal } from "~@meetings/app/features/meeting-section-approval";
import {
  type AnalyticsEventName,
  useAnalytics,
} from "~@meetings/app/shared/analytics";
import { Person, PersonType } from "~@meetings/app/shared/api";
import PlaySvg from "~@meetings/app/shared/assets/icons/play.svg";
import BgAvatarImage from "~@meetings/app/shared/assets/images/bg-avatar.png";
import {
  ClientsStackParamList,
  ResidentsStackParamList,
} from "~@meetings/app/shared/config";
import {
  getInitials,
  humanReadableTitleCase,
} from "~@meetings/app/shared/lib/format";
import { usePlatform } from "~@meetings/app/shared/lib/platform";
import AudioPlayer from "~@meetings/app/shared/ui/AudioPlayer";
import { BlockLink } from "~@meetings/app/shared/ui/BlockLink";
import { Button } from "~@meetings/app/shared/ui/Button";
import { Typography } from "~@meetings/app/shared/ui/Typography";

import { useApprovalFooter } from "../lib/useApprovalFooter";
import { ActionItemsTab } from "./ActionItemsTab";
import { ApprovalFooter } from "./ApprovalFooter";
import DraftCaseNoteTab from "./DraftCaseNoteTab";
import MeetingTabs, { Tab } from "./MeetingTabs";
import MeetingTranscriptionTab from "./MeetingTranscriptionTab";
import OutputVote from "./OutputVote";
import StaffFeedbackTab from "./StaffFeedbackTab";

const HEADER_HEIGHT = 64;
const FOOTER_HEIGHT = 64;
const PLAY_BUTTON_FOOTER_MARGIN = 12;
const AUDIO_PLAYER_HEIGHT = 72;
const TABS_HEIGHT = 44;
const TABS_GAP = 20;
const CONTENT_GAP = 16;
const CARD_CONTENT_EXPANDED = 168;
const CARD_CONTENT_COLLAPSED = 108;
const COLLAPSE_TRAVEL =
  CARD_CONTENT_EXPANDED + TABS_GAP + TABS_HEIGHT - CARD_CONTENT_COLLAPSED;
const COLLAPSE_AT = COLLAPSE_TRAVEL + 4;
const EXPAND_AT = COLLAPSE_TRAVEL - 4;
const COLLAPSE_DURATION = 250;

type Props = {
  meetingId: string;
  meetingDetails: MeetingDetails;
  person: Person;
  personType: PersonType;
  showTranscription?: boolean;
  isCaseNoteRevealBlocked: boolean;
};

const MeetingMobile = ({
  meetingId,
  meetingDetails,
  person,
  personType,
  showTranscription = false,
  isCaseNoteRevealBlocked,
}: Props) => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { isMobile } = usePlatform();
  const navigation =
    useNavigation<
      NativeStackNavigationProp<ClientsStackParamList & ResidentsStackParamList>
    >();
  const [activeTab, setActiveTab] = useState<Tab>(Tab.DraftCaseNotes);
  const [isPlayerVisible, setIsPlayerVisible] = useState(false);
  const [isShareReviewModalVisible, setIsShareReviewModalVisible] =
    useState(false);
  const meetingAudioExtension = meetingDetails.audioUrl?.split(".").at(-1);
  const showPlayButton =
    !!meetingDetails.audioUrl &&
    !isPlayerVisible &&
    (Platform.OS === "ios" ? meetingAudioExtension !== "webm" : true); // ios doesn't support webm
  const audioOffset =
    !!meetingDetails.audioUrl && isPlayerVisible ? AUDIO_PLAYER_HEIGHT : 0;
  const chromeHeight =
    CARD_CONTENT_EXPANDED + TABS_GAP + TABS_HEIGHT + audioOffset + CONTENT_GAP;
  const { email: currentUserEmail, isSkipAuthUser } = useUserContext();
  const isMeetingCreator =
    currentUserEmail?.toLowerCase() ===
      meetingDetails.staffEmail.toLowerCase() || isSkipAuthUser;
  const collapse = useSharedValue(0);
  const isCollapsed = useSharedValue(false);
  const { track } = useAnalytics();

  const trackMeetingEvent = (
    event: AnalyticsEventName,
    metadata?: Record<string, unknown>,
  ) =>
    track(event, {
      meetingId,
      personId: person.personId.toString(),
      ...metadata,
    });

  const handleTabPress = (tab: Tab) => {
    trackMeetingEvent("meeting_tab_clicked", { tab, layout: "mobile" });
    setActiveTab(tab);
  };

  const {
    footerTab,
    activeSectionApproval,
    isFooterChecked,
    hasBeenEdited,
    handleFooterCheckedChange,
    handleConfirmApproval,
    isConfirmPending,
    shouldShowFooter,
  } = useApprovalFooter(meetingId, activeTab, meetingDetails, isMeetingCreator);
  const isFeedbackLauncherPresent = useIsFeedbackLauncherPresent();

  // When the approval footer is showing, float the play button above it
  // (with a small gap) instead of at the screen's bottom edge, so the two
  // don't overlap.
  const footerClearance = shouldShowFooter
    ? FOOTER_HEIGHT + PLAY_BUTTON_FOOTER_MARGIN
    : 0;
  const playButtonBottomOffset = insets.bottom + 16 + footerClearance;
  const playButtonAreaHeight = insets.bottom + 76 + footerClearance;

  const scrollHandler = useAnimatedScrollHandler((event) => {
    scheduleOnRN(notifyFeedbackLauncherOfScroll);
    const y = event.contentOffset.y;
    if (!isCollapsed.value && y > COLLAPSE_AT) {
      isCollapsed.value = true;
      collapse.value = withTiming(1, {
        duration: COLLAPSE_DURATION,
        easing: Easing.inOut(Easing.quad),
      });
    } else if (isCollapsed.value && y < EXPAND_AT) {
      isCollapsed.value = false;
      collapse.value = withTiming(0, {
        duration: COLLAPSE_DURATION,
        easing: Easing.inOut(Easing.quad),
      });
    }
  });

  const cardStyle = useAnimatedStyle(() => ({
    height:
      insets.top +
      interpolate(
        collapse.value,
        [0, 1],
        [
          CARD_CONTENT_EXPANDED + TABS_GAP + TABS_HEIGHT + audioOffset,
          CARD_CONTENT_COLLAPSED + audioOffset,
        ],
      ),
  }));

  const avatarStyle = useAnimatedStyle(() => ({
    opacity: interpolate(collapse.value, [0, 0.5], [1, 0], "clamp"),
    transform: [
      { scale: interpolate(collapse.value, [0, 0.5], [1, 0.5], "clamp") },
    ],
  }));

  const innerTextWidth = useSharedValue(0);
  const line1Width = useSharedValue(0);
  const line2Width = useSharedValue(0);

  const movingTextStyle = useAnimatedStyle(() => {
    const translateY = interpolate(
      collapse.value,
      [0, 1],
      [insets.top + HEADER_HEIGHT, insets.top + 12],
    );

    const textBlockWidth =
      innerTextWidth.value > 0 ? innerTextWidth.value : 200;
    const startTranslateX = 58 + textBlockWidth / 2 - width / 2;

    const translateX = interpolate(
      collapse.value,
      [0, 1],
      [startTranslateX, 0],
    );

    const scale = interpolate(collapse.value, [0, 1], [1, 0.9]);

    return {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      alignItems: "center",
      transform: [{ translateY }, { translateX }, { scale }],
      zIndex: 20,
    };
  });

  const line1CenterStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: interpolate(
          collapse.value,
          [0, 1],
          [0, (innerTextWidth.value - line1Width.value) / 2],
        ),
      },
    ],
  }));

  const line2CenterStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: interpolate(
          collapse.value,
          [0, 1],
          [0, (innerTextWidth.value - line2Width.value) / 2],
        ),
      },
    ],
  }));

  const textPlaceholderStyle = useAnimatedStyle(() => ({
    height: interpolate(collapse.value, [0, 1], [44, 0]),
    marginBottom: interpolate(collapse.value, [0, 1], [16, 0]),
  }));

  const bottomDateStyle = useAnimatedStyle(() => ({
    opacity: interpolate(collapse.value, [0, 0.5], [1, 0], "clamp"),
    height: interpolate(collapse.value, [0, 1], [45, 0]),
    marginBottom: interpolate(collapse.value, [0, 1], [16, 0]),
  }));

  const onShare = async () => {
    if (!meetingDetails.caseNote) return;

    try {
      const result = await Share.share({
        message: meetingDetails.caseNote,
      });

      trackMeetingEvent("case_note_shared", {
        result: result.action === Share.sharedAction ? "shared" : "dismissed",
        activityType:
          result.action === Share.sharedAction ? result.activityType : null,
        isApproved: meetingDetails.approvals.caseNote.isApproved,
      });
    } catch (error) {
      let errorMessage = "An unknown error occurred during sharing.";
      if (error instanceof Error) {
        errorMessage = error.message;
      } else if (typeof error === "string") {
        errorMessage = error;
      }
      Alert.alert("Sharing error:", errorMessage);
    }
  };

  const handleSharePress = () => {
    if (meetingDetails.approvals.caseNote.isApproved) {
      onShare();
    } else {
      setIsShareReviewModalVisible(true);
    }
  };

  const handleShareAnyway = () => {
    trackMeetingEvent("unreviewed_output_prompt_resolved", {
      action: "share",
      choice: "proceed",
    });
    setIsShareReviewModalVisible(false);
    onShare();
  };

  const handleEditCaseNote = () => {
    const params = { personId: person.personId.toString(), meetingId };
    if (personType === "client") {
      navigation.navigate("ClientEditCaseNote", params);
    } else {
      navigation.navigate("ResidentEditCaseNote", params);
    }
  };

  const canOpenEditScreen = isMobile && isMeetingCreator;

  const meetingDate = meetingDetails.startTime
    ? formatMeetingStartDate(meetingDetails.startTime)
    : "";
  const { time, duration } = formatMeetingDuration({
    startDate: meetingDetails.startTime || null,
    endDate: meetingDetails.endTime || null,
    durationMs: meetingDetails.durationMs,
  });

  const profileScreen =
    personType === "client" ? "ClientProfile" : "ResidentProfile";
  const profileParams = { personId: person.personId.toString() };

  return (
    <View className="flex-1 grow">
      <KeyboardAwareScrollView
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        bottomOffset={24}
        keyboardDismissMode="interactive"
        className="mb-4 flex flex-1 flex-col gap-3 px-4"
        contentContainerClassName="grow"
        contentContainerStyle={{
          paddingTop: chromeHeight,
          paddingBottom: showPlayButton ? playButtonAreaHeight : 0,
        }}
      >
        <View className="mx-auto mt-4 w-full max-w-[960px] flex-1">
          {activeTab === Tab.DraftCaseNotes && (
            <DraftCaseNoteTab
              meetingDetails={meetingDetails}
              personId={person.personId.toString()}
              canEdit={isMeetingCreator && !isMobile}
              isRevealBlocked={isCaseNoteRevealBlocked}
              onEdit={canOpenEditScreen ? handleEditCaseNote : undefined}
              outputVote={
                isMeetingCreator &&
                meetingDetails.caseNote && (
                  <OutputVote meetingDetails={meetingDetails} tab={activeTab} />
                )
              }
            />
          )}
          {activeTab === Tab.ActionItems && (
            <ActionItemsTab
              meetingDetails={meetingDetails}
              outputVote={
                isMeetingCreator &&
                meetingDetails.meetingActionItems.length > 0 && (
                  <OutputVote meetingDetails={meetingDetails} tab={activeTab} />
                )
              }
              meetingId={meetingId}
              personType={personType}
            />
          )}
          {activeTab === Tab.StaffFeedback && meetingDetails.staffFeedback && (
            <StaffFeedbackTab
              staffFeedback={meetingDetails.staffFeedback}
              outputVote={
                isMeetingCreator &&
                meetingDetails.staffFeedback && (
                  <OutputVote meetingDetails={meetingDetails} tab={activeTab} />
                )
              }
            />
          )}
          {activeTab === Tab.Transcript &&
            showTranscription &&
            (meetingDetails?.transcription ||
              meetingDetails?.transcriptDeletedAt) && (
              <MeetingTranscriptionTab
                transcription={
                  meetingDetails.transcription && {
                    ...meetingDetails.transcription,
                    utterances: meetingDetails.transcription.utterances.map(
                      (u) => ({
                        ...u,
                        confidence: u.confidence ?? 0,
                        speaker: u.speaker ?? "Unknown",
                      }),
                    ),
                  }
                }
                transcriptDeleted={!!meetingDetails.transcriptDeletedAt}
                meetingStaffEmail={meetingDetails.staffEmail}
                jiiName={person.fullName}
                personType={personType}
              />
            )}
        </View>
      </KeyboardAwareScrollView>

      <Animated.View
        className="absolute inset-x-0 flex flex-col rounded-b-[24px] bg-white px-4"
        style={[{ top: -insets.top, paddingTop: insets.top }, cardStyle]}
      >
        <View
          className="flex flex-row items-center justify-between"
          style={{ height: HEADER_HEIGHT }}
        >
          <BlockLink
            screen={profileScreen}
            params={profileParams}
            action={StackActions.popTo(profileScreen, profileParams)}
          >
            <ChevronLeftIcon className="text-muted" />
          </BlockLink>

          <View className="flex-1" />

          <TouchableOpacity onPress={handleSharePress}>
            <ShareIcon className="text-muted" />
          </TouchableOpacity>
        </View>

        <Animated.View style={movingTextStyle}>
          <View
            className="flex flex-col items-start"
            onLayout={(e) => {
              innerTextWidth.value = e.nativeEvent.layout.width;
            }}
          >
            <Animated.View
              style={line1CenterStyle}
              onLayout={(e) => {
                line1Width.value = e.nativeEvent.layout.width;
              }}
            >
              <Typography className="text-lg font-semibold leading-[22px] text-primary">
                {person.fullName}
              </Typography>
            </Animated.View>
            <Animated.View
              style={line2CenterStyle}
              onLayout={(e) => {
                line2Width.value = e.nativeEvent.layout.width;
              }}
            >
              <Typography
                variant="body-s-regular"
                className="leading-[16px] !text-gray-500"
              >
                ID: {person.displayPersonExternalId} •{" "}
                {humanReadableTitleCase(person.primaryMetadata)}
              </Typography>
            </Animated.View>
          </View>
        </Animated.View>

        <View className="flex flex-col">
          <Animated.View style={textPlaceholderStyle}>
            <Animated.View
              className="flex flex-row items-center gap-3"
              style={[avatarStyle]}
            >
              <ImageBackground
                source={BgAvatarImage}
                className="size-10 items-center justify-center overflow-hidden rounded-full"
                imageClassName="!size-full"
              >
                <Typography variant="body-m-regular" className="!text-on-brand">
                  {getInitials(person.fullName)}
                </Typography>
              </ImageBackground>
            </Animated.View>
          </Animated.View>

          <Animated.View
            className="flex flex-col gap-2"
            style={[bottomDateStyle]}
          >
            <Typography variant="heading-4" className="leading-[24px]">
              Meeting: {meetingDate}
            </Typography>
            <View className="flex flex-row items-center gap-1">
              <MeetingTypeTag
                type={meetingDetails.meetingType}
                typeCategory={meetingDetails.meetingTypeCategory}
              />
              <ClockIcon className="text-muted size-4" />
              <Typography
                variant="body-s-regular"
                className="leading-[14px] !text-gray-500"
              >
                {time}
                {duration ? ` • ${duration}` : ""} • {meetingDetails.staffEmail}
              </Typography>
            </View>
          </Animated.View>
        </View>
        <View className="absolute inset-x-0 bottom-0 mx-4">
          {meetingDetails.audioUrl && isPlayerVisible && (
            <View className="pb-4">
              <AudioPlayer
                url={meetingDetails.audioUrl}
                onTrack={trackMeetingEvent}
                onClose={() => setIsPlayerVisible(false)}
              />
            </View>
          )}
          <MeetingTabs
            activeTab={activeTab}
            setActiveTab={handleTabPress}
            isTranscriptionUnavailable={
              !meetingDetails?.transcription &&
              !meetingDetails?.transcriptDeletedAt
            }
            showTranscription={showTranscription}
            showStaffFeedback={meetingDetails.staffFeedback != null}
            approvals={meetingDetails.approvals}
            flaggedSections={getFlaggedSections(meetingDetails)}
          />
        </View>
      </Animated.View>

      {shouldShowFooter && (
        <View
          className={`h-16 w-full flex-row items-center justify-between border-t border-subtle pl-4 ${
            isFeedbackLauncherPresent ? "pr-12" : "pr-4"
          }`}
        >
          <ApprovalFooter
            activeTab={footerTab}
            activeSectionApproval={activeSectionApproval}
            isFooterChecked={isFooterChecked}
            hasBeenEdited={hasBeenEdited}
            onFooterCheckedChange={handleFooterCheckedChange}
            onConfirm={handleConfirmApproval}
            isConfirmPending={isConfirmPending}
          />
        </View>
      )}

      {showPlayButton && (
        <View
          className="absolute inset-x-0 items-center"
          style={{ bottom: playButtonBottomOffset }}
        >
          <Button
            variant="primary"
            icon={{ icon: PlaySvg }}
            size="md"
            onPress={() => {
              trackMeetingEvent("audio_player_opened");
              setIsPlayerVisible(true);
            }}
          >
            Play meeting
          </Button>
        </View>
      )}
      {isShareReviewModalVisible && (
        <ReviewBeforeCopyModal
          onClose={(reason) => {
            trackMeetingEvent("unreviewed_output_prompt_resolved", {
              action: "share",
              choice: reason,
            });
            setIsShareReviewModalVisible(false);
          }}
          onConfirm={handleShareAnyway}
          isMeetingCreator={isMeetingCreator}
          action="share"
        />
      )}
    </View>
  );
};

export default MeetingMobile;
