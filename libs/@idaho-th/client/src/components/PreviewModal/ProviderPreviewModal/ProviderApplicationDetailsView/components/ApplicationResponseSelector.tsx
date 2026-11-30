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

import { observer } from "mobx-react-lite";
import React, { useEffect, useState } from "react";

import { formatResponseTimestamp } from "~@idaho-th/client/utils/date";
import { toastSuccess } from "~@idaho-th/client/utils/toasts";
import {
  APPLICATION_STAGE,
  APPLICATION_SUB_STAGE,
  PROVIDER_RESPONSE_STATUS_MESSAGE,
  PROVIDER_RESPONSE_TYPE,
  type ProviderResponseType,
} from "~@idaho-th/shared";

import {
  useHousingApplicationsStore,
  usePreviewModalStore,
} from "../../../../../datastores/IdahoTHStoreContext";
import {
  useProviderHomePlan,
  useSubmitProviderResponse,
} from "../../../../../hooks/housingApplication";
import { useProviderApplicationById } from "../../../../../hooks/useApplicationDetail";
import { BodyS1 } from "../../../../../styles";
import CheckIcon from "../../../../assets/check.svg?react";
import MessageIcon from "../../../../assets/message.svg?react";
import XSolidIcon from "../../../../assets/x-solid.svg?react";
import { ActionButton } from "../../../../common/buttons";
import { ConfirmationModal } from "../../../../ConfirmationModal";
import { COMPOSER_INTENT } from "../../../MessagesView";
import {
  getSubmittedStatus,
  HOME_PLAN_REVOKABLE_STAGES,
  LOCKED_SUB_STAGES,
  PROVIDER_APPLICATION_SUB_STAGE,
  RESPONSES_WITH_CHANGE_SUB_STAGES,
  SUB_STAGE_TO_RESPONSE_TYPE,
  SUBMITTED_RESPONSE_SUB_STAGES,
} from "../constants";
import * as Styled from "./ApplicationResponseSelector.styles";

type ActiveModal = "conditionallyApprove" | null;

