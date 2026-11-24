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
  september2026Config,
  september2026MonthDetail,
} from "~@parole-board/common/fixtures";

import { ExampleAddHearingModal } from "./support/ExampleAddHearingModal";

export default {};

// The Hearing select open, with Full Board and Business Mtg under Board
// sessions and each facility's abbreviation and full name under Facilities.
export const Default = () => (
  <ExampleAddHearingModal
    config={september2026Config}
    month={september2026MonthDetail}
    initialDay="2026-09-01"
    openMenu
  />
);
