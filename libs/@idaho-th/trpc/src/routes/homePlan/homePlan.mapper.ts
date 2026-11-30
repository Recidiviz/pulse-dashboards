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

import {
  ApplicationStage,
  TaskCompletedByRole,
} from "~@idaho-th/prisma/client";
import {
  type ApprovalsOutcome,
  deriveApprovalsOutcome,
  HomePlanApprovalsBadge,
  ORDERED_RELEASE_TASK_TYPES,
} from "~@idaho-th/shared";
import {
  toHousingProviderContact,
  withLocationContactPhone,
} from "~@idaho-th/trpc/routes/housing-common/housingProviderContact";

import { HOME_PLAN_EMPTY_TAB_MESSAGE } from "./homePlan.helpers";
import type {
  GetHomePlanResult,
  HomePlanApprovalsView,
  HomePlanPermissions,
  HomePlanRow,
  HomePlanView,
  StaffApplicationStageRow,
} from "./homePlan.types";

// Providers learn the outcome, never the CM's individual decisions. A denied
// release is a private close reason, so it reads as a rejected plan.
const APPROVALS_OUTCOME_BADGE: Record<
  ApprovalsOutcome["type"],
  HomePlanApprovalsBadge
> = {
  CLOSE: HomePlanApprovalsBadge.HOUSING_PLAN_REJECTED,
  ADVANCE: HomePlanApprovalsBadge.HOUSING_PLAN_APPROVED,
  // Historical cases with a decision missing never recorded an approval.
  WAIT: HomePlanApprovalsBadge.PENDING,
};

function mapProviderApprovalsView(
  staffApplication: StaffApplicationStageRow,
): HomePlanApprovalsView {
  const { stage, releaseDecision, homePlanInvestigation, approvalsAt } =
    staffApplication;

  if (stage === ApplicationStage.APPROVALS && approvalsAt == null) {
    return { badge: HomePlanApprovalsBadge.PENDING };
  }

  // A provider only sees a plan that exists.
  const outcome = deriveApprovalsOutcome({
    releaseDecision,
    homePlanInvestigation,
    hasHomePlan: true,
  });
  return { badge: APPROVALS_OUTCOME_BADGE[outcome.type] };
}

function mapHomePlanView(
  homePlan: HomePlanRow,
  audience: TaskCompletedByRole,
): HomePlanView {
  return {
    type: homePlan.type,
    address: homePlan.address,
    provider: homePlan.selectedProvider
      ? {
          providerId: homePlan.selectedProvider.id,
          name: homePlan.selectedProvider.name,
          // Staff only: the selected organization need not be the viewing
          // provider's own, so its contact person is not theirs to see.
          contact:
            audience === TaskCompletedByRole.STAFF
              ? withLocationContactPhone(
                  toHousingProviderContact(homePlan.selectedProvider),
                  homePlan.selectedProviderApplication?.providerLocation
                    ?.contactPhone ?? null,
                )
              : null,
          status: "ACCEPTED_AS_HOME_PLAN",
        }
      : null,
    createdAt: homePlan.createdAt,
    updatedAt: homePlan.updatedAt,
  };
}

function mapReleaseTasks(
  stage: ApplicationStage,
  homePlan: HomePlanRow,
  viewerRole: TaskCompletedByRole,
) {
  const otherPartyRole =
    viewerRole === TaskCompletedByRole.STAFF
      ? TaskCompletedByRole.PROVIDER
      : TaskCompletedByRole.STAFF;

  const tasksByType = new Map(
    homePlan.releaseTasks.map((task) => [task.taskType, task]),
  );
  const tasks = ORDERED_RELEASE_TASK_TYPES.map((taskType) => {
    const task = tasksByType.get(taskType);
    const completed = task?.completed ?? false;

    return {
      taskType,
      completed,
      completedAt: task?.completedAt ?? null,
      completedByRole: task?.completedByRole ?? null,
      updatedByOtherParty:
        completed && task?.completedByRole === otherPartyRole,
      note: task?.note ?? null,
      date: task?.date ?? null,
    };
  });

  return {
    active: stage === ApplicationStage.RELEASE,
    completedCount: tasks.filter((task) => task.completed).length,
    totalCount: ORDERED_RELEASE_TASK_TYPES.length,
    tasks,
  };
}

function buildStaffPermissions(
  stage: ApplicationStage,
  homePlan: HomePlanRow | null,
  sentToProvidersAt: Date | null,
): HomePlanPermissions {
  if (homePlan == null) {
    return {
      canSetHomePlan:
        stage !== ApplicationStage.CLOSED && sentToProvidersAt != null,
      canToggleReleaseTasks: false,
      isSelectedProvider: false,
    };
  }

  return {
    canSetHomePlan: false,
    canToggleReleaseTasks: stage === ApplicationStage.RELEASE,
    isSelectedProvider: false,
  };
}

function buildProviderPermissions(
  stage: ApplicationStage,
): HomePlanPermissions {
  return {
    canSetHomePlan: false,
    canToggleReleaseTasks: stage === ApplicationStage.RELEASE,
    isSelectedProvider: true,
  };
}

export function mapStaffHomePlanEmptyResult(
  applicationId: string,
  stage: ApplicationStage,
  sentToProvidersAt: Date | null,
): GetHomePlanResult {
  return {
    applicationId,
    stage,
    homePlan: null,
    approvals: null,
    releaseTasks: null,
    permissions: buildStaffPermissions(stage, null, sentToProvidersAt),
    emptyTabMessage: null,
  };
}

export function mapStaffHomePlanResult(
  applicationId: string,
  stage: ApplicationStage,
  homePlan: HomePlanRow,
  sentToProvidersAt: Date | null,
): GetHomePlanResult {
  return {
    applicationId,
    stage,
    homePlan: mapHomePlanView(homePlan, TaskCompletedByRole.STAFF),
    approvals: null,
    releaseTasks: mapReleaseTasks(stage, homePlan, TaskCompletedByRole.STAFF),
    permissions: buildStaffPermissions(stage, homePlan, sentToProvidersAt),
    emptyTabMessage: null,
  };
}

export function mapProviderHomePlanEmptyResult(
  applicationId: string,
  stage: ApplicationStage,
): GetHomePlanResult {
  return {
    applicationId,
    stage,
    homePlan: null,
    approvals: null,
    releaseTasks: null,
    permissions: {
      canSetHomePlan: false,
      canToggleReleaseTasks: false,
      isSelectedProvider: false,
    },
    emptyTabMessage: HOME_PLAN_EMPTY_TAB_MESSAGE,
  };
}

export function mapProviderHomePlanResult(
  applicationId: string,
  staffApplication: StaffApplicationStageRow,
  homePlan: HomePlanRow,
): GetHomePlanResult {
  const { stage } = staffApplication;

  return {
    applicationId,
    stage,
    homePlan: mapHomePlanView(homePlan, TaskCompletedByRole.PROVIDER),
    approvals: mapProviderApprovalsView(staffApplication),
    releaseTasks: mapReleaseTasks(
      stage,
      homePlan,
      TaskCompletedByRole.PROVIDER,
    ),
    permissions: buildProviderPermissions(stage),
    emptyTabMessage: null,
  };
}
