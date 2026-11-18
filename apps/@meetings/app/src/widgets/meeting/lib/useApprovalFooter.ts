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

import { useEffect, useState } from "react";

import { MeetingDetails } from "~@meetings/app/entities/meeting";
import {
  type ApprovableSectionKey,
  useApproveSection,
} from "~@meetings/app/features/meeting-section-approval";
import { useAnalytics } from "~@meetings/app/shared/analytics";

import { Tab } from "../ui/MeetingTabs";
import { getSectionApprovalByTab } from "./getSectionApprovalByTab";

// Shared between MeetingDesktop and MeetingMobile: tracks the "I've reviewed
// this" checkbox — a single local, pre-approval toggle (same behavior for
// both Draft Case Notes and Action Items). Nothing here touches the backend;
// the only real request is submitted by handleConfirmApproval.
export function useApprovalFooter(
  meetingId: string,
  activeTab: Tab,
  meetingDetails: MeetingDetails,
  isMeetingCreator: boolean,
) {
  const [isApprovalChecked, setIsApprovalChecked] = useState(false);
  const { track } = useAnalytics();

  const isApprovableTab =
    getSectionApprovalByTab(activeTab, meetingDetails.approvals) !== undefined;

  // The footer renders from this rather than activeTab so it keeps its content
  // while fading out on Transcript/Staff Feedback
  const [footerTab, setFooterTab] = useState(activeTab);
  if (isApprovableTab && footerTab !== activeTab) setFooterTab(activeTab);

  // Reset when switching sections so one section's "reviewed" state doesn't
  // leak into another's.
  useEffect(() => {
    setIsApprovalChecked(false);
  }, [footerTab]);

  const approveSection = useApproveSection(meetingId);

  const activeSectionApproval = getSectionApprovalByTab(
    footerTab,
    meetingDetails.approvals,
  );

  // The reviewer must have actually changed something before they can mark
  // it reviewed — untouched LLM output can't be "confirmed accurate".
  const hasBeenEdited =
    (footerTab === Tab.DraftCaseNotes
      ? meetingDetails.caseNoteEditedAt
      : meetingDetails.actionItemsEditedAt) !== null;

  const isFooterChecked = isApprovalChecked;

  const handleFooterCheckedChange = () => {
    if (!hasBeenEdited) return;
    track("section_review_checkbox_toggled", {
      meetingId,
      tab: footerTab,
      checked: !isApprovalChecked,
    });
    setIsApprovalChecked(!isApprovalChecked);
  };

  const handleConfirmApproval = () => {
    if (approveSection.isPending) return;

    let section: ApprovableSectionKey | null = null;
    if (footerTab === Tab.DraftCaseNotes) section = "caseNote";
    if (footerTab === Tab.ActionItems) section = "actionItems";
    if (!section) return;

    approveSection.setApproval(section, "APPROVED", {
      onSuccess: () => track("section_approved", { meetingId, section }),
    });
  };

  // Only Draft Case Notes and Action Items have an approvable section.
  const shouldShowFooter =
    isApprovableTab &&
    activeSectionApproval !== undefined &&
    (activeSectionApproval.isApproved || isMeetingCreator);

  return {
    footerTab,
    activeSectionApproval,
    isFooterChecked,
    hasBeenEdited,
    handleFooterCheckedChange,
    handleConfirmApproval,
    isConfirmPending: approveSection.isPending,
    shouldShowFooter,
  };
}
