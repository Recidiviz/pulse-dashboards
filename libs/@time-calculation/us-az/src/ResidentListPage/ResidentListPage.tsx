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
import { useMemo } from "react";

import {
  formatIsoDate,
  ResidentColumn,
  ResidentList,
  ResidentListPresenter,
} from "~@time-calculation/common";
import { withPresenterManager } from "~hydration-utils";

import { createUsAzApiClient } from "../client";
import { UsAzResidentSortKey, UsAzResidentSummary } from "../types";
import { formatReleaseType, RELEASE_STATUS_LABELS } from "../utils/formatting";

const COLUMNS: ResidentColumn<UsAzResidentSortKey, UsAzResidentSummary>[] = [
  {
    header: "Name",
    sortKey: "NAME",
    value: (r) => `${r.fullName.givenNames} ${r.fullName.surname}`,
  },
  { header: "ADC number", sortKey: "ADC_NUMBER", value: (r) => r.adcNumber },
  { header: "Complex", value: (r) => r.complex },
  { header: "Unit", value: (r) => r.unit },
  {
    header: "Earliest release",
    sortKey: "EARLIEST_RELEASE_DATE",
    value: (r) =>
      `${formatReleaseType(r.earliestRelease)} · ${formatIsoDate(r.earliestRelease.date)}`,
  },
  {
    header: "Status",
    value: (r) => RELEASE_STATUS_LABELS[r.earliestRelease.status],
  },
  { header: "Scenario", value: (r) => r.reviewReason },
];

type Presenter = ResidentListPresenter<
  UsAzResidentSortKey,
  UsAzResidentSummary
>;

function usePresenter(): Presenter {
  return useMemo(
    () => new ResidentListPresenter(createUsAzApiClient(), "NAME"),
    [],
  );
}

const ManagedComponent = observer(function ResidentListPage({
  presenter,
}: {
  presenter: Presenter;
}) {
  return (
    <ResidentList
      presenter={presenter}
      title="Time Computation"
      subheading="Search by name or ADC number to open a sentence calculation."
      searchLabel="Search by name or ADC number"
      columns={COLUMNS}
    />
  );
});

/** The Arizona resident list: search by name or ADC number, open a resident's sentence calculation. */
export const ResidentListPage = withPresenterManager({
  usePresenter,
  ManagedComponent,
  managerIsObserver: true,
});
