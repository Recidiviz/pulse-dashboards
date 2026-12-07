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

import clsx from "clsx";
import { useEffect, useState } from "react";
import { ScrollView, TouchableOpacity, View } from "react-native";

import { useAgencyConfigs } from "~@meetings/app/entities/agency-config";
import {
  CaseNoteSummaryAiGeneratedLabel,
  CaseNoteSummaryWithTooltips,
  useCaseNoteSummary,
} from "~@meetings/app/entities/case-note-summary";
import {
  useMeetingDetails,
  useMeetings,
} from "~@meetings/app/entities/meeting";
import { getPersonType } from "~@meetings/app/entities/person";
import { useStateSelection } from "~@meetings/app/entities/state-code";
import {
  SuccessPlannerDrawer,
  SuccessPlannerPanelCard,
  useSuccessPlanner,
} from "~@meetings/app/entities/success-planner";
import { useFeatureVariants } from "~@meetings/app/entities/user";
import { useAnalytics } from "~@meetings/app/shared/analytics";
import { Person, trpc } from "~@meetings/app/shared/api";
import SidebarSvg from "~@meetings/app/shared/assets/icons/sidebar.svg";
import { ExpandableText } from "~@meetings/app/shared/ui/ExpandableText";
import { Typography } from "~@meetings/app/shared/ui/Typography";

import { getLatestCompletedMeeting } from "../lib/getLatestCompletedMeeting";
import { useActiveMeetingStore } from "../model";
import { PreviousMeetingActionItems } from "./PreviousMeetingActionItems";

export type MeetingSidebarProps = {
  person: Person;
  // Called before "View meeting" navigates away, to close or minimize the modal
  onNavigateAway: () => void;
};

export function MeetingSidebar({
  person,
  onNavigateAway,
}: MeetingSidebarProps) {
  const personType = getPersonType(person);

  const isCollapsed = useActiveMeetingStore((s) => s.isSidebarCollapsed);
  const setIsCollapsed = useActiveMeetingStore((s) => s.setIsSidebarCollapsed);
  const { stateCode } = useStateSelection();
  const { agencyConfigs } = useAgencyConfigs();
  const { isVariantActive } = useFeatureVariants();
  const showCNI =
    agencyConfigs[stateCode]?.showCNI || isVariantActive("showCNI");
  const isClient = personType === "client";
  const {
    segments,
    enabled: isCaseNoteSummaryEnabled,
    lastUpdatedAt,
  } = useCaseNoteSummary({
    person,
    isClient,
    showCNI,
  });

  const { data: clientData } = trpc.v1.client.get.useQuery(
    { personId: person.personId },
    { enabled: isClient },
  );
  const client = isClient ? clientData : undefined;
  const supervisionOms = agencyConfigs[stateCode]?.labels?.supervisionOms;
  const lastCaseNoteSubtitle = [
    client?.lastCaseNoteDate?.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }),
    client?.lastCaseNoteAuthor && `by ${client.lastCaseNoteAuthor}`,
    supervisionOms && `from ${supervisionOms}`,
  ]
    .filter(Boolean)
    .join(" ");

  const [isPlannerOpen, setIsPlannerOpen] = useState(false);
  const { planner } = useSuccessPlanner(person.pseudonymizedId, isClient);
  const { track } = useAnalytics();

  const { data: meetings } = useMeetings({
    personId: person.personId,
    personType,
  });
  const latestMeeting = getLatestCompletedMeeting(meetings);
  const { data: details } = useMeetingDetails(latestMeeting?.id);

  const actionItems =
    details?.meetingActionItems.filter((item) => !item.deleted) ?? [];

  const isCaseNoteSummaryVisible = isCaseNoteSummaryEnabled && segments;
  const isLastCaseNoteVisible = !!client?.lastCaseNoteText;
  const isActionItemsVisible = latestMeeting && actionItems.length > 0;
  const isPlannerVisible = !!planner;

  useEffect(() => {
    if (
      !isCaseNoteSummaryVisible &&
      !isLastCaseNoteVisible &&
      !isActionItemsVisible &&
      !isPlannerVisible
    ) {
      setIsCollapsed(true);
    }
  }, [
    isCaseNoteSummaryVisible,
    isLastCaseNoteVisible,
    isActionItemsVisible,
    isPlannerVisible,
    setIsCollapsed,
  ]);

  return (
    <View
      className={clsx(
        "border-r border-subtle bg-secondary",
        isCollapsed ? "w-12" : "w-[285px]",
      )}
    >
      <TouchableOpacity
        onPress={() => setIsCollapsed(!isCollapsed)}
        className="ml-3 mt-5 size-6 items-center justify-center self-start"
      >
        <SidebarSvg className="size-6 text-secondary" />
      </TouchableOpacity>

      {!isCollapsed && (
        <ScrollView contentContainerClassName="gap-6 px-5 pb-5 pt-4">
          <View className="gap-1">
            <Typography variant="heading-2" className="!text-2xl !leading-8">
              {person.fullName}'s Details
            </Typography>
            <Typography variant="body-m-regular" className="!text-secondary">
              ID: {person.displayPersonExternalId}
            </Typography>
            <Typography variant="body-m-regular" className="!text-secondary">
              {person.primaryMetadata}
            </Typography>
          </View>

          {isCaseNoteSummaryVisible && (
            <View className="gap-3 rounded-2xl border border-subtle bg-primary p-4">
              <View className="gap-0.5">
                <Typography variant="body-m-medium">
                  Case Note Summary
                </Typography>
                <CaseNoteSummaryAiGeneratedLabel
                  size="small"
                  isInsideModal
                  lastUpdatedAt={lastUpdatedAt}
                />
              </View>
              <CaseNoteSummaryWithTooltips
                segments={segments}
                person={person}
                isInsideModal
              />
            </View>
          )}

          {client?.lastCaseNoteText ? (
            <View className="gap-3 rounded-2xl border border-subtle bg-primary p-4">
              <View className="gap-0.5">
                <Typography variant="body-m-medium">Last Case Note</Typography>
                <Typography
                  variant="caption-s-regular"
                  className="!text-secondary"
                >
                  {lastCaseNoteSubtitle}
                </Typography>
              </View>
              <ExpandableText value={client.lastCaseNoteText} />
            </View>
          ) : null}

          {isPlannerVisible && (
            <SuccessPlannerPanelCard
              planner={planner}
              onOpen={() => {
                track("success_planner_opened", {
                  personId: person.personId.toString(),
                  source: "meeting_sidebar",
                });
                setIsPlannerOpen(true);
              }}
            />
          )}

          {isActionItemsVisible && (
            <PreviousMeetingActionItems
              person={person}
              onNavigateAway={onNavigateAway}
              items={actionItems}
              latestMeeting={latestMeeting}
            />
          )}
        </ScrollView>
      )}

      {isPlannerOpen && isPlannerVisible && (
        <SuccessPlannerDrawer
          person={person}
          planner={planner}
          onClose={() => setIsPlannerOpen(false)}
        />
      )}
    </View>
  );
}
