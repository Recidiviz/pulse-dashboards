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
import { ReactNode, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  TouchableOpacity,
  View,
} from "react-native";
import { TrashIcon } from "react-native-heroicons/outline";
import CheckIcon from "react-native-heroicons/solid/CheckIcon";
import PencilIcon from "react-native-heroicons/solid/PencilIcon";
import { SvgProps } from "react-native-svg";

import {
  assigneeToConfigLabel,
  useCurrentAgencyConfig,
} from "~@meetings/app/entities/agency-config";
import {
  getFlaggedSections,
  MeetingDetails,
  useCompleteActionItem,
} from "~@meetings/app/entities/meeting";
import {
  type AnalyticsEventName,
  useAnalytics,
} from "~@meetings/app/shared/analytics";
import { PersonType, trpc } from "~@meetings/app/shared/api";
import { extractError } from "~@meetings/app/shared/lib/errors";
import { useIsMobileWidth } from "~@meetings/app/shared/lib/platform";
import { getTextEditStats } from "~@meetings/app/shared/lib/textEditStats";
import useIsOnline from "~@meetings/app/shared/lib/useIsOnline";
import { Button } from "~@meetings/app/shared/ui/Button";
import { Checkbox } from "~@meetings/app/shared/ui/Checkbox";
import { EditableTypography } from "~@meetings/app/shared/ui/EditableTypography";
import { FadeContainer } from "~@meetings/app/shared/ui/FadeContainer";
import { HorizontalDivider } from "~@meetings/app/shared/ui/HorizontalDivider";
import Modal from "~@meetings/app/shared/ui/Modal";
import { useSnackbar } from "~@meetings/app/shared/ui/Snackbar";
import { Tooltip } from "~@meetings/app/shared/ui/Tooltip";
import { Typography } from "~@meetings/app/shared/ui/Typography";

import { AiGeneratedIndicator } from "./AiGeneratedIndicator";
import { FlaggedOutputBanner } from "./FlaggedOutputBanner";

const DeleteIcon = ({ className }: SvgProps) => (
  <TrashIcon className={clsx("size-5 !fill-none", className)} />
);

function actionItemErrorMessage(fallback: string, error: unknown): string {
  const message = extractError(error);
  return message ? `${fallback}: ${message}` : fallback;
}

type ActionItems = MeetingDetails["meetingActionItems"];

type ActionItemsTabProps = {
  meetingDetails: MeetingDetails;
  outputVote?: ReactNode;
  meetingId: string;
  personType: PersonType;
};

