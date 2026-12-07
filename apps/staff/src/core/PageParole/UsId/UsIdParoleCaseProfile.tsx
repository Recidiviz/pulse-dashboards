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
import { Fragment, ReactNode, useEffect, useState } from "react";
import styled, { css } from "styled-components";

import { ParoleCase } from "~datatypes";
import { Button, palette, spacing, typography } from "~design-system";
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
  ParoleBoardReportPresenter,
  reportRowFor,
} from "../../../ParoleStore/presenters/ParoleBoardReportPresenter";
import { resolveCommunityReentryPlan } from "../../../ParoleStore/report/communityReentryPlan";
import { resolveCriminalHistory } from "../../../ParoleStore/report/criminalHistory";
import { resolveDescriptionOfCrimes } from "../../../ParoleStore/report/descriptionOfCrimes";
import { resolveHearingHistory } from "../../../ParoleStore/report/hearingHistory";
import { resolveOffenseInformation } from "../../../ParoleStore/report/offenseInformation";
import { resolvePastActions } from "../../../ParoleStore/report/pastActions";
import { resolvePersonalHistory } from "../../../ParoleStore/report/personalHistory";
import { resolveSummary } from "../../../ParoleStore/report/summary";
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
  ParoleFactLabel,
  ParoleFactStack,
  ParoleSectionCard,
  ParoleSectionTitle,
  ParoleSmallFactValue,
  ParoleSubsectionCaption,
} from "../components/ParoleCaseProfileStyles";
import { SectionAnchor } from "../components/SectionAnchor";
import {
  formatDateLong,
  FullWidthHr,
  PAROLE_SECTION_IDS,
  scrollToSection,
  StickyNavSentinel,
} from "../components/shared";
import { institutionalHistoryReport } from "../components/US_ID/institutionalHistoryReport";
import { AUTOSAVE_FAILED_MESSAGE } from "../components/US_ID/report/constants";
import { UsIdCommunityReentryPlanSection } from "../components/US_ID/UsIdCommunityReentryPlanSection";
import { UsIdCriminalHistorySection } from "../components/US_ID/UsIdCriminalHistorySection";
import { UsIdDescriptionOfCrimesSection } from "../components/US_ID/UsIdDescriptionOfCrimesSection";
import { UsIdHearingHistorySection } from "../components/US_ID/UsIdHearingHistorySection";
import { UsIdInstitutionalHistorySection } from "../components/US_ID/UsIdInstitutionalHistorySection";
import { UsIdOffenseHistorySection } from "../components/US_ID/UsIdOffenseHistorySection";
import { UsIdParoleSidebar } from "../components/US_ID/UsIdParoleSidebar";
import { UsIdPastActionsSection } from "../components/US_ID/UsIdPastActionsSection";
import { UsIdPersonalHistorySection } from "../components/US_ID/UsIdPersonalHistorySection";
import { usIdMissingRequiredFields } from "../components/US_ID/usIdRequiredFields";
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

const PrevButton = styled(Button).attrs({ kind: "secondary", shape: "block" })`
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
  padding: ${rem(spacing.lg)};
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
  padding-top: 0px;

  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.md)};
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

const PublishButton = styled(Button).attrs({ shape: "block" })`
  && {
    min-width: ${rem(108)};
    min-height: ${rem(40)};
    padding: 0 ${rem(spacing.lg)};
  }
`;

const SignButton = styled(Button).attrs({ shape: "block" })`
  && {
    max-width: ${rem(100)};
    padding: 0 ${rem(spacing.lg)};
  }
`;

const SignSectionInput = styled.input`
  max-width: ${rem(310)};
  padding: ${rem(spacing.sm)};
`;

const Label = styled.label`
  ${typography.Sans16}
  color: ${palette.slate85};
  margin-bottom: 0;
`;

const ErrorText = styled.div`
  ${typography.Sans12}
  color: ${palette.signal.error};
