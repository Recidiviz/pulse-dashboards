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

import { UsIdTFunction } from "~@jii/translation";

import { FilterSelection } from "./types";

export const EMPTY_FILTER_SELECTION: FilterSelection = {
  subcategories: [],
  cities: [],
  gender: [],
  accepts: [],
  faithBased: [],
};

// Tags are lowercase to match resource tags in any casing (since imported tags
// can vary in casing).
export const TAGS = {
  men: "men",
  women: "women",
  coEd: "co-ed",
  ridersAccepted: "riders accepted",
  sexOffendersAccepted: "sex offenders accepted",
  violenceHistoryAccepted: "violence history accepted",
  faithBased: "faith-based",
} as const;

// Chips are displayed in this order.
export const TAG_CHIPS: Array<{
  tag: string;
  label: (t: UsIdTFunction) => string;
}> = [
  { tag: TAGS.men, label: (t) => t(($) => $.reentry.resources.tags.men) },
  { tag: TAGS.women, label: (t) => t(($) => $.reentry.resources.tags.women) },
  { tag: TAGS.coEd, label: (t) => t(($) => $.reentry.resources.tags.coEd) },
  {
    tag: TAGS.ridersAccepted,
    label: (t) => t(($) => $.reentry.resources.tags.ridersAccepted),
  },
  {
    tag: TAGS.sexOffendersAccepted,
    label: (t) => t(($) => $.reentry.resources.tags.sexOffensesAccepted),
  },
  {
    tag: TAGS.violenceHistoryAccepted,
    label: (t) => t(($) => $.reentry.resources.tags.violenceHistoryAccepted),
  },
  {
    tag: TAGS.faithBased,
    label: (t) => t(($) => $.reentry.resources.tags.faithBased),
  },
];
