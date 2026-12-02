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
  formatFullName,
  ResidentColumn,
  ResidentList,
  ResidentListPresenter,
} from "~@time-calculation/common";
import { withPresenterManager } from "~hydration-utils";

import { useUsNvApiClient } from "../client";
import { UsNvResidentSortKey, UsNvResidentSummary } from "../types";
import { formatListDate } from "../utils/formatting";

const SENTENCING_REGIME_LABELS: Record<
  NonNullable<UsNvResidentSummary["sentencingRegime"]>,
  string
> = {
  CLASSICAL: "Current law",
  SB_413: "SB 413",
};

// TODO(NV-125): Add an imprisonment status column once NDOC's data says why
// each resident is held.
const COLUMNS: ResidentColumn<UsNvResidentSortKey, UsNvResidentSummary>[] = [
  { header: "Name", sortKey: "NAME", value: (r) => formatFullName(r.fullName) },
  { header: "NDOC ID", sortKey: "NDOC_ID", value: (r) => r.ndocId },
  {
    header: "Booking #",
    sortKey: "BOOKING_NUMBER",
    value: (r) => r.bookingNumber,
  },
  {
    header: "Parole Eligibility (PED)",
    sortKey: "PAROLE_ELIGIBILITY_DATE",
    value: (r) => formatListDate(r.paroleEligibilityDate, r.calculationStatus),
  },
  {
    header: "Max Discharge (PEXD)",
    sortKey: "MAX_DISCHARGE_DATE",
    value: (r) => formatListDate(r.maxDischargeDate, r.calculationStatus),
  },
  {
    header: "Sentencing Regime",
    sortKey: "SENTENCING_REGIME",
    value: (r) =>
      r.sentencingRegime ? SENTENCING_REGIME_LABELS[r.sentencingRegime] : "—",
  },
];

type Presenter = ResidentListPresenter<
  UsNvResidentSortKey,
  UsNvResidentSummary
>;

function usePresenter(): Presenter {
  const client = useUsNvApiClient();
  return useMemo(() => new ResidentListPresenter(client, "NAME"), [client]);
}

const ManagedComponent = observer(function ResidentListPage({
  presenter,
}: {
  presenter: Presenter;
}) {
  return (
    <ResidentList
      presenter={presenter}
      title="Sentence Management"
      searchLabel="Search by name, NDOC ID, or booking #"
      columns={COLUMNS}
    />
  );
});

/** The Nevada resident list, with each resident's OSM dates. */
export const ResidentListPage = withPresenterManager({
  usePresenter,
  ManagedComponent,
  managerIsObserver: true,
});
