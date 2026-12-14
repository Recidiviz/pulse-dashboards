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
import { rem } from "polished";
import { ReactNode, useEffect, useState } from "react";
import styled, { css } from "styled-components";

import { ParoleCase } from "~datatypes";
import { Button, Icon, palette, spacing, typography } from "~design-system";
import {
  Hydratable,
  hydrationFailure,
  withPresenterManager,
} from "~hydration-utils";

import {
  useFeatureVariants,
  useRootStore,
} from "../../../components/StoreProvider";
import useIsStuck from "../../../hooks/useIsStuck";
import {
  ParoleBoardReportMode,
  ParoleBoardReportPresenter,
  reportRowFor,
} from "../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import {
  isFieldMissing,
  isMissingIn,
  MissingRequiredField,
} from "../../../ParoleStore/report/requiredFields";
import ModelHydrator from "../../ModelHydrator";
import type { ParoleConfig } from "../../models/types";
import { NAV_BAR_HEIGHT } from "../../NavigationLayout";
import {
  CaseProfileSidebar,
  ParoleSectionNavItem,
} from "../components/CaseProfileSidebar";
import {
  PAROLE_CARD_BACKGROUND_COLOR,
  PAROLE_CARD_CORNER_RADIUS,
  ParoleSectionCard,
  ParoleSectionTitle,
  ParoleSubsectionCaption,
} from "../components/ParoleCaseProfileStyles";
import { SectionAnchor } from "../components/SectionAnchor";
import {
  PAROLE_SECTION_IDS,
  scrollToSection,
  StickyNavSentinel,
} from "../components/shared";
import { institutionalHistoryReport } from "../components/US_ID/institutionalHistoryReport";
import { usIdReportAtlasData } from "../components/US_ID/reportAtlasData";
import { UsIdCommunityReentryPlanSection } from "../components/US_ID/UsIdCommunityReentryPlanSection";
import { UsIdCriminalHistorySection } from "../components/US_ID/UsIdCriminalHistorySection";
import { UsIdDescriptionOfCrimesSection } from "../components/US_ID/UsIdDescriptionOfCrimesSection";
import { UsIdHearingHistorySection } from "../components/US_ID/UsIdHearingHistorySection";
import { UsIdInstitutionalHistorySection } from "../components/US_ID/UsIdInstitutionalHistorySection";
import { UsIdOffenseHistorySection } from "../components/US_ID/UsIdOffenseHistorySection";
import { UsIdParoleSidebar } from "../components/US_ID/UsIdParoleSidebar";
import { UsIdPastActionsSection } from "../components/US_ID/UsIdPastActionsSection";
import { UsIdPersonalHistorySection } from "../components/US_ID/UsIdPersonalHistorySection";
import { UsIdPublishedReportBanner } from "../components/US_ID/UsIdPublishedReportBanner";
import { UsIdPublishReportButton } from "../components/US_ID/UsIdPublishReportButton";
import { UsIdSectionNotInReport } from "../components/US_ID/UsIdSectionNotInReport";
import { UsIdSignatureCard } from "../components/US_ID/UsIdSignatureCard";
import { UsIdSummarySection } from "../components/US_ID/UsIdSummarySection";
import { ParoleCaseProfileLayout } from "../ParoleCaseProfile/ParoleCaseProfileLayout";

/**
 * Quick-nav entries, in the order the sections render below. Every id here
 * must also appear on a SectionAnchor, or the entry scrolls nowhere. Entries
 * marked reportOnly are the PHI report's sections, which show only while the
 * profile shows the report.
 */
const SECTION_NAV: ReadonlyArray<ParoleSectionNavItem & { reportOnly?: true }> =
  [
    { id: PAROLE_SECTION_IDS.offenseHistory, label: "Offense Information" },
    {
      id: PAROLE_SECTION_IDS.pastActions,
      label: "Past Actions",
      reportOnly: true,
    },
    {
      id: PAROLE_SECTION_IDS.descriptionOfCrimes,
      label: "Description of Crime(s)",
      reportOnly: true,
    },
    {
      id: PAROLE_SECTION_IDS.institutionalHistory,
      label: "Institutional History",
    },
    {
      id: PAROLE_SECTION_IDS.criminalHistory,
      label: "Criminal History",
      reportOnly: true,
    },
    {
      id: PAROLE_SECTION_IDS.personalHistory,
      label: "Personal History",
      reportOnly: true,
    },
    {
      id: PAROLE_SECTION_IDS.hearingHistory,
      label: "Hearing History",
    },
    {
      id: PAROLE_SECTION_IDS.communityReentryPlan,
      label: "Community Reentry Plan",
      reportOnly: true,
    },
    { id: PAROLE_SECTION_IDS.summary, label: "Summary", reportOnly: true },
  ];