export const ApplicationResponseSelector: React.FC = observer(
  function ApplicationResponseSelector() {
    const store = useHousingApplicationsStore();
    const previewModalStore = usePreviewModalStore();
    const { currentApplicationId: applicationId } = store;
    const { data: currentApplication } = useProviderApplicationById(
      applicationId,
      false,
    );
    const currentStage = currentApplication?.stage;
    const currentSubStage = currentApplication?.subStage as string | undefined;
    const isClosed = currentStage === APPLICATION_STAGE.CLOSED;

    const submitMutation = useSubmitProviderResponse();

    const [activeModal, setActiveModal] = useState<ActiveModal>(null);
    const [isEditing, setIsEditing] = useState(false);
    const [editingFromResponse, setEditingFromResponse] =
      useState<ProviderResponseType | null>(null);

    const hasSubmittedResponse =
      !isEditing &&
      currentSubStage != null &&
      (SUBMITTED_RESPONSE_SUB_STAGES.has(currentSubStage) || isClosed);

    const openInfoRequest = currentApplication?.openInfoRequest ?? null;

    const isSelectedAsHomePlan =
      currentSubStage === PROVIDER_APPLICATION_SUB_STAGE.SELECTED;
    const homePlanQuery = useProviderHomePlan(applicationId, !!applicationId);
    const homePlanUpdatedAt = homePlanQuery.data?.homePlan?.updatedAt ?? null;

    useEffect(() => {
      setActiveModal(null);
      setIsEditing(false);
      setEditingFromResponse(null);
    }, [applicationId]);

    const isSubmitting = submitMutation.isPending;
    // One open request at a time: while it is open, it is edited, not re-sent.
    const canEditInfoRequest = openInfoRequest?.canEdit ?? false;

    const closeActiveModal = () => {
      if (isSubmitting) return;
      setActiveModal(null);
    };

    // Request Info, Decline and Revoke are sent from the Messages composer.
    const submitResponse = (
      response: typeof PROVIDER_RESPONSE_TYPE.CONDITIONALLY_APPROVE,
    ) => {
      if (!applicationId) return;

      const onSuccess = () => {
        setActiveModal(null);
        setIsEditing(false);
        setEditingFromResponse(null);

        toastSuccess(PROVIDER_RESPONSE_STATUS_MESSAGE[response]);
      };

      submitMutation.mutate({ applicationId, response }, { onSuccess });
    };

    const handleEdit = () => {
      const responseType = currentSubStage
        ? SUB_STAGE_TO_RESPONSE_TYPE[currentSubStage] ?? null
        : null;

      setEditingFromResponse(responseType);
      setIsEditing(true);
    };

    const isRevokableHomePlan =
      isSelectedAsHomePlan &&
      currentStage != null &&
      HOME_PLAN_REVOKABLE_STAGES.has(currentStage);

    const showRevokeButton =
      !isClosed &&
      hasSubmittedResponse &&
      (currentSubStage ===
        PROVIDER_APPLICATION_SUB_STAGE.CONDITIONALLY_APPROVED ||
        isRevokableHomePlan);

    const showChangeButton =
      !isClosed &&
      hasSubmittedResponse &&
      currentSubStage != null &&
      RESPONSES_WITH_CHANGE_SUB_STAGES.has(currentSubStage) &&
      !LOCKED_SUB_STAGES.has(currentSubStage);

    if (hasSubmittedResponse) {
      const status = getSubmittedStatus(
        currentSubStage,
        currentApplication?.closedOutcome,
        isClosed,
      );

      let submittedAt: Date | null | undefined =
        currentApplication?.updatedAt ?? null;

      if (currentSubStage === APPLICATION_SUB_STAGE.INFO_NEEDED) {
        submittedAt = openInfoRequest?.createdAt ?? submittedAt;
      } else if (isSelectedAsHomePlan) {
        submittedAt = homePlanUpdatedAt ?? submittedAt;
      }

      return (
        <Styled.SubmittedResponseContainer $compact={status?.compact}>
          <Styled.SubmittedStatusRow>
            <Styled.SubmittedStatusInfo>
              <Styled.SubmittedStatusBadge
                $variant={status?.variant ?? "success"}
                $centered={status?.centered}
              >
                <Styled.SubmittedStatusBadgeText>
                  <BodyS1>{status?.badge}</BodyS1>
                </Styled.SubmittedStatusBadgeText>
              </Styled.SubmittedStatusBadge>
            </Styled.SubmittedStatusInfo>
            {submittedAt && (
              <Styled.SubmittedTimestamp>
                <BodyS1>{formatResponseTimestamp(submittedAt)}</BodyS1>
              </Styled.SubmittedTimestamp>
            )}
          </Styled.SubmittedStatusRow>
          {currentSubStage === APPLICATION_SUB_STAGE.INFO_NEEDED &&
            openInfoRequest && (
              <Styled.ResponseMessageField>
                <Styled.SubmittedMessageDisplay>
                  {openInfoRequest.body}
                </Styled.SubmittedMessageDisplay>
              </Styled.ResponseMessageField>
            )}
          {status?.footnote && (
            <Styled.SubmittedFootnote>
              <BodyS1>{status.footnote}</BodyS1>
            </Styled.SubmittedFootnote>
          )}
          {showRevokeButton && (
            <ActionButton
              variant="destructive"
              size="md"
              onClick={() =>
                previewModalStore.openMessages(
                  isSelectedAsHomePlan
                    ? COMPOSER_INTENT.REVOKE_HOME_PLAN
                    : COMPOSER_INTENT.REVOKE,
                )
              }
            >
              Revoke conditional approval
            </ActionButton>
          )}
          {showChangeButton && (
            <ActionButton size="md" onClick={handleEdit}>
              {currentSubStage === APPLICATION_SUB_STAGE.INFO_NEEDED
                ? "Edit request"
                : "Edit response"}
            </ActionButton>
          )}
        </Styled.SubmittedResponseContainer>
      );
    }

    if (
      !applicationId ||
      isClosed ||
      isSelectedAsHomePlan ||
      currentStage !== APPLICATION_STAGE.APPLICATION
    ) {
      return null;
    }

    return (
      <>
        <Styled.PendingResponseContainer>
          <Styled.ResponseActionsRow
            role="group"
            aria-label="Application response"
          >
            <ActionButton
              size="md"
              fullWidth
              startIcon={<CheckIcon />}
              disabled={
                isSubmitting ||
                editingFromResponse ===
                  PROVIDER_RESPONSE_TYPE.CONDITIONALLY_APPROVE
              }
              onClick={() => setActiveModal("conditionallyApprove")}
            >
              Conditionally Approve
            </ActionButton>
            <ActionButton
              variant="warning"
              size="md"
              fullWidth
              startIcon={<MessageIcon />}
              disabled={isSubmitting}
              onClick={() =>
                previewModalStore.openMessages(
                  canEditInfoRequest
                    ? COMPOSER_INTENT.EDIT_INFO_REQUEST
                    : COMPOSER_INTENT.REQUEST_INFO,
                )
              }
            >
              {canEditInfoRequest ? "Edit info request" : "Request Info"}
            </ActionButton>
            <ActionButton
              variant="destructive"
              size="md"
              startIcon={<XSolidIcon />}
              disabled={isSubmitting}
              onClick={() =>
                previewModalStore.openMessages(COMPOSER_INTENT.DECLINE)
              }
            >
              Decline
            </ActionButton>
          </Styled.ResponseActionsRow>
        </Styled.PendingResponseContainer>

        <ConfirmationModal
          isOpen={activeModal === "conditionallyApprove"}
          onClose={closeActiveModal}
          onConfirm={() =>
            submitResponse(PROVIDER_RESPONSE_TYPE.CONDITIONALLY_APPROVE)
          }
          heading="Conditionally Approve application?"
          subheading="The Application will be marked as Conditionally Approved. You can update this decision later if needed."
          primaryBtnText="Conditionally Approve"
          secondaryBtnText="Go back"
          isLoading={isSubmitting}
        />
      </>
    );
  },
);
