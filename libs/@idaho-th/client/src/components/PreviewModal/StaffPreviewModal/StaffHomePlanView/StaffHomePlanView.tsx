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
import React, { useMemo } from "react";
import toast from "react-hot-toast";

import { ActionButton } from "~@idaho-th/client/components/common/buttons";
import { HOME_PLAN_TYPE } from "~@idaho-th/client/constants/common";
import {
  useHousingApplicationsStore,
  usePreviewModalStore,
} from "~@idaho-th/client/datastores/IdahoTHStoreContext";
import {
  useAcceptProviderAsHomePlan,
  useSetManualAddressHomePlan,
  useStaffHomePlan,
} from "~@idaho-th/client/hooks/housingApplication";
import {
  useCurrentApplicationDetail,
  useStaffApplicationById,
  useStaffApplicationProviders,
} from "~@idaho-th/client/hooks/useApplicationDetail";
import type { HousingProvider } from "~@idaho-th/client/interfaces/common";
import { copyToClipboard } from "~@idaho-th/client/utils/clipboard";
import { extractEligibilityParams } from "~@idaho-th/client/utils/eligibility";
import { generateLabels } from "~@idaho-th/client/utils/labelGenerator";
import {
  APPLICATION_STAGE,
  APPLICATION_SUB_STAGE,
  HomePlanInvestigationResult,
  ReleaseDecision,
} from "~@idaho-th/shared";

import { TAB_IDS } from "../../constants";
import * as PanelStyled from "../../PreviewModal.styles";
import { useCloseApplication } from "../../Sidebar/common";
import type { HomePlanModalState } from "../../types";
import { UpdateReleaseDateModal } from "../../UpdateReleaseDateModal";
import { AcceptAsHomePlanModal } from "../common/AcceptAsHomePlan";
import { StaffClosedBanner } from "../StaffClosedBanner";
import { normalizeParams } from "../utils/prepareEligibleProviders";
import { AddressInputModal } from "./AddressInputModal";
import { ApplicationStageEmptyState } from "./ApplicationStageEmptyState";
import { HomePlanRow } from "./HomePlanRow";
import { ReleaseTasks } from "./ReleaseTasks";
import { SelectProviderModal } from "./SelectProviderModal";
import * as Styled from "./StaffHomePlanView.styles";

const ELIGIBLE_PROVIDER_FILTERS = {
  subStage: [APPLICATION_SUB_STAGE.CONDITIONALLY_APPROVED],
};