export const ActionItemsTab = ({
  meetingDetails,
  outputVote,
  meetingId,
  personType,
}: ActionItemsTabProps) => {
  const items = meetingDetails.meetingActionItems;
  const isFlaggedBannerShown =
    getFlaggedSections(meetingDetails).actionItems.isBannerShown;
  const utils = trpc.useUtils();
  const { showSnackbar } = useSnackbar();
  const isMobile = useIsMobileWidth();
  const [isMobileEditMode, setIsMobileEditMode] = useState(false);
  const [pendingAssignee, setPendingAssignee] = useState<string | null>(null);
  const [newlyCreatedActionItemId, setNewlyCreatedActionItemId] = useState<
    string | null
  >(null);
  const agencyConfig = useCurrentAgencyConfig();
  const { isOnline } = useIsOnline();
  const { track } = useAnalytics();

  const createActionItem = trpc.v1.meeting.createActionItem.useMutation({
    onSuccess: (data) => {
      setNewlyCreatedActionItemId(data.id);
    },
    onError: (error) => {
      setPendingAssignee(null);
      showSnackbar(
        actionItemErrorMessage("Failed to create action item", error),
      );
    },
    onSettled: () => {
      utils.v1.meeting.getDetails.invalidate({ meetingId });
    },
  });

  const itemsByOwner = items?.reduce(
    (acc, item) => {
      if (!acc[item.assignee]) {
        acc[item.assignee] = [];
      }
      acc[item.assignee].push(item);
      return acc;
    },
    {} as Record<string, ActionItems>,
  );

  // The placeholder/loading row stays up until the newly created item
  // actually shows up in `items` (i.e. the post-mutation refetch has landed).
  useEffect(() => {
    if (
      pendingAssignee &&
      newlyCreatedActionItemId &&
      items?.some((item) => item.id === newlyCreatedActionItemId)
    ) {
      setPendingAssignee(null);
    }
  }, [items, pendingAssignee, newlyCreatedActionItemId]);

  const handleAddActionItem = (assignee: string) => {
    setPendingAssignee(assignee);
    createActionItem.mutate(
      { meetingId, task: "", assignee },
      { onSuccess: () => track("action_item_added", { meetingId, assignee }) },
    );
  };

  if (!items || items.filter((item) => !item.deleted).length === 0) {
    return (
      <View className="flex-1 pb-4">
        <View className="mb-3 flex flex-col">
          <Typography variant="heading-4">Action Items</Typography>
          <Typography variant="body-s-regular" className="mt-1">
            No action items were generated for this meeting
          </Typography>
        </View>
      </View>
    );
  }

  const isMobileReviewMode = isMobile && !isMobileEditMode;

  return (
    <View className="flex-1 pb-4">
      <View className="mb-3 flex-row items-center justify-between">
        <View className="flex flex-col">
          <View className="flex-row items-center gap-1.5">
            <Typography variant="heading-4">
              {isMobileEditMode ? "Edit Action Items" : "Action Items"}
            </Typography>
            <AiGeneratedIndicator />
          </View>
          {!isMobileReviewMode && (
            <Typography variant="body-s-regular" className="mt-1">
              Click on an item's text to make edits
            </Typography>
          )}
        </View>
        {isMobile && (
          <Button
            variant="secondary"
            icon={{ icon: isMobileEditMode ? CheckIcon : PencilIcon }}
            onPress={() => {
              track("action_items_edit_mode_toggled", {
                meetingId,
                enabled: !isMobileEditMode,
              });
              setIsMobileEditMode(!isMobileEditMode);
            }}
          >
            {isMobileEditMode ? "Done" : "Edit"}
          </Button>
        )}
      </View>
      <FadeContainer isVisible={isFlaggedBannerShown}>
        <View className="mb-4">
          <FlaggedOutputBanner
            section="actionItems"
            staffEmail={meetingDetails.staffEmail}
            editedAt={meetingDetails.actionItemsEditedAt}
          />
        </View>
      </FadeContainer>
      <View>
        {Object.values(itemsByOwner ?? {}).map((ownerItems, idx) => {
          const assignee = ownerItems[0].assignee;
          const isCreatingHere = pendingAssignee === assignee;

          return (
            <View key={assignee} className="mb-4">
              <Typography variant="body-m-medium" className="mb-4">
                {assigneeToConfigLabel(agencyConfig, assignee, personType)}
              </Typography>
              {ownerItems.map((item, itemIdx) => (
                <ActionItemRow
                  key={item.id}
                  actionItem={item}
                  meetingId={meetingId}
                  idx={itemIdx}
                  autoEdit={item.id === newlyCreatedActionItemId}
                  disableEditing={pendingAssignee !== null}
                  isMobile={isMobile}
                  isMobileEditMode={isMobileEditMode}
                />
              ))}
              {isCreatingHere && (
                <>
                  {ownerItems.length > 0 && (
                    <HorizontalDivider className="my-3" />
                  )}
                  <View className="flex-row items-center gap-2">
                    <ActivityIndicator size="small" />
                    <Typography variant="body-s-regular">
                      Adding action item…
                    </Typography>
                  </View>
                </>
              )}
              {!isMobileReviewMode && (
                <Button
                  className="mt-4 self-start"
                  variant="secondary"
                  disabled={pendingAssignee !== null || !isOnline}
                  loading={isCreatingHere}
                  onPress={() => handleAddActionItem(assignee)}
                >
                  Add action item
                </Button>
              )}
            </View>
          );
        })}
      </View>
      {outputVote}
    </View>
  );
};

function SourceLabel() {
  const style = Platform.select({
    android: { transform: "translateY(5px)" },
    ios: { transform: "translateY(14px)" },
  });

  return (
    <View
      className="relative rounded-lg bg-secondary px-1.5 py-0.5"
      style={style}
    >
      <Typography className="border-b-2 border-dotted border-secondary text-sm text-secondary">
        Source
      </Typography>
    </View>
  );
}

function SourceTooltip({ quotes }: { quotes: string[] }) {
  return (
    <Tooltip
      content={
        <ScrollView className="max-h-[240px]">
          <View className="gap-2">
            {quotes.map((quote, i) => (
              <Typography
                key={`${quote}-${i}`}
                className="text-sm text-on-brand"
              >
                "{quote}"
              </Typography>
            ))}
          </View>
        </ScrollView>
      }
    >
      <SourceLabel />
    </Tooltip>
  );
}

