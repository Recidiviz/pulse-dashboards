// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2024 Recidiviz, Inc.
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

/* eslint-disable @typescript-eslint/no-non-null-assertion */

import { Row } from "@tanstack/react-table";
import { fireEvent, render } from "@testing-library/react";
import moment from "moment";
import { MemoryRouter } from "react-router-dom";

import { StaffSAR } from "../../../api";
import { StaffInfoFixture } from "../../../api/offlineFixtures";
import { SentencingStore } from "../../../datastores/SentencingStore";
import { StaffPresenter } from "../../../presenters/StaffPresenter";
import { createMockSentencingStore } from "../../../utils/test";
import { CaseListTable } from "../CaseListTable";
import {
  ACTIVE_STATUS,
  ARCHIVED_STATUS,
  CANCELLED_STATUS,
  REOPENED_STATUS,
} from "../constants";
import { CaseListTableCase, CaseStatusToDisplay } from "../types";
import {
  PSI_DASHBOARD_COLUMNS,
  SAR_DASHBOARD_COLUMNS,
  SAR_STATUS_COLUMN,
} from "../utils/dashboardColumns";

let sentencingStore: SentencingStore;
let presenter: StaffPresenter;
const analytics = {
  trackIndividualCaseClicked: () => null,
  trackRecommendationStatusFilterChanged: () => null,
  trackDashboardSortOrderChanged: () => null,
};