export const StaffHomePlanView = observer(function StaffHomePlanView() {
  const store = useHousingApplicationsStore();
  const { currentApplicationId } = store;
  const { formData: form } = useCurrentApplicationDetail() ?? {};

  const { data: currentApplication } = useStaffApplicationById(
    currentApplicationId,
    !!currentApplicationId,
  );
  const isClosed = currentApplication?.stage === APPLICATION_STAGE.CLOSED;
  const isApplicationStage =
    currentApplication?.stage === APPLICATION_STAGE.APPLICATION;
  // A denied release or a rejected plan closes the case, so there are no
  // release tasks left to work.
  const isApprovalsDenied =
    currentApplication?.releaseDecision === ReleaseDecision.DENIED ||
    currentApplication?.homePlanInvestigation ===
      HomePlanInvestigationResult.REJECTED;
  const { openCloseApplicationConfirm, modals: closeApplicationModals } =
    useCloseApplication(currentApplicationId);

  const {
    data: homePlanData,
    isLoading: isHomePlanLoading,
    isError: isHomePlanError,
  } = useStaffHomePlan(currentApplicationId);

  const {
    data: providersData,
    isLoading: isProvidersLoading,
    isError: isProvidersError,
  } = useStaffApplicationProviders(
    currentApplicationId,
    !!currentApplicationId,
    ELIGIBLE_PROVIDER_FILTERS,
  );

  const { mutate: setManualAddress, isPending: isSavingAddress } =
    useSetManualAddressHomePlan();

  const { mutate: acceptProviderAsHomePlan, isPending: isAccepting } =
    useAcceptProviderAsHomePlan();

  const homePlan = homePlanData?.homePlan ?? null;

  // A street-address home plan closes the case outright, so there are no
  // release tasks to track.
  const isManualAddressPlan = homePlan?.type === HOME_PLAN_TYPE.MANUAL_ADDRESS;

  const eligibilityParams = useMemo(
    () => (form ? extractEligibilityParams(form) : null),
    [form],
  );

  const normalizedParams = useMemo(
    () => (eligibilityParams ? normalizeParams(eligibilityParams) : null),
    [eligibilityParams],
  );

  const eligibleProviders = useMemo<HousingProvider[]>(
    () =>
      (providersData?.providers ?? []).map((p) => {
        const labels =
          normalizedParams != null
            ? generateLabels(p.providerLocation, normalizedParams)
            : [];

        return {
          id: p.providerId,
          name: p.providerName,
          providerLocation: p.providerLocation,
          labels,
          isPreferred:
            eligibilityParams?.preferredProviders.includes(p.providerId) ??
            false,
        };
      }),
    [
      eligibilityParams?.preferredProviders,
      normalizedParams,
      providersData?.providers,
    ],
  );

  const isSelectProviderDisabled =
    isProvidersLoading || isProvidersError || eligibleProviders.length === 0;

  // In the store so other tabs (e.g. Approvals) can open these modals.
  const previewModalStore = usePreviewModalStore();
  const modalState = previewModalStore.homePlanModal;
  const setModalState = (modalState: HomePlanModalState) =>
    previewModalStore.setHomePlanModal(modalState);

  const handleSaveAddress = (address: string) => {
    if (!currentApplicationId) {
      toast.error("No active application found.");
      return;
    }
    setManualAddress(
      { applicationId: currentApplicationId, address },
      {
        onSuccess: () => {
          setModalState(null);
          toast("Case closed");
        },
        onError: () => toast.error("Failed to save address."),
      },
    );
  };

  const handleSelectProvider = (provider: HousingProvider) => {
    setModalState({ type: "confirmProvider", provider });
  };

  const handleConfirmProvider = () => {
    if (modalState?.type !== "confirmProvider") return;
    if (!currentApplicationId) {
      toast.error("No active application found.");
      return;
    }
    acceptProviderAsHomePlan(
      {
        applicationId: currentApplicationId,
        providerId: modalState.provider.id,
      },
      {
        onSuccess: () => {
          setModalState(null);
          toast.success("Provider accepted as home plan.");
          previewModalStore.setActiveTab(TAB_IDS.APPROVALS);
        },
        onError: () => toast.error("Failed to accept provider as home plan."),
      },
    );
  };

  const closeModal = () => setModalState(null);

  return (
    <>
      <Styled.PanelRoot>
        <PanelStyled.PanelHeader>
          <PanelStyled.PanelTitle>Home Plan</PanelStyled.PanelTitle>
        </PanelStyled.PanelHeader>

        <Styled.PanelBody>
          {isClosed && <StaffClosedBanner />}

          {isHomePlanError ? (
            <Styled.AddressRow>
              <Styled.AddressRowLeft>
                <Styled.AddressLabel>
                  Failed to load home plan
                </Styled.AddressLabel>
              </Styled.AddressRowLeft>
            </Styled.AddressRow>
          ) : (
            <HomePlanRow
              homePlan={homePlan}
              isLoading={isHomePlanLoading}
              isClosed={isClosed}
              isSelectProviderDisabled={isSelectProviderDisabled}
              onAddAddress={() => setModalState({ type: "addAddress" })}
              onSelectProvider={() => setModalState({ type: "selectProvider" })}
              onCopy={copyToClipboard}
            />
          )}

          {isApplicationStage && <ApplicationStageEmptyState />}

          {!isApplicationStage &&
            !isManualAddressPlan &&
            !isApprovalsDenied && (
              <>
                <Styled.Divider />
                <ReleaseTasks homePlanData={homePlanData} />
              </>
            )}
        </Styled.PanelBody>

        {!isClosed && (
          <PanelStyled.PanelFooter>
            <ActionButton
              variant="primary"
              size="md"
              width="12.25rem"
              style={{ padding: "0 1rem 0 1rem" }}
              onClick={openCloseApplicationConfirm}
            >
              Mark Application Complete
            </ActionButton>
          </PanelStyled.PanelFooter>
        )}
      </Styled.PanelRoot>

      {closeApplicationModals}

      <AddressInputModal
        isOpen={modalState?.type === "addAddress"}
        onClose={closeModal}
        onSave={handleSaveAddress}
        isSaving={isSavingAddress}
      />

      <SelectProviderModal
        isOpen={modalState?.type === "selectProvider"}
        onClose={closeModal}
        onSelectProvider={handleSelectProvider}
        providers={eligibleProviders}
        isLoading={isProvidersLoading}
        isError={isProvidersError}
      />

      <AcceptAsHomePlanModal
        isOpen={modalState?.type === "confirmProvider"}
        onClose={() => setModalState({ type: "selectProvider" })}
        onConfirm={handleConfirmProvider}
        isLoading={isAccepting}
        secondaryBtnText="Go back"
      />

      <UpdateReleaseDateModal
        isOpen={modalState?.type === "updateReleaseDate"}
        onClose={closeModal}
        applicationId={currentApplicationId}
        currentDate={currentApplication?.expectedReleaseDate ?? null}
      />
    </>
  );
});
