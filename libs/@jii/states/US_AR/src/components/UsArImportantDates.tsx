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

import { SentenceDates } from "~@jii/sentence-dates";
import { withPresenterManager } from "~hydration-utils";

import { DateCardBodyWrapperOverride } from "./SentenceDatesOverrides/DateCardBodyWrapperOverride";
import { SectionHeadingOverride } from "./SentenceDatesOverrides/SectionHeadingOverride";
import { SectionWrapperOverride } from "./SentenceDatesOverrides/SectionWrapperOverride";
import { UsArImportantDatesPresenter } from "./UsArImportantDatesPresenter";
import { useUsArImportantDatesPresenter } from "./useUsArImportantDatesPresenter";

const ManagedComponent: React.FC<{ presenter: UsArImportantDatesPresenter }> =
  observer(function UsArImportantDates({ presenter }) {
    return (
      <SentenceDates
        data={presenter.sentenceDatesData}
        stateCode="US_AR"
        dateLabels={presenter.dateLabels}
        componentOverrides={{
          SectionWrapper: SectionWrapperOverride,
          SectionHeading: SectionHeadingOverride,
          DateCardBodyWrapper: DateCardBodyWrapperOverride,
        }}
      />
    );
  });

export const UsArImportantDates = withPresenterManager({
  usePresenter: useUsArImportantDatesPresenter,
  ManagedComponent,
  managerIsObserver: false,
});
