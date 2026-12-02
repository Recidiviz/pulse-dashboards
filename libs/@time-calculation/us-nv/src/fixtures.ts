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

import type { UsNvResidentSearchResponse } from "./types";

/** Synthetic Nevada residents for tests. Every value is invented. */
export const searchResponseFixture: UsNvResidentSearchResponse = {
  residents: [
    {
      pseudonymizedId: "fx-nv-001",
      fullName: { givenNames: "Janice", surname: "Smith" },
      ndocId: "12345",
      bookingNumber: "2403120417",
      imprisonmentStatus: "NEW_COMMIT",
      calculationStatus: "CALCULATED",
      sentencingRegime: "CLASSICAL",
      paroleEligibilityDate: { date: "2027-07-02", isNotApplicable: false },
      maxDischargeDate: { date: "2036-07-16", isNotApplicable: false },
    },
    {
      pseudonymizedId: "fx-nv-002",
      fullName: { givenNames: "Owen", surname: "Castillo" },
      ndocId: "1139045",
      bookingNumber: "2604110127",
      imprisonmentStatus: "SAFEKEEPER",
      calculationStatus: "NOT_APPLICABLE",
      sentencingRegime: null,
      paroleEligibilityDate: { date: null, isNotApplicable: false },
      maxDischargeDate: { date: null, isNotApplicable: false },
    },
    {
      pseudonymizedId: "fx-nv-003",
      fullName: { givenNames: "Grant", surname: "Hall" },
      ndocId: "1011234",
      bookingNumber: "2307190412",
      imprisonmentStatus: "NEW_COMMIT",
      calculationStatus: "CALCULATED",
      sentencingRegime: "CLASSICAL",
      paroleEligibilityDate: { date: "2024-09-03", isNotApplicable: false },
      maxDischargeDate: { date: null, isNotApplicable: true },
    },
  ],
  totalCount: 3,
  page: 1,
  pageSize: 10,
  lastSyncedDate: "2026-10-06",
};