`;

const UsIdParoleCaseProfileContents = observer(
  function UsIdParoleCaseProfileContents({
    caseDetail,
    config,
    presenter,
  }: UsIdParoleCaseProfileProps & { presenter: ParoleBoardReportPresenter }) {
    const { mode } = presenter;
    const [inReviewMode, setInReviewMode] = useState(false);
    const effectiveInReview = inReviewMode && mode === "EDIT";
    const effectiveMode = effectiveInReview ? "READ" : mode;
    const { usIdParoleBoardReports } = useFeatureVariants();
    const sections = SECTION_NAV.filter((entry) => mode || !entry.reportOnly);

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
          <PrevButton
            onClick={() => setInReviewMode(false)}
            disabled={!effectiveInReview}
          >
            Previous
          </PrevButton>
          <ReviewButton
            onClick={() => setInReviewMode(true)}
            disabled={effectiveInReview}
          >
            Review Report
          </ReviewButton>
        </ReviewButtonsContainer>
      ) : undefined;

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
              effectiveMode && {
                mode: effectiveMode,
                section: resolveOffenseInformation(
                  caseDetail.offenseHistory.offenses,
                  presenter.report?.sections.offenseInformation,
                ),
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
              }
            }
          />
        ),
      },
      {
        anchorId: PAROLE_SECTION_IDS.pastActions,
        element: effectiveMode ? (
          <UsIdPastActionsSection
            mode={effectiveMode}
            pastActions={resolvePastActions(
              presenter.report?.sections.pastActions,
            )}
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
          />
        ) : null,
      },
      {
        anchorId: PAROLE_SECTION_IDS.descriptionOfCrimes,
        element: effectiveMode ? (
          <UsIdDescriptionOfCrimesSection
            mode={effectiveMode}
            section={resolveDescriptionOfCrimes(
              caseDetail.offenseHistory.offenses,
              presenter.report?.sections.descriptionOfCrimes,
            )}
            onSave={(row, field, value) =>
              presenter.setRowValues("descriptionOfCrimes", reportRowFor(row), {
                [field]: value,
              })
            }
            onRemove={(row) => presenter.removeRow("descriptionOfCrimes", row)}
          />
        ) : null,
      },
      {
        anchorId: PAROLE_SECTION_IDS.institutionalHistory,
        element: (
          <UsIdInstitutionalHistorySection
            caseDetail={caseDetail}
            config={config}
            report={
              effectiveMode &&
              institutionalHistoryReport(
                effectiveMode,
                presenter,
                caseDetail,
                config,
              )
            }
          />
        ),
      },
      {
        anchorId: PAROLE_SECTION_IDS.criminalHistory,
        element: effectiveMode ? (
          <UsIdCriminalHistorySection
            mode={effectiveMode}
            history={resolveCriminalHistory(
              presenter.report?.sections.criminalHistory,
            )}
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
            onRemoveCase={(row) => presenter.removeRow("criminalHistory", row)}
          />
        ) : null,
      },
      {
        anchorId: PAROLE_SECTION_IDS.personalHistory,
        element: effectiveMode ? (
          <UsIdPersonalHistorySection
            mode={effectiveMode}
            history={resolvePersonalHistory(
              presenter.report?.sections.personalHistory,
            )}
            onSave={(field, value) =>
              presenter.setFieldValue("personalHistory", field, value)
            }
            // Atlas has no substance use rows, so every row is one the
            // PHI added.
            onSaveSubstance={(rowId, changes) =>
              presenter.setRowValues(
                "personalHistory",
                { id: rowId, source: "PHI" },
                changes,
              )
            }
            onRemoveSubstance={(row) =>
              presenter.removeRow("personalHistory", row)
            }
          />
        ) : null,
      },
      {
        anchorId: PAROLE_SECTION_IDS.hearingHistory,
        element: (
          <UsIdHearingHistorySection
            hearingHistory={caseDetail.hearingHistory ?? []}
            report={
              effectiveMode && {
                mode: effectiveMode,
                section: resolveHearingHistory(
                  caseDetail.hearingHistory ?? [],
                  presenter.report?.sections.hearingHistory,
                ),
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
        element: effectiveMode ? (
          <UsIdCommunityReentryPlanSection
            mode={effectiveMode}
            plan={resolveCommunityReentryPlan(
              presenter.report?.sections.communityReentryPlan,
            )}
            onSave={(field, value) =>
              presenter.setFieldValue("communityReentryPlan", field, value)
            }
          />
        ) : null,
      },
      {
        anchorId: PAROLE_SECTION_IDS.summary,
        element: effectiveMode ? (
          <UsIdSummarySection
            mode={effectiveMode}
            summary={resolveSummary(presenter.report?.sections.summary)}
            onSaveSummary={(value) =>
              presenter.setFieldValue("summary", "summary", value)
            }
            onSaveWaiver={(value) =>
              presenter.setFieldValue("summary", "fourthAmendmentWaiver", value)
            }
          />
        ) : null,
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

    const [signSaveState, setSignSaveState] = useState<
      "PENDING" | "FAIL" | undefined
    >(undefined);
    const [name, setName] = useState<string | undefined>(
      presenter.report?.signature?.name,
    );
    const [title, setTitle] = useState<string | undefined>(
      presenter.report?.signature?.title ?? "PHI",
    );

    // Publish Report stays disabled until the PHI fills in every required
    // field and signs. It has no action yet; OBT-56734 connects it.
    const hasMissingFields =
      effectiveInReview &&
      usIdMissingRequiredFields(caseDetail, config, presenter.report).length >
        0;

    // Firestore sends a Timestamp, and tests and offline fixtures a Date.
    const signedAt = presenter.report?.signature?.signedAt;
    const dateSigned =
      signedAt && (signedAt instanceof Date ? signedAt : signedAt.toDate());
    const cannotSign = !name?.trim() || !title?.trim();
    const handleSign = async () => {
      if (cannotSign || name === undefined || title === undefined) return;
      setSignSaveState("PENDING");
      try {
        await presenter.setSignature(name.trim(), title.trim());
        setSignSaveState(undefined);
      } catch {
        setSignSaveState("FAIL");
      }
    };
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
                      Clicking "Publish Report" will share this report with
                      Commissioners
                    </ParoleSubsectionCaption>
                  </div>
                  <PublishButton disabled={hasMissingFields}>
                    Publish Report
                  </PublishButton>
                </PublishSection>
              </SharedColumnHeaderContent>
            </SharedColumnStickyHeader>
            <SharedColumnBody>
              {reportSections.flatMap((section) => {
                if (section.element === null) return [];

                return [
                  <Fragment key={section.anchorId}>
                    <FullWidthHr />
                    <SectionAnchor
                      $additionalBuffer={120}
                      id={section.anchorId}
                    >
                      <SharedColumnBodySection>
                        {section.element}
                      </SharedColumnBodySection>
                    </SectionAnchor>
                  </Fragment>,
                ];
              })}
            </SharedColumnBody>
          </SharedColumnParoleCard>
        </SectionAnchor>
        <ParoleSectionCard>
          <ParoleSectionTitle>Signature</ParoleSectionTitle>
          <Label htmlFor={"signature-name"}>Investigator Signature</Label>
          <SignSectionInput
            placeholder={"Type your full name"}
            type={"text"}
            id={"signature-name"}
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {dateSigned && (
            <ParoleFactStack>
              <ParoleFactLabel>Date signed</ParoleFactLabel>
              <ParoleSmallFactValue>
                {formatDateLong(dateSigned)}
              </ParoleSmallFactValue>
            </ParoleFactStack>
          )}
          <Label htmlFor={"signature-title"}>Title</Label>
          <SignSectionInput
            placeholder={"PHI"}
            type={"text"}
            id={"signature-title"}
            maxLength={100}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <SignButton
            onClick={handleSign}
            disabled={cannotSign || signSaveState === "PENDING"}
          >
            Sign
          </SignButton>

          {signSaveState === "FAIL" && (
            <ErrorText role="alert">{AUTOSAVE_FAILED_MESSAGE}</ErrorText>
          )}
        </ParoleSectionCard>
      </>
    );

    return (
      <ParoleCaseProfileLayout
        sidebar={
          <CaseProfileSidebar
            caseDetail={caseDetail}
            sections={sections}
            navSectionControls={reviewModeControls}
          >
            <UsIdParoleSidebar caseDetail={caseDetail} config={config} />
          </CaseProfileSidebar>
        }
        beforeReport={
          presenter.reportFailedToLoad && (
            <ReportLoadFailedBanner>
              We couldn’t load the PHI report, so this page shows the current
              Atlas data and editing is off. Reload the page to try again.
            </ReportLoadFailedBanner>
          )
        }
      >
        {effectiveInReview ? reviewModeLayout : regularLayout}
      </ParoleCaseProfileLayout>
    );
  },
);

function usePresenter({ caseDetail }: UsIdParoleCaseProfileProps) {
  const { firestoreStore, userStore } = useRootStore();
  return new ParoleBoardReportPresenter(firestoreStore, userStore, caseDetail);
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