function ActionItemRow({
  actionItem,
  meetingId,
  idx,
  autoEdit = false,
  disableEditing = false,
  isMobile = false,
  isMobileEditMode = false,
}: {
  actionItem: ActionItems[number];
  meetingId: string;
  idx: number;
  autoEdit?: boolean;
  disableEditing?: boolean;
  isMobile?: boolean;
  isMobileEditMode?: boolean;
}) {
  const [showDeletionModal, setShowDeletionModal] = useState(false);
  const utils = trpc.useUtils();
  const taskText = actionItem.editedTask ?? actionItem.generatedTask;
  const [isDeleting, setIsDeleting] = useState(false);
  const { showSnackbar } = useSnackbar();
  const isMobileReviewMode = isMobile && !isMobileEditMode;
  const { isOnline } = useIsOnline();
  const { track } = useAnalytics();

  const toggleCompletion = useCompleteActionItem(meetingId);

  const trackActionItemEvent = (
    event: AnalyticsEventName,
    metadata?: Record<string, unknown>,
  ) =>
    track(event, {
      meetingId,
      actionItemId: actionItem.id,
      // Items added by the user start with an empty generated task.
      isAiGenerated: actionItem.generatedTask !== "",
      ...metadata,
    });

  const handleToggleCompletion = () => {
    toggleCompletion.mutate(
      { actionItemId: actionItem.id },
      {
        onSuccess: (data) =>
          trackActionItemEvent("action_item_completion_toggled", {
            completed: data.completed,
          }),
      },
    );
  };

  const handleEditComplete = (task: string) => {
    const editStats = getTextEditStats(taskText, task);
    updateActionItem.mutate(
      { actionItemId: actionItem.id, task },
      {
        onSuccess: () => trackActionItemEvent("action_item_edited", editStats),
      },
    );
  };

  const updateActionItem = trpc.v1.meeting.updateActionItem.useMutation({
    onMutate: async ({ actionItemId, task }) => {
      await utils.v1.meeting.getDetails.cancel({ meetingId });
      const previousData = utils.v1.meeting.getDetails.getData({ meetingId });
      // Do an optimistic update here so the edited item appears before the server
      // confirms it. Aids on slow connections
      utils.v1.meeting.getDetails.setData({ meetingId }, (old) =>
        old
          ? {
              ...old,
              actionItemsEditedAt: new Date(),
              meetingActionItems: old.meetingActionItems.map((item) =>
                item.id === actionItemId ? { ...item, editedTask: task } : item,
              ),
            }
          : old,
      );
      return { previousData };
    },
    onSuccess: () => {
      showSnackbar("Action item updated");
    },
    onError: (error, _vars, context) => {
      // If there was an error, roll back the optimistic update
      if (context?.previousData) {
        utils.v1.meeting.getDetails.setData(
          { meetingId },
          context.previousData,
        );
      }
      showSnackbar(
        actionItemErrorMessage("Failed to update action item", error),
      );
    },
    onSettled: () => {
      utils.v1.meeting.getDetails.invalidate({ meetingId });
    },
  });

  const softDeleteActionItem = trpc.v1.meeting.deleteActionItem.useMutation({
    onSuccess: () => {
      showSnackbar("Action item deleted");
    },
    onError: (error) => {
      showSnackbar(
        actionItemErrorMessage("Failed to delete action item", error),
      );
    },
    onSettled: () => {
      utils.v1.meeting.getDetails.invalidate({ meetingId });
      setShowDeletionModal(false);
      setIsDeleting(false);
    },
  });

  const onDeleteConfirmed = () => {
    setIsDeleting(true);
    softDeleteActionItem.mutate(
      { actionItemId: actionItem.id },
      { onSuccess: () => trackActionItemEvent("action_item_deleted") },
    );
  };

  const deletionConfirmationDialog = (
    <Modal
      visible={showDeletionModal}
      transparent
      onClickOutside={() => setShowDeletionModal(false)}
    >
      <View className="flex flex-col items-center gap-4 p-6">
        <Modal.Title>Delete action item?</Modal.Title>
        <Modal.Body>
          Are you sure you want to delete this action item? This action cannot
          be undone.
        </Modal.Body>
        <Modal.Actions>
          <Button
            variant="destructive"
            disabled={isDeleting}
            loading={isDeleting}
            onPress={onDeleteConfirmed}
          >
            Remove Action Item
          </Button>
          <Button
            variant="secondary"
            onPress={() => {
              setShowDeletionModal(false);
            }}
            disabled={isDeleting}
          >
            Cancel
          </Button>
        </Modal.Actions>
      </View>
    </Modal>
  );

  const isEditableNow = !disableEditing && !isMobileReviewMode;

  return (
    <>
      {deletionConfirmationDialog}
      <View className="flex flex-col">
        {idx > 0 && <HorizontalDivider className="my-3" />}
        <TouchableOpacity
          activeOpacity={isMobileReviewMode ? undefined : 1}
          disabled={!isMobileReviewMode}
          onPress={isMobileReviewMode ? handleToggleCompletion : undefined}
          className="flex-row items-start gap-2"
        >
          <Checkbox
            checked={actionItem.completed}
            onCheckedChange={handleToggleCompletion}
            disabled={(isMobile && isMobileEditMode) || !isOnline}
            className="mt-0.5"
          />
          <View className="flex-1 flex-row flex-wrap items-baseline gap-x-1.5">
            <EditableTypography
              variant="body-m-regular"
              value={taskText}
              onEditComplete={handleEditComplete}
              className={clsx(
                "flex-1",
                actionItem.completed && "text-tertiary",
              )}
              editingClassName="bg-warning-light"
              placeholder="New action item"
              defaultEditing={autoEdit}
              disabled={!isEditableNow || !isOnline}
            />
            {actionItem.evidenceQuotes.length > 0 &&
              !(isMobile && isMobileEditMode) && (
                <SourceTooltip quotes={actionItem.evidenceQuotes} />
              )}
          </View>
          {!isMobileReviewMode && (
            <Button
              variant="ghost"
              shape="circle"
              className="-mx-2 -mb-2 -mt-1.5"
              icon={{
                icon: DeleteIcon,
                className: "!stroke-attention",
                hoverClassName: "!stroke-attention-icon-hover",
              }}
              onPress={() => setShowDeletionModal(true)}
              disabled={!isOnline}
            />
          )}
        </TouchableOpacity>
      </View>
    </>
  );
}
