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

import { useTypedParams } from "react-router-typesafe-routes/dom";

import {
  BackLink,
  CopyWrapper,
  HomepageSectionHeading,
  PageContainer,
} from "~@jii/common-ui";
import { State } from "~@jii/paths";
import { useCommonTranslations, useUsNycTranslations } from "~@jii/translation";

import { ProgramAttendanceCard } from "../../components/ProgramAttendance/ProgramAttendanceCard";
import { ProgramAttendanceList } from "../../components/ProgramAttendance/ProgramAttendanceList";

export function PageUsNycProgramAttendance() {
  const { t } = useUsNycTranslations();
  const common = useCommonTranslations();

  const residentUrlParams = useTypedParams(State.Resident);

  return (
    <PageContainer>
      <BackLink
        children={common.t(($) => $.backLinks.home)}
        to={State.Resident.buildPath(residentUrlParams)}
      />
      <HomepageSectionHeading>
        {t(($) => $.programAttendance.title)}
      </HomepageSectionHeading>
      <CopyWrapper>{t(($) => $.programAttendance.subtitle)}</CopyWrapper>
      <ProgramAttendanceCard />
      <ProgramAttendanceList />
    </PageContainer>
  );
}