type UsIdParoleCaseProfileProps = {
  caseDetail: ParoleCase;
  config: ParoleConfig;
};

const ReportLoadFailedBanner = styled.div.attrs({ role: "alert" })`
  ${typography.Sans14}
  color: ${palette.pine1};
  background: ${palette.marble1};
  border-left: ${rem(4)} solid ${palette.signal.error};
  padding: ${rem(16)};
`;

const ContinueEditingButton = styled(Button).attrs({
  kind: "secondary",
  shape: "block",
})`
  && {
    min-width: ${rem(108)};
    min-height: ${rem(44)};
    padding: 0 ${rem(spacing.lg)};
    flex-grow: 1;
  }
`;

const ReviewButton = styled(Button).attrs({ shape: "block" })`
  && {
    min-width: ${rem(108)};
    min-height: ${rem(44)};
    padding: 0 ${rem(spacing.lg)};
    flex-grow: 1;
  }
`;

const ReviewButtonsContainer = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: space-around;
  gap: ${rem(spacing.md)};
`;

const SharedColumnParoleCard = styled(ParoleSectionCard)`
  padding: 0px;
  gap: 0px;
`;
const SharedColumnStickyHeader = styled.div`
  position: sticky;
  top: ${rem(NAV_BAR_HEIGHT)};

  z-index: 20;

  margin: -${rem(spacing.lg)} -1px 0px -1px;
  padding-top: ${rem(spacing.lg)};
  background: ${palette.marble3};
`;
const SharedColumnHeaderContent = styled.div<{ $isNavStuck: boolean }>`
  padding: ${rem(12)} ${rem(spacing.lg)};
  background-color: ${PAROLE_CARD_BACKGROUND_COLOR};
  border-radius: ${PAROLE_CARD_CORNER_RADIUS} ${PAROLE_CARD_CORNER_RADIUS} 0px
    0px;
  border: 1px solid ${palette.slate20};

  ${({ $isNavStuck }) =>
    $isNavStuck &&
    css`
      box-shadow: 0px 4px 4px -2px ${palette.slate20};
    `}
`;
const SharedColumnBody = styled.div`
  padding: ${rem(spacing.lg)};

  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.xl)};
`;
const SharedColumnBodySection = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.md)};
`;

const PublishSection = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
`;

const MissingFieldsSubtitle = styled.div`
  display: flex;
  flex-direction: row;
  gap: ${rem(spacing.xs)};
