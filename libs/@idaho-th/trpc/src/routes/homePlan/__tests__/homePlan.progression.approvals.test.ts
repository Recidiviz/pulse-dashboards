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

import { describe, expect, it } from "vitest";

import {
  ApplicationStage,
  ApplicationStatus,
  ApplicationSubStage,
  HomePlanType,
  ThreadStatus,
  ThreadType,
} from "~@idaho-th/prisma/client";

import {
  buildManualAddressHomePlanWriteData,
  computeManualAddressHomePlanProviderUpdates,
} from "../homePlan.progression";

describe("computeManualAddressHomePlanProviderUpdates", () => {
  it("closes still-active providers and marks conditionally approved as not selected", () => {
    expect(
      computeManualAddressHomePlanProviderUpdates([
        {
          id: "pa-1",
          stage: ApplicationStage.APPLICATION,
          subStage: ApplicationSubStage.CONDITIONALLY_APPROVED,
        },
        {
          id: "pa-2",
          stage: ApplicationStage.APPLICATION,
          subStage: ApplicationSubStage.PROVIDER_REVIEW,
        },
        {
          id: "pa-3",
          stage: ApplicationStage.APPLICATION,
          subStage: ApplicationSubStage.INFO_NEEDED,
        },
      ]),
    ).toEqual([
      {
        providerApplicationId: "pa-1",
        stage: ApplicationStage.CLOSED,
        subStage: ApplicationSubStage.NOT_SELECTED,
        status: ApplicationStatus.DONE,
      },
      {
        providerApplicationId: "pa-2",
        stage: ApplicationStage.CLOSED,
        subStage: ApplicationSubStage.CANCELED,
        status: ApplicationStatus.DONE,
      },
      {
        providerApplicationId: "pa-3",
        stage: ApplicationStage.CLOSED,
        subStage: ApplicationSubStage.CANCELED,
        status: ApplicationStatus.DONE,
      },
    ]);
  });

  it("leaves already-declined providers untouched", () => {
    expect(
      computeManualAddressHomePlanProviderUpdates([
        {
          id: "pa-declined",
          stage: ApplicationStage.CLOSED,
          subStage: ApplicationSubStage.DECLINED,
        },
        {
          id: "pa-pending",
          stage: ApplicationStage.APPLICATION,
          subStage: ApplicationSubStage.PROVIDER_REVIEW,
        },
      ]),
    ).toEqual([
      {
        providerApplicationId: "pa-pending",
        stage: ApplicationStage.CLOSED,
        subStage: ApplicationSubStage.CANCELED,
        status: ApplicationStatus.DONE,
      },
    ]);
  });
});

describe("buildManualAddressHomePlanWriteData", () => {
  it("creates a manual address home plan and closes the staff case", () => {
    expect(
      buildManualAddressHomePlanWriteData(
        "123 Example St, Boise, ID 12345, USA",
        "staff-1",
        [],
      ),
    ).toEqual({
      homePlan: {
        create: {
          type: HomePlanType.MANUAL_ADDRESS,
          address: "123 Example St, Boise, ID 12345, USA",
          createdByStaffPseudonymizedId: "staff-1",
          releaseTasks: {
            create: expect.arrayContaining([
              expect.objectContaining({ taskType: expect.any(String) }),
            ]),
          },
        },
      },
      staffApplication: {
        update: {
          stage: ApplicationStage.CLOSED,
          subStage: ApplicationSubStage.CANCELED,
          status: ApplicationStatus.DONE,
          closedOutcome: null,
          closedOutcomeNote: null,
        },
      },
    });
  });

  it("closes all still-active providers when a manual address home plan is set", () => {
    expect(
      buildManualAddressHomePlanWriteData(
        "123 Example St, Boise, ID 83702, USA",
        "staff-1",
        [
          {
            id: "pa-1",
            stage: ApplicationStage.APPLICATION,
            subStage: ApplicationSubStage.CONDITIONALLY_APPROVED,
          },
          {
            id: "pa-2",
            stage: ApplicationStage.APPLICATION,
            subStage: ApplicationSubStage.INFO_NEEDED,
          },
          {
            id: "pa-declined",
            stage: ApplicationStage.CLOSED,
            subStage: ApplicationSubStage.DECLINED,
          },
        ],
      ),
    ).toMatchObject({
      providerApplications: {
        update: [
          {
            where: { id: "pa-1" },
            data: {
              stage: ApplicationStage.CLOSED,
              subStage: ApplicationSubStage.NOT_SELECTED,
              status: ApplicationStatus.DONE,
            },
          },
          {
            where: { id: "pa-2" },
            data: {
              stage: ApplicationStage.CLOSED,
              subStage: ApplicationSubStage.CANCELED,
              status: ApplicationStatus.DONE,
            },
          },
        ],
      },
    });
  });

  it("closes a closed provider's open info request so it cannot be replied to", () => {
    const writeData = buildManualAddressHomePlanWriteData(
      "123 Example St, Abcd, ID 88888, USA",
      "staff-1",
      [
        {
          id: "pa-info",
          stage: ApplicationStage.APPLICATION,
          subStage: ApplicationSubStage.INFO_NEEDED,
        },
      ],
    );

    expect(writeData).toMatchObject({
      providerApplications: {
        update: [
          {
            where: { id: "pa-info" },
            data: {
              threads: {
                updateMany: {
                  where: {
                    type: ThreadType.INFO_REQUEST,
                    status: ThreadStatus.OPEN,
                  },
                  data: {
                    status: ThreadStatus.CLOSED,
                    resolvedAt: expect.any(Date),
                  },
                },
              },
            },
          },
        ],
      },
    });
  });
});
