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
import { useTypedParams } from "react-router-typesafe-routes/dom";

import {
  AnnouncementBanner,
  CallToActionCard,
  Redirect,
} from "~@jii/common-ui";
import {
  useResidentMetadata,
  useSingleResidentContext,
  useTrackEvent,
} from "~@jii/data";
import { LastUpdatedBanner } from "~@jii/layout";
import { AboutVideoCta } from "~@jii/onboarding-video";
import { State } from "~@jii/paths";
import { useUsNycTranslations } from "~@jii/translation";
import { palette } from "~design-system";
import { withPresenterManager } from "~hydration-utils";

import connectionsCoverSrc from "../../components/Banner/assets/connections-cover-cropped.png";
import { CaseInfo } from "../../components/CaseInfo/CaseInfoCard";
import { PersonalInfo } from "../../components/PersonalInfo/PersonalInfo";
import programAttendanceImageSrc from "../../components/ProgramAttendance/assets/program-attendance-card.svg";
import { ScheduledCourtDates } from "../../components/ScheduledCourtDates/ScheduledCourtDates";
import { SectionWrapper } from "../../components/SectionWrapper/SectionWrapper";
import { SentenceInfo } from "../../components/SentenceInfo/SentenceInfo";
import { UsNycHomePresenter } from "../PageUsNyc/UsNycHomePresenter";
import {
  HomepageSectionHeading,
  PageContainer,
  SpacedDiv,
} from "./PageUsNycHome.styles";

const COPY = {
  title: "Learn more about your case",
  programAttendanceHeading: "Program attendance",
  trackAttendanceTitle: "Track your attendance",
  programAttendanceDescription:
    "See the programs and classes you've attended and how many sessions you've completed",
  programAttendanceAction: "View program attendance",
  communityResourceTitle: "Find community resources",
  reentryTitle: "Preparing for reentry",
  reentryDescription:
    "Find organizations in NYC that help with housing, jobs, food, health care, and more.",
  reentryAction: "Find community resources",
};

const ManagedComponent: React.FC<{ presenter: UsNycHomePresenter }> = observer(
  function PageUsNycHome({ presenter }) {
    const residentUrlParams = useTypedParams(State.Resident);
    const stateSpecificData = useResidentMetadata("US_NYC");
    const trackEvent = useTrackEvent();
    const { t } = useUsNycTranslations();

    // Residents without usNycSentenceDatesV1 keep the redirect until a US_NYC
    // home page is designed.
    if (!presenter.shouldShowusNycSentenceDatesV1) {
      return (
        <Redirect
          to={State.Resident.ResourceExplorer.buildPath(residentUrlParams)}
        />
      );
    }

    return (
      <>
        <LastUpdatedBanner
          lastUpdatedDate={stateSpecificData.lastUpdatedDate}
        />
        <PageContainer>
          {/* TODO(OBT-59441): Add option to dismiss onboarding video */}
          <AboutVideoCta hideDismissButton={true} />
          <SpacedDiv>
            <HomepageSectionHeading>{COPY.title}</HomepageSectionHeading>
            <CaseInfo />
          </SpacedDiv>
          {presenter.shouldShowNoDatesBanner ? (
            <SectionWrapper>
              <AnnouncementBanner message={t(($) => $.home.noDatesBanner)} />
            </SectionWrapper>
          ) : (
            <>
              <ScheduledCourtDates />
              <SentenceInfo />
            </>
          )}
          <PersonalInfo />
          {presenter.shouldShowUsNycProgramAttendance && (
            <SpacedDiv $gap={24}>
              <HomepageSectionHeading>
                {COPY.programAttendanceHeading}
              </HomepageSectionHeading>
              <CallToActionCard
                linkTo={State.Resident.ProgramAttendance.buildPath(
                  residentUrlParams,
                )}
                heading={COPY.trackAttendanceTitle}
                description={COPY.programAttendanceDescription}
                linkText={COPY.programAttendanceAction}
                illustrationSrc={programAttendanceImageSrc}
                illustrationBackground={palette.pine1}
              />
            </SpacedDiv>
          )}
          <SpacedDiv $gap={24}>
            <HomepageSectionHeading>
              {COPY.communityResourceTitle}
            </HomepageSectionHeading>
            <CallToActionCard
              linkTo={State.Resident.ResourceExplorer.buildPath(
                residentUrlParams,
              )}
              heading={COPY.reentryTitle}
              description={COPY.reentryDescription}
              linkText={COPY.reentryAction}
              illustrationSrc={connectionsCoverSrc}
              illustrationBackground={palette.white}
              onLinkClick={() =>
                trackEvent("frontend_cre_entrypoint_clicked", {
                  entryPoint: "home_card",
                })
              }
            />
          </SpacedDiv>
        </PageContainer>
      </>
    );
  },
);

function usePresenter() {
  const {
    residentFlags: { usNycSentenceDatesV1, usNycProgramAttendance },
  } = useSingleResidentContext();
  const stateSpecificData = useResidentMetadata("US_NYC");
  return new UsNycHomePresenter(
    !!usNycSentenceDatesV1,
    !!usNycProgramAttendance,
    stateSpecificData,
  );
}

export const PageUsNycHome = withPresenterManager({
  usePresenter,
  ManagedComponent,
  managerIsObserver: false,
});
