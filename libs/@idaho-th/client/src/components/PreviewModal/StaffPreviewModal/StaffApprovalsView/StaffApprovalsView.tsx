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
import React, { useState } from "react";
import toast from "react-hot-toast";

import { AttentionFrame } from "~@idaho-th/client/components/common/AttentionFrame/AttentionFrame";
import {
  useHousingApplicationsStore,
  usePreviewModalStore,
} from "~@idaho-th/client/datastores/IdahoTHStoreContext";
import { useSetApprovalDecision } from "~@idaho-th/client/hooks/housingApplication";
import { useStaffApplicationById } from "~@idaho-th/client/hooks/useApplicationDetail";
import type { ApprovalDecisionInput } from "~@idaho-th/client/interfaces/common";
import { APPLICATION_STAGE, isRider, ReleaseDecision } from "~@idaho-th/shared";

import { TextButton } from "../../../common/buttons";
import { SuccessModal } from "../../../common/SuccessModal";
import type { HousingApplicationForm } from "../../../HousingApplicationForm/types";
import { StatusBadge } from "../../../StatusBadge/StatusBadge";
import { type ApprovalsAction, TAB_IDS } from "../../constants";
import * as PanelStyled from "../../PreviewModal.styles";
import {
  ApprovalsConfirmationModal,
  DecisionGroup,
  resolveApprovalsAction,
} from "../approvals";
import * as ApprovalsStyled from "../approvals/Approvals.styles";
import { StaffClosedBanner } from "../StaffClosedBanner";
import {
  DECISION_COPY,
  HOME_PLAN_INVESTIGATION_HINT,
  HOME_PLAN_INVESTIGATION_OPTIONS,
  PROVIDERS_TAB_LINK_LABEL,
  RELEASE_DECISION_EDITABLE_STAGES,
  RELEASE_DECISION_OPTIONS,
  RELEASE_DECISION_SAVED_MODAL,
  RIDER_APPROVALS_HINT,
} from "./StaffApprovalsView.constants";
import * as Styled from "./StaffApprovalsView.styles";

/**
 * The release decision and the home plan investigation, for every cohort. The
 * only cohort difference is the order: a Rider's investigation usually comes
 * before the court hearing, so it is shown first.
 */