`;

const UsIdParoleCaseProfileContents = observer(
  function UsIdParoleCaseProfileContents({
    caseDetail,
    config,
    presenter,
  }: UsIdParoleCaseProfileProps & { presenter: ParoleBoardReportPresenter }) {
    const { mode, sections: resolvedSections } = presenter;
    const [inReviewMode, setInReviewMode] = useState(false);
    const effectiveInReview = inReviewMode && mode === "EDIT";
    const effectiveMode = effectiveInReview ? "READ" : mode;
    // Undefined while the profile shows only today's read-only sections.
    const report =
      effectiveMode && resolvedSections
        ? { mode: effectiveMode, sections: resolvedSections }
        : undefined;
    const { usIdParoleBoardReports } = useFeatureVariants();
    const sections = SECTION_NAV.filter((entry) => report || !entry.reportOnly);
    // A submitted report has only the sections the app had when the PHI
    // submitted it. A missing report-only section shows a placeholder, and a
    // missing section on one of today's cards leaves that card as it is today.
    const {
      offenseInformation,
      pastActions,
      descriptionOfCrimes,
      criminalHistory,
      personalHistory,
      hearingHistory,
      communityReentryPlan,
      summary,
    } = report?.sections ?? {};
    const reportOnlySection = <Section,>(
      title: string,
      section: Section | undefined,
      render: (section: Section, mode: ParoleBoardReportMode) => ReactNode,
    ): ReactNode | null => {
      if (!report) return null;
      if (!section) return <UsIdSectionNotInReport title={title} />;
      return render(section, report.mode);
    };

    const publishSectionId = "publish-report-section";

    // scroll to the publish section anchor once it renders post-state update
    useEffect(() => {
      effectiveInReview && scrollToSection(publishSectionId);
    }, [effectiveInReview]);

    const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null);
    const isNavStuck = useIsStuck(
      sentinel,
      `-${NAV_BAR_HEIGHT + spacing.lg}px 0px 0px 0px`,
    );

    const reviewModeControls =
      mode === "EDIT" ? (
        <ReviewButtonsContainer>
          {effectiveInReview && (
            <ContinueEditingButton
              onClick={() => setInReviewMode(false)}
              disabled={!effectiveInReview}
            >
              Continue Editing
            </ContinueEditingButton>
          )}
          <ReviewButton
            onClick={() => setInReviewMode(true)}
            disabled={effectiveInReview}
          >
            Review Report
          </ReviewButton>
        </ReviewButtonsContainer>
      ) : undefined;

    // The review page marks each missing required field, and Publish Report
    // stays disabled until the PHI fills them in and signs.
    const missingFields = effectiveInReview
      ? presenter.missingRequiredFields
      : [];
    const isMissing = (section: MissingRequiredField["section"]) =>
      isMissingIn(missingFields, section);

    const reportSections: {
      anchorId: string;
      element: ReactNode | null;
    }[] = [
      {
        anchorId: PAROLE_SECTION_IDS.offenseHistory,
        element: (
          <UsIdOffenseHistorySection
            caseDetail={caseDetail}
            showSentencingDate={!!usIdParoleBoardReports}
            report={
              report &&
              offenseInformation && {
                mode: report.mode,
                section: offenseInformation,
                onSavePsychologicalEvaluation: (value) =>
                  presenter.setFieldValue(
                    "offenseInformation",
                    "psychologicalEvaluation",
                    value,
                  ),
                onSaveVictim: (value) =>
                  presenter.setFieldValue(
                    "offenseInformation",
                    "victim",
                    value,
                  ),
                onSaveSentencingDate: (row, value) =>
                  presenter.setRowValues(
                    "offenseInformation",
                    reportRowFor(row),
                    { sentencingDate: value },
                  ),
                onRevertSentencingDate: (row) =>
                  presenter.revertRowValue(
                    "offenseInformation",
                    row.id,
                    "sentencingDate",
                  ),
                onRemoveOffense: (row) =>
                  presenter.removeRow("offenseInformation", row),
                isMissing: isMissing("offenseInformation"),
              }
            }
          />
        ),
      },
      {
        anchorId: PAROLE_SECTION_IDS.pastActions,
        element: reportOnlySection(
          "Past Actions",
          pastActions,
          (section, mode) => (
            <UsIdPastActionsSection
              mode={mode}
              pastActions={section}
              onSave={(rowId, changes) => {
                return presenter.setRowValues(
                  "pastActions",
                  { id: rowId, source: "PHI" },
                  changes,
                );
              }}
              onRemove={(row) => {
                return presenter.removeRow("pastActions", row);
              }}
              isMissing={isMissing("pastActions")}
            />
          ),
        ),
      },
      {
        anchorId: PAROLE_SECTION_IDS.descriptionOfCrimes,
        element: reportOnlySection(
          "Description of Crime(s)",
          descriptionOfCrimes,
          (section, mode) => (
            <UsIdDescriptionOfCrimesSection
              mode={mode}
              section={section}
              onSave={(row, field, value) =>
                presenter.setRowValues(
                  "descriptionOfCrimes",
                  reportRowFor(row),
                  {
                    [field]: value,
                  },
                )
              }
              onRemove={(row) =>
                presenter.removeRow("descriptionOfCrimes", row)
              }
              isMissing={isMissing("descriptionOfCrimes")}
            />
          ),
        ),
      },
      {
        anchorId: PAROLE_SECTION_IDS.institutionalHistory,
        element: (
          <UsIdInstitutionalHistorySection
            caseDetail={caseDetail}
            config={config}
            report={
              report &&
              institutionalHistoryReport(
                report.mode,
                report.sections,
                presenter,
                missingFields,
              )
            }
          />
        ),
      },
      {
        anchorId: PAROLE_SECTION_IDS.criminalHistory,
        element: reportOnlySection(
          "Criminal History",
          criminalHistory,
          (section, mode) => (
            <UsIdCriminalHistorySection
              mode={mode}
              history={section}
              onSaveText={(field, value) =>
                presenter.setFieldValue("criminalHistory", field, value)
              }
              onSaveProsecutorContact={(value) =>
                presenter.setFieldValue(
                  "criminalHistory",
                  "prosecutorContact",
                  value,
                )
              }
              // The report doesn't pre-fill criminal history from Atlas, so
              // every case is one the PHI added.
              onSaveCase={(rowId, changes) =>
                presenter.setRowValues(
                  "criminalHistory",
                  { id: rowId, source: "PHI" },
                  changes,
                )
              }
              onRemoveCase={(row) =>
                presenter.removeRow("criminalHistory", row)
              }
              isMissing={isMissing("criminalHistory")}
            />
          ),
        ),
      },
      {
        anchorId: PAROLE_SECTION_IDS.personalHistory,
        element: reportOnlySection(
          "Personal History",
          personalHistory,
          (section, mode) => (
            <UsIdPersonalHistorySection
              mode={mode}
              history={section}
              onSave={(field, value) =>
                presenter.setFieldValue("personalHistory", field, value)
              }
              onSaveSubstance={(row, changes) =>
                presenter.setRowValues(
                  "personalHistory",
                  reportRowFor(row),
                  changes,
                )
              }
              onRemoveSubstance={(row) =>
                presenter.removeRow("personalHistory", row)
              }
              isMissing={isMissing("personalHistory")}
            />
          ),
        ),
      },
      {
        anchorId: PAROLE_SECTION_IDS.hearingHistory,
        element: (
          <UsIdHearingHistorySection
            hearingHistory={caseDetail.hearingHistory ?? []}
            report={
              report &&
              hearingHistory && {
                mode: report.mode,
                section: hearingHistory,
                onSave: (row, changes) =>
                  presenter.setRowValues(
                    "hearingHistory",
                    reportRowFor(row),
                    changes,
                  ),
                onRevert: (row, field) =>
                  presenter.revertRowValue("hearingHistory", row.id, field),
                onRemove: (row) => presenter.removeRow("hearingHistory", row),
              }
            }
          />
        ),
      },
      {
        anchorId: PAROLE_SECTION_IDS.communityReentryPlan,
        element: reportOnlySection(
          "Community Reentry Plan",
          communityReentryPlan,
          (section, mode) => (
            <UsIdCommunityReentryPlanSection
              mode={mode}
              plan={section}
              onSave={(field, value) =>
                presenter.setFieldValue("communityReentryPlan", field, value)
              }
            />
          ),
        ),
      },
      {
        anchorId: PAROLE_SECTION_IDS.summary,
        element: reportOnlySection("Summary", summary, (section, mode) => (
          <UsIdSummarySection
            mode={mode}
            summary={section}
            onSaveSummary={(value) =>
              presenter.setFieldValue("summary", "summary", value)
            }
            onSaveWaiver={(value) =>
              presenter.setFieldValue("summary", "fourthAmendmentWaiver", value)
            }
            isMissing={isMissing("summary")}
          />
        )),
      },
    ];

    const regularLayout = reportSections.flatMap((section) => {
      if (section.element === null) return [];

      return [
        <SectionAnchor id={section.anchorId} key={section.anchorId}>
          <ParoleSectionCard>{section.element}</ParoleSectionCard>
        </SectionAnchor>,
      ];
    });

    // Until the PHI signs, the report has no signature, so the check reports
    // its name and title missing.
    const signatureNameMissing = isFieldMissing(
      missingFields,
      "signature",
      "name",
    );
    const signatureTitleMissing = isFieldMissing(
      missingFields,
      "signature",
      "title",
    );
    const missingFieldsWarning = (
      <MissingFieldsSubtitle>
        <Icon kind="Alert" size={16} color={palette.data.gold1} aria-hidden />
        <span>Complete all sections to download report.</span>
      </MissingFieldsSubtitle>
    );
    const publishCopy =
      'Clicking "Publish Report" will share this report with Commissioners.';

    const reviewModeLayout = (
      <>
        <SectionAnchor id={publishSectionId}>
          <SharedColumnParoleCard>
            <StickyNavSentinel ref={setSentinel} />
            <SharedColumnStickyHeader>
              <SharedColumnHeaderContent $isNavStuck={isNavStuck}>
                <PublishSection>
                  <div>
                    <ParoleSectionTitle>Publish Report</ParoleSectionTitle>
                    <ParoleSubsectionCaption>
                      {presenter.canPublish
                        ? publishCopy
                        : missingFieldsWarning}
                    </ParoleSubsectionCaption>
                  </div>
                  <UsIdPublishReportButton
                    disabled={!presenter.canPublish}
                    onPublish={() => presenter.publish()}
                  />
                </PublishSection>
              </SharedColumnHeaderContent>
            </SharedColumnStickyHeader>
            <SharedColumnBody>
              {reportSections.flatMap((section) => {
                if (section.element === null) return [];

                return [
                  <SectionAnchor
                    $additionalBuffer={120}
                    id={section.anchorId}
                    key={section.anchorId}
                  >
                    <SharedColumnBodySection>
                      {section.element}
                    </SharedColumnBodySection>
                  </SectionAnchor>,
                ];
              })}
            </SharedColumnBody>
          </SharedColumnParoleCard>
        </SectionAnchor>
        <UsIdSignatureCard
          signature={presenter.report?.signature}
          nameMissing={signatureNameMissing}
          titleMissing={signatureTitleMissing}
          onSign={(name, title) => presenter.setSignature(name, title)}
        />
      </>
    );

    const exitCopy = "Exit any time, your progress is auto-saved.";
    const navCaption = presenter.report?.updatedBy
      ? exitCopy + `\nLast edited by: ${presenter.report?.updatedBy}`
      : exitCopy;
    return (
      <ParoleCaseProfileLayout
        sidebar={
          <CaseProfileSidebar
            caseDetail={caseDetail}
            sections={sections}
            navSectionControls={reviewModeControls}
            navCaption={mode === "EDIT" ? navCaption : undefined}
          >
            <UsIdParoleSidebar
              caseDetail={caseDetail}
              config={config}
              phiReportsEnabled={!!usIdParoleBoardReports}
              reportAuthor={presenter.reportAuthor}
              reportCompletedAt={presenter.publishedAt}
            />
          </CaseProfileSidebar>
        }
        beforeReport={
          // A report that fails to load leaves the profile with no mode, so
          // the two banners never show together.
          <>
            {presenter.reportFailedToLoad && (
              <ReportLoadFailedBanner>
                We couldn’t load the PHI report, so this page shows the current
                Atlas data and editing is off. Reload the page to try again.
              </ReportLoadFailedBanner>
            )}
            {mode === "READ" && (
              <UsIdPublishedReportBanner publishedAt={presenter.publishedAt} />
            )}
          </>
        }
      >
        {effectiveInReview ? reviewModeLayout : regularLayout}
      </ParoleCaseProfileLayout>
    );
  },
);

function usePresenter({ caseDetail, config }: UsIdParoleCaseProfileProps) {
  const { firestoreStore, userStore } = useRootStore();
  return new ParoleBoardReportPresenter(
    firestoreStore,
    userStore,
    caseDetail,
    usIdReportAtlasData(caseDetail, config),
  );
}

/**
 * Shows a spinner while the PHI report loads, then the profile. A report that
 * fails to load still leaves the profile showing, read-only, rather than the
 * page's error.
 */
const ReportHydrator = observer(function ReportHydrator({
  hydratable,
  children,
}: {
  hydratable: Hydratable;
  children: ReactNode;
}) {
  if (hydrationFailure(hydratable)) return <>{children}</>;
  return <ModelHydrator hydratable={hydratable}>{children}</ModelHydrator>;
});

/**
 * Idaho's Parole case profile. For a PHI with usIdParoleBoardReports on, it
 * loads the resident's PHI report before rendering, and its sections take
 * their mode and data from ParoleBoardReportPresenter. If the report fails to
 * load, the profile shows today's read-only sections under a banner.
 *
 * @param caseDetail - The case to show.
 * @param config - Idaho's paroleConfig, for its conduct classification colors
 *   and risk assessment tool set.
 */
export const UsIdParoleCaseProfile = withPresenterManager({
  usePresenter,
  ManagedComponent: UsIdParoleCaseProfileContents,
  managerIsObserver: false,
  HydratorComponent: ReportHydrator,
});
