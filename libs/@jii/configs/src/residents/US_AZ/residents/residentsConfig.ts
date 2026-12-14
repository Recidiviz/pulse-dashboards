// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

import { parseISO } from "date-fns";

import { home } from "../../defaults";
import { ResidentsConfig } from "../../types";

export const usAzResidentsConfig: ResidentsConfig = {
  home,
  translation: {
    additionalLanguages: [],
  },
  enabledResidentFacilityFlags: {
    DOUGLAS: {
      usAzIonReferral: parseISO("2026-12-16T05:00:00-07:00"),
    },
    EYMAN: {
      usAzIonReferral: parseISO("2026-12-16T05:00:00-07:00"),
    },
    PHOENIX: {
      usAzIonReferral: parseISO("2026-12-16T05:00:00-07:00"),
    },
    PERRYVILLE: {
      usAzIonReferral: parseISO("2026-09-25T05:00:00-07:00"),
      usAzTprEligibility: parseISO("2026-11-24T05:00:00-07:00"),
    },
    TUCSON: {
      usAzIonReferral: parseISO("2026-12-16T05:00:00-07:00"),
    },
    WINSLOW: {
      usAzIonReferral: parseISO("2026-12-16T05:00:00-07:00"),
    },
    YUMA: {
      usAzIonReferral: parseISO("2026-12-16T05:00:00-07:00"),
      usAzTprEligibility: parseISO("2026-12-03T05:00:00-07:00"),
    },
  },
  enabledResidentFlags: {
    usAzClassification: parseISO("2026-11-19T08:00:00-07:00"),
  },
};