export const StaffApprovalsView = observer(function StaffApprovalsView() {
  const { currentApplicationId } = useHousingApplicationsStore();
  const { data: application } = useStaffApplicationById(
    currentApplicationId,
    !!currentApplicationId,
  );
  const {
    mutate: setApprovalDecision,
    isPending,
    variables: savingInput,
  } = useSetApprovalDecision();
  const previewModalStore = usePreviewModalStore();

  // A decision that closes or advances the case waits here for confirmation.
  const [pendingSave, setPendingSave] = useState<{
    input: ApprovalDecisionInput;
    action: ApprovalsAction;
  } | null>(null);

  const [showHomePlanPrompt, setShowHomePlanPrompt] = useState(false);

  if (application == null) return null;

  const { stage, releaseDecision, homePlanInvestigation } = application;
  const hasHomePlan = application.homePlan != null;
  const isApprovalsStage = stage === APPLICATION_STAGE.APPROVALS;
  const isLocked =
    stage === APPLICATION_STAGE.RELEASE || stage === APPLICATION_STAGE.CLOSED;
  const canSetInvestigation = isApprovalsStage && hasHomePlan;
  const isRiderCase = isRider(
    (application.formData as HousingApplicationForm).legalCurrentStatus,
  );
  // A Rider's approvals open together, in Approvals with a home plan. A termer
  // can record the release decision first.
  const canSetReleaseDecision = isRiderCase
    ? canSetInvestigation
    : RELEASE_DECISION_EDITABLE_STAGES.has(stage);

  const openProvidersTab = () =>
    previewModalStore.setActiveTab(TAB_IDS.PROVIDERS);
  const homePlanHint = (prefix: string) => (
    <>
      {prefix}{" "}
      <TextButton type="button" onClick={openProvidersTab}>
        {PROVIDERS_TAB_LINK_LABEL}
      </TextButton>
      .
    </>
  );

  // The server's stage, not the client's prediction, decides the navigation:
  // a stale copy of the other decision can predict the wrong outcome.
  const save = (input: ApprovalDecisionInput) =>
    setApprovalDecision(input, {
      onSuccess: ({ stage: savedStage }) => {
        setPendingSave(null);
        const promptsHomePlan =
          input.type === "RELEASE_DECISION" &&
          !isRiderCase &&
          !hasHomePlan &&
          input.value !== ReleaseDecision.DENIED;
        if (promptsHomePlan) {
          setShowHomePlanPrompt(true);
        } else {
          toast(DECISION_COPY[input.type].saved);
        }
        if (savedStage === APPLICATION_STAGE.RELEASE) {
          previewModalStore.setActiveTab(TAB_IDS.HOME_PLAN);
          previewModalStore.setHomePlanModal({ type: "updateReleaseDate" });
        }
      },
      onError: () => toast.error(DECISION_COPY[input.type].failed),
    });

  // Merged over the persisted value of the other decision, so the modal only
  // opens when this save would close or advance the case.
  const handleSave = (input: ApprovalDecisionInput) => {
    const action = resolveApprovalsAction({
      releaseDecision,
      homePlanInvestigation,
      hasHomePlan,
      ...(input.type === "RELEASE_DECISION"
        ? { releaseDecision: input.value }
        : { homePlanInvestigation: input.value }),
    });

    if (action == null) {
      save(input);
      return;
    }

    setPendingSave({ input, action });
  };

  const isSaving = (type: ApprovalDecisionInput["type"]) =>
    isPending && savingInput?.type === type;

  const releaseGroup = (
    <DecisionGroup
      key="release"
      title={DECISION_COPY.RELEASE_DECISION.title}
      name="releaseDecision"
      options={RELEASE_DECISION_OPTIONS}
      persisted={releaseDecision}
      editable={canSetReleaseDecision}
      isSaving={isPending}
      isSavingThisGroup={isSaving("RELEASE_DECISION")}
      onSave={(value) =>
        handleSave({
          type: "RELEASE_DECISION",
          applicationId: application.id,
          value,
        })
      }
    />
  );

  const investigationGroup = (
    <DecisionGroup
      key="investigation"
      title={DECISION_COPY.HOME_PLAN_INVESTIGATION.title}
      name="homePlanInvestigation"
      options={HOME_PLAN_INVESTIGATION_OPTIONS}
      persisted={homePlanInvestigation}
      editable={canSetInvestigation}
      hint={
        canSetInvestigation || isRiderCase
          ? undefined
          : homePlanHint(HOME_PLAN_INVESTIGATION_HINT)
      }
      isSaving={isPending}
      isSavingThisGroup={isSaving("HOME_PLAN_INVESTIGATION")}
      onSave={(value) =>
        handleSave({
          type: "HOME_PLAN_INVESTIGATION",
          applicationId: application.id,
          value,
        })
      }
    />
  );

  // Locked: each decision reads as a result, not a disabled form.
  const releaseSummary = (
    <ApprovalsStyled.ApprovalsSummaryRow key="release">
      <ApprovalsStyled.SectionTitle>
        {DECISION_COPY.RELEASE_DECISION.title}
      </ApprovalsStyled.SectionTitle>
      {releaseDecision ? <StatusBadge status={releaseDecision} /> : "--"}
    </ApprovalsStyled.ApprovalsSummaryRow>
  );

  const investigationSummary = (
    <ApprovalsStyled.ApprovalsSummaryRow key="investigation">
      <ApprovalsStyled.SectionTitle>
        {DECISION_COPY.HOME_PLAN_INVESTIGATION.title}
      </ApprovalsStyled.SectionTitle>
      {homePlanInvestigation ? (
        <StatusBadge status={homePlanInvestigation} />
      ) : (
        "--"
      )}
    </ApprovalsStyled.ApprovalsSummaryRow>
  );

  const [first, second] = isLocked
    ? [releaseSummary, investigationSummary]
    : [releaseGroup, investigationGroup];
  const ordered = isRiderCase ? [second, first] : [first, second];

  return (
    <>
      <Styled.PanelRoot>
        <PanelStyled.PanelHeader>
          <PanelStyled.PanelTitle>Approvals</PanelStyled.PanelTitle>
        </PanelStyled.PanelHeader>

        <Styled.PanelBody>
          {stage === APPLICATION_STAGE.CLOSED && <StaffClosedBanner />}

          {isRiderCase && !isLocked && !hasHomePlan && (
            <ApprovalsStyled.DecisionHint>
              {homePlanHint(RIDER_APPROVALS_HINT)}
            </ApprovalsStyled.DecisionHint>
          )}

          {isLocked ? (
            <ApprovalsStyled.ApprovalsSummary>
              {ordered}
            </ApprovalsStyled.ApprovalsSummary>
          ) : (
            <AttentionFrame active hideFrame={!isApprovalsStage}>
              <ApprovalsStyled.ApprovalsSection>
                {ordered[0]}
                <ApprovalsStyled.Divider />
                {ordered[1]}
              </ApprovalsStyled.ApprovalsSection>
            </AttentionFrame>
          )}
        </Styled.PanelBody>
      </Styled.PanelRoot>

      <ApprovalsConfirmationModal
        isOpen={pendingSave != null}
        action={pendingSave?.action ?? null}
        onClose={() => setPendingSave(null)}
        onConfirm={() => pendingSave != null && save(pendingSave.input)}
        isLoading={isPending}
      />

      <SuccessModal
        isOpen={showHomePlanPrompt}
        onClose={() => setShowHomePlanPrompt(false)}
        heading={RELEASE_DECISION_SAVED_MODAL.heading}
        subheading={RELEASE_DECISION_SAVED_MODAL.subheading}
        action={{
          label: RELEASE_DECISION_SAVED_MODAL.action,
          onClick: () => {
            setShowHomePlanPrompt(false);
            openProvidersTab();
          },
        }}
      />
    </>
  );
});