beforeEach(() => {
  sentencingStore = createMockSentencingStore();
  presenter = new StaffPresenter(sentencingStore.staffStore);

  vi.spyOn(sentencingStore.staffStore, "loadStaffInfo");
  vi.spyOn(sentencingStore.apiClient, "getStaffInfo").mockResolvedValue(
    StaffInfoFixture,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

test("shows status filter with default filters checked", async () => {
  const screen = render(
    <MemoryRouter>
      <CaseListTable
        excludedAttributeKeys={[]}
        caseTableData={[]}
        staffPseudoId=""
        analytics={analytics}
        columns={PSI_DASHBOARD_COLUMNS}
        title="Test"
      />
    </MemoryRouter>,
  );

  const statusFilter = await screen.findByText("Status (3)");
  expect(statusFilter).toBeInTheDocument();

  fireEvent.click(statusFilter);

  const archived = (await screen.getByLabelText(ARCHIVED_STATUS, {
    selector: "input",
  })) as HTMLInputElement;
  const active = (await screen.getByLabelText(ACTIVE_STATUS, {
    selector: "input",
  })) as HTMLInputElement;
  const notYetStarted = (await screen.getByLabelText(
    CaseStatusToDisplay.NotYetStarted,
    {
      selector: "input",
    },
  )) as HTMLInputElement;
  const inProgress = (await screen.getByLabelText(
    CaseStatusToDisplay.InProgress,
    {
      selector: "input",
    },
  )) as HTMLInputElement;
  const complete = (await screen.getByLabelText(CaseStatusToDisplay.Complete, {
    selector: "input",
  })) as HTMLInputElement;
  const cancelled = (await screen.getByLabelText(CANCELLED_STATUS, {
    selector: "input",
  })) as HTMLInputElement;

  expect(archived).toBeInTheDocument();
  expect(cancelled).toBeInTheDocument();
  expect(active).toBeInTheDocument();
  expect(notYetStarted).toBeInTheDocument();
  expect(inProgress).toBeInTheDocument();
  expect(complete).toBeInTheDocument();

  expect(archived.checked).toBeFalse();
  expect(cancelled.checked).toBeFalse();
  expect(active.checked).toBeTrue();
  expect(notYetStarted.checked).toBeTrue();
  expect(inProgress.checked).toBeTrue();
  expect(complete.checked).toBeTrue();
});

test("renders case table with proper columns", async () => {
  const screen = render(
    <MemoryRouter>
      <CaseListTable
        excludedAttributeKeys={[]}
        caseTableData={[]}
        staffPseudoId=""
        analytics={analytics}
        columns={PSI_DASHBOARD_COLUMNS}
        title="Test"
      />
    </MemoryRouter>,
  );

  const noCasesMessage = await screen.findByText("No cases to display");
  expect(noCasesMessage).toBeInTheDocument();
});

test("does not show archived cases", async () => {
  await presenter.hydrate();
  const data = presenter.caseTableData;
  const pastDueCase = data?.find(
    (caseBrief) => moment().utc() > moment(caseBrief.dueDate).utc(),
  );

  if (!data) return;

  const screen = render(
    <MemoryRouter>
      <CaseListTable
        excludedAttributeKeys={[]}
        caseTableData={data}
        staffPseudoId={sentencingStore.staffPseudoId!}
        analytics={analytics}
        columns={PSI_DASHBOARD_COLUMNS}
        title="Test"
      />
    </MemoryRouter>,
  );

  const notYetStartedCase = await screen.getByText(
    CaseStatusToDisplay.NotYetStarted,
  );
  const completeCase = await screen.getByText(CaseStatusToDisplay.Complete);
  const inProgressCase = await screen.getByText(CaseStatusToDisplay.InProgress);
  const archivedCase = await screen.queryByText(ARCHIVED_STATUS);
  const pastDueCaseName = await screen.queryByText(
    pastDueCase!.client!.fullName,
  );

  expect(archivedCase).toBeNull();
  expect(pastDueCaseName).toBeNull();
  expect(notYetStartedCase).toBeInTheDocument();
  expect(completeCase).toBeInTheDocument();
  expect(inProgressCase).toBeInTheDocument();
});

test("shows archived case when filter is checked", async () => {
  await presenter.hydrate();
  const data = presenter.caseTableData;
  const pastDueCase = data?.find(
    (caseBrief) => moment().utc() > moment(caseBrief.dueDate).utc(),
  );

  if (!data) return;

  const screen = render(
    <MemoryRouter>
      <CaseListTable
        excludedAttributeKeys={[]}
        caseTableData={data}
        staffPseudoId={sentencingStore.staffPseudoId!}
        analytics={analytics}
        columns={PSI_DASHBOARD_COLUMNS}
        title="Test"
      />
    </MemoryRouter>,
  );

  let notYetStartedCase = await screen.getByText(
    CaseStatusToDisplay.NotYetStarted,
  );
  let completeCase = await screen.getByText(CaseStatusToDisplay.Complete);
  let inProgressCase = await screen.getByText(CaseStatusToDisplay.InProgress);
  let archivedCase: HTMLElement | HTMLElement[] | null =
    await screen.queryByText(ARCHIVED_STATUS);
  let pastDueCaseName: HTMLElement | HTMLElement[] | null =
    await screen.queryByText(pastDueCase!.client!.fullName);
  const statusFilter = await screen.findByText("Status (3)");

  expect(archivedCase).toBeNull();
  expect(pastDueCaseName).toBeNull();
  expect(notYetStartedCase).toBeInTheDocument();
  expect(completeCase).toBeInTheDocument();
  expect(inProgressCase).toBeInTheDocument();

  fireEvent.click(statusFilter);

  const archivedInput = (await screen.getByLabelText(ARCHIVED_STATUS, {
    selector: "input",
  })) as HTMLInputElement;

  fireEvent.click(archivedInput);
  fireEvent.click(statusFilter);

  archivedCase = await screen.getByText(ARCHIVED_STATUS);
  pastDueCaseName = await screen.getByText(pastDueCase!.client!.fullName);
  notYetStartedCase = await screen.getByText(CaseStatusToDisplay.NotYetStarted);
  completeCase = await screen.getByText(CaseStatusToDisplay.Complete);
  inProgressCase = await screen.getByText(CaseStatusToDisplay.InProgress);

  expect(archivedCase).toBeInTheDocument();
  expect(pastDueCaseName).toBeInTheDocument();
  expect(notYetStartedCase).toBeInTheDocument();
  expect(completeCase).toBeInTheDocument();
  expect(inProgressCase).toBeInTheDocument();
});

test("show/hide cases when 'Not yet started' filter is checked/unchecked", async () => {
  await presenter.hydrate();
  const data = presenter.caseTableData;

  if (!data) return;

  const screen = render(
    <MemoryRouter>
      <CaseListTable
        excludedAttributeKeys={[]}
        caseTableData={data}
        staffPseudoId={sentencingStore.staffPseudoId!}
        analytics={analytics}
        columns={PSI_DASHBOARD_COLUMNS}
        title="Test"
      />
    </MemoryRouter>,
  );

  const statusFilter = await screen.findByText("Status (3)");

  fireEvent.click(statusFilter); // Open filter dropdown

  const notYetStartedName = data.find((user) => user.status === "NotYetStarted")
    ?.client?.fullName;
  let notYetStartedCase: HTMLElement | null = await screen.queryByText(
    notYetStartedName!,
  );

  expect(notYetStartedCase).not.toBeNull();

  const notYetStartedInput = (await screen.getByLabelText(
    CaseStatusToDisplay.NotYetStarted,
    {
      selector: "input",
    },
  )) as HTMLInputElement;

  fireEvent.click(notYetStartedInput); // Uncheck

  notYetStartedCase = await screen.queryByText(notYetStartedName!);
  expect(notYetStartedCase).toBeNull();

  fireEvent.click(notYetStartedInput); // Check

  notYetStartedCase = await screen.queryByText(notYetStartedName!);
  expect(notYetStartedCase).not.toBeNull();
});

test("show/hide cases when 'In Progress' filter is checked/unchecked", async () => {
  await presenter.hydrate();
  const data = presenter.caseTableData;

  if (!data) return;

  const screen = render(
    <MemoryRouter>
      <CaseListTable
        excludedAttributeKeys={[]}
        caseTableData={data}
        staffPseudoId={sentencingStore.staffPseudoId!}
        analytics={analytics}
        columns={PSI_DASHBOARD_COLUMNS}
        title="Test"
      />
    </MemoryRouter>,
  );

  const statusFilter = await screen.findByText("Status (3)");

  fireEvent.click(statusFilter); // Open filter dropdown

  const inProgressName = data.find((user) => user.status === "InProgress")
    ?.client?.fullName;
  let inProgressCase: HTMLElement | null = await screen.queryByText(
    inProgressName!,
  );

  expect(inProgressCase).not.toBeNull();

  const inProgressInput = (await screen.getByLabelText(
    CaseStatusToDisplay.InProgress,
    {
      selector: "input",
    },
  )) as HTMLInputElement;

  fireEvent.click(inProgressInput); // Uncheck

  inProgressCase = await screen.queryByText(inProgressName!);
  expect(inProgressCase).toBeNull();

  fireEvent.click(inProgressInput); // Check

  inProgressCase = await screen.queryByText(inProgressName!);
  expect(inProgressCase).not.toBeNull();
});

test("show/hide cases when 'Complete' filter is checked/unchecked", async () => {
  await presenter.hydrate();
  const data = presenter.caseTableData;

  if (!data) return;

  const screen = render(
    <MemoryRouter>
      <CaseListTable
        excludedAttributeKeys={[]}
        caseTableData={data}
        staffPseudoId={sentencingStore.staffPseudoId!}
        analytics={analytics}
        columns={PSI_DASHBOARD_COLUMNS}
        title="Test"
      />
    </MemoryRouter>,
  );

  const statusFilter = await screen.findByText("Status (3)");

  fireEvent.click(statusFilter); // Open filter dropdown

  const completeName = data.find(
    (caseBrief) =>
      caseBrief.status === CaseStatusToDisplay.Complete &&
      moment().utc() < moment(caseBrief.dueDate).utc(),
  )?.client?.fullName;
  let completeCase: HTMLElement | null = await screen.queryByText(
    completeName!,
  );

  expect(completeCase).not.toBeNull();

  const completeInput = (await screen.getByLabelText(
    CaseStatusToDisplay.Complete,
    {
      selector: "input",
    },
  )) as HTMLInputElement;

  fireEvent.click(completeInput); //Uncheck

  completeCase = await screen.queryByText(completeName!);
  expect(completeCase).toBeNull();

  fireEvent.click(completeInput); // Check

  completeCase = await screen.queryByText(completeName!);
  expect(completeCase).not.toBeNull();
});

describe("SARs the officer reopened", () => {
  const completionDate = new Date("2026-02-15");

  function makeSAR(
    id: string,
    fullName: string,
    overrides: Partial<StaffSAR> = {},
  ): StaffSAR {
    return {
      id,
      status: "Complete",
      dueDate: new Date("2026-03-01"),
      courtDate: null,
      completionDate: null,
      isManuallyUnlocked: false,
      reportType: "SAR",
      isVictimImpactOnly: null,
      client: { externalId: `ext-${id}`, fullName },
      ...overrides,
    } as StaffSAR;
  }

  const reopenedSAR = makeSAR("reopened", "Reopened Person", {
    completionDate,
    isManuallyUnlocked: true,
  });
  const archivedSAR = makeSAR("archived", "Archived Person", {
    completionDate,
  });
  const completeSAR = makeSAR("complete", "Complete Person");
  const inProgressSAR = makeSAR("in-progress", "InProgress Person", {
    status: "InProgress",
  });

  function renderSARTable(sars: StaffSAR[]) {
    return render(
      <MemoryRouter>
        <CaseListTable
          excludedAttributeKeys={[]}
          caseTableData={sars}
          staffPseudoId="staff-1"
          analytics={analytics}
          columns={SAR_DASHBOARD_COLUMNS}
          title="Test"
          isSAR
        />
      </MemoryRouter>,
    );
  }

  test("shows a reopened archived SAR on the active list with a Reopened chip", () => {
    const screen = renderSARTable([reopenedSAR, archivedSAR]);

    expect(screen.getByText("Reopened Person")).toBeInTheDocument();
    expect(screen.getByText(REOPENED_STATUS)).toBeInTheDocument();
    expect(screen.queryByText("Archived Person")).toBeNull();
  });

  test("offers a Reopened filter under Active, checked by default", async () => {
    const screen = renderSARTable([reopenedSAR]);
    fireEvent.click(await screen.findByText("Status (4)"));

    const reopened = screen.getByLabelText(REOPENED_STATUS, {
      selector: "input",
    }) as HTMLInputElement;
    expect(reopened.checked).toBeTrue();
  });

  test("shows and hides a reopened SAR with the Reopened filter", async () => {
    const screen = renderSARTable([reopenedSAR, inProgressSAR, completeSAR]);
    fireEvent.click(await screen.findByText("Status (4)"));

    // The other filters don't hide it, even though its status is Complete.
    fireEvent.click(
      screen.getByLabelText(CaseStatusToDisplay.Complete, {
        selector: "input",
      }),
    );
    fireEvent.click(
      screen.getByLabelText(CaseStatusToDisplay.InProgress, {
        selector: "input",
      }),
    );
    expect(screen.getByText("Reopened Person")).toBeInTheDocument();
    expect(screen.queryByText("Complete Person")).toBeNull();
    expect(screen.queryByText("InProgress Person")).toBeNull();

    fireEvent.click(
      screen.getByLabelText(REOPENED_STATUS, { selector: "input" }),
    );
    expect(screen.queryByText("Reopened Person")).toBeNull();
  });

  test("doesn't offer a Reopened filter on the PSI dashboard", async () => {
    const screen = render(
      <MemoryRouter>
        <CaseListTable
          excludedAttributeKeys={[]}
          caseTableData={[]}
          staffPseudoId="staff-1"
          analytics={analytics}
          columns={PSI_DASHBOARD_COLUMNS}
          title="Test"
        />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByText("Status (3)"));

    expect(
      screen.queryByLabelText(REOPENED_STATUS, { selector: "input" }),
    ).toBeNull();
  });

  test("sorts a reopened SAR with In Progress, ahead of Complete", () => {
    const sortingFn = SAR_STATUS_COLUMN.sortingFn as (
      a: Row<CaseListTableCase>,
      b: Row<CaseListTableCase>,
    ) => number;
    const row = (sar: StaffSAR) =>
      ({ original: sar }) as Row<CaseListTableCase>;

    expect(sortingFn(row(reopenedSAR), row(inProgressSAR))).toBe(0);
    expect(sortingFn(row(reopenedSAR), row(completeSAR))).toBeLessThan(0);
  });
});
