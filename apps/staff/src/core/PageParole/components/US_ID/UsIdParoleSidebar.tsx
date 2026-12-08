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

import { spacing } from "@recidiviz/design-system";
import { partition, uniqBy } from "lodash";
import { rem } from "polished";
import toast from "react-hot-toast";
import styled from "styled-components";

import {
  isParoleUnknownDate,
  PAROLE_UNKNOWN_TEXT,
  ParoleAlert,
  ParoleCase,
} from "~datatypes";
import { Icon, palette, typography } from "~design-system";

import CopyIcon from "../../../../assets/static/images/copy.svg?react";
import RedExclamationPoint from "../../../../assets/static/images/redExcalamation.svg?react";
import { formatDocId } from "../../../../ParoleStore/utils";
import { AssessmentsSidebarSection } from "../AssessmentsSidebarSection";
import {
  ParoleFactLabel,
  ParoleFactStack,
  ParoleIdentityBlock,
  ParoleIdentityDetail,
  ParoleIdentityDetails,
  ParolePersonName,
  ParoleSidebarTitle,
  ParoleSmallFactValue,
} from "../ParoleCaseProfileStyles";
import { ParoleGeneralInfoProps } from "../ParoleGeneralInfo";
import {
  calculateAge,
  FactRow,
  formatDate,
  formatMonth,
  FullWidthHr,
  Hr,
  StackedFactRow,
  StackedFacts,
} from "../shared";
import { UsIdInstantOffensesSection } from "./UsIdInstantOffensesSection";

const ReportStatusRow = styled(StackedFactRow)`
  align-items: center;
`;

const PersonalDetailsFields = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.md)};
`;

const DocIdRow = styled.div`
  display: flex;
  align-items: center;
`;

// A 24px square, so it meets the minimum target size, with the 12px icon
// 6px from the DOC #.
const CopyDocIdButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  width: ${rem(24)};
  height: ${rem(24)};
  padding: 0;
  border: none;
  border-radius: ${rem(spacing.xs / 2)};
  background: none;
  cursor: pointer;

  &:hover {
    background: ${palette.slate05};
  }
`;

/**
 * The resident's DOC #, with a button that copies the bare number to the
 * clipboard and confirms with a toast.
 *
 * @param displayId - The resident's DOC #, without the "DOC-" prefix.
 */
function UsIdDocId({ displayId }: { displayId: string }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(displayId);
      toast("DOC # copied");
    } catch {
      toast.error("Couldn't copy the DOC #");
    }
  };

  return (
    <DocIdRow>
      <ParoleIdentityDetail>{formatDocId(displayId)}</ParoleIdentityDetail>
      <CopyDocIdButton type="button" aria-label="Copy DOC #" onClick={copy}>
        <CopyIcon aria-hidden />
      </CopyDocIdButton>
    </DocIdRow>
  );
}

// Atlas's alert type for alerts the sidebar lists first, with a red icon.
const SECURITY_ALERT_TYPE = "Security";

const AlertList = styled.ul`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.sm)};
  margin: ${rem(12)} 0 0;
  padding: 0;
  list-style: none;
`;

const AlertItem = styled.li`
  ${typography.Sans14}
  display: flex;
  align-items: center;
  gap: ${rem(6)};
  color: ${palette.pine1};
`;

const SecurityAlertIcon = styled(RedExclamationPoint)`
  flex: none;
  width: ${rem(16)};
  height: ${rem(16)};
`;

/**
 * The resident's active alerts, listed under their facility. Security alerts
 * come first with a red icon, then the rest with a gold one, each group in
 * the backend's order. An alert that repeats, such as two Keep Separate
 * orders, shows once. Renders nothing when there are no alerts.
 *
 * @param alerts - The case's alerts.
 */
function UsIdAlerts({ alerts }: { alerts: Array<ParoleAlert> }) {
  const [securityAlerts, otherAlerts] = partition(
    uniqBy(alerts, "description"),
    (alert) => alert.type === SECURITY_ALERT_TYPE,
  );
  if (!securityAlerts.length && !otherAlerts.length) return null;

  return (
    <AlertList aria-label="Alerts">
      {securityAlerts.map(({ description }) => (
        <AlertItem key={description}>
          <SecurityAlertIcon aria-hidden data-testid="security-alert-icon" />
          {description}
        </AlertItem>
      ))}
      {otherAlerts.map(({ description }) => (
        <AlertItem key={description}>
          <Icon
            kind="WarningCircle"
            size={16}
            color={palette.data.gold1}
            aria-hidden
          />
          {description}
        </AlertItem>
      ))}
    </AlertList>
  );
}

/**
 * Idaho's Personal Details block
 *
 * @param caseDetail - The case whose resident to describe.
 */
function UsIdPersonalDetails({ caseDetail }: { caseDetail: ParoleCase }) {
  const isDobUnknown = isParoleUnknownDate(caseDetail.dob);
  const facts = [
    { label: "Gender", value: caseDetail.gender },
    {
      label: "Age",
      value: isDobUnknown ? PAROLE_UNKNOWN_TEXT : calculateAge(caseDetail.dob),
    },
    {
      label: "DOB",
      value: isDobUnknown ? PAROLE_UNKNOWN_TEXT : formatDate(caseDetail.dob),
    },
  ];

  return (
    <div>
      <ParoleSidebarTitle>Personal Details</ParoleSidebarTitle>
      <PersonalDetailsFields>
        <FactRow>
          {facts.map((fact) => (
            <ParoleFactStack key={fact.label}>
              <ParoleFactLabel>{fact.label}</ParoleFactLabel>
              <ParoleSmallFactValue>{fact.value}</ParoleSmallFactValue>
            </ParoleFactStack>
          ))}
        </FactRow>
        <UsIdInstantOffensesSection
          offenses={caseDetail.offenseHistory.offenses}
        />
      </PersonalDetailsFields>
    </div>
  );
}

/**
 * Idaho's case profile sidebar, from the resident's name down to the report's
 * status.
 *
 * @param phiReportsEnabled - Whether the PHI has usIdParoleBoardReports on,
 *   which adds the resident's active alerts, a button to copy the DOC #, how
 *   each assessment score moved from the one before, and the full date of a
 *   booked hearing. Without it, the hearing always shows as a month.
 * @param reportAuthor - The name the PHI signed the report with, or undefined
 *   until they sign it.
 * @param reportCompletedAt - When the PHI published the report, shown under
 *   Report Status, or undefined while there is no published report.
 */
export function UsIdParoleSidebar({
  caseDetail,
  config,
  phiReportsEnabled = false,
  reportAuthor,
  reportCompletedAt,
}: ParoleGeneralInfoProps & {
  phiReportsEnabled?: boolean;
  reportAuthor?: string;
  reportCompletedAt?: Date;
}) {
  const tools = config.riskAssessmentConfig?.tools ?? [];
  const { hearingDate } = caseDetail;
  let hearingLabel = "Not scheduled";
  if (hearingDate) {
    hearingLabel =
      phiReportsEnabled && !caseDetail.hearingDateIsPlaceholder
        ? formatDate(hearingDate)
        : formatMonth(hearingDate);
  }

  return (
    <>
      <ParoleIdentityBlock>
        <ParolePersonName>{caseDetail.name}</ParolePersonName>
        <ParoleIdentityDetails>
          {phiReportsEnabled ? (
            <UsIdDocId displayId={caseDetail.displayId} />
          ) : (
            <ParoleIdentityDetail>
              {formatDocId(caseDetail.displayId)}
            </ParoleIdentityDetail>
          )}
          <ParoleIdentityDetail>{caseDetail.custodyLevel}</ParoleIdentityDetail>
          <ParoleIdentityDetail>
            {caseDetail.currentFacility}
          </ParoleIdentityDetail>
        </ParoleIdentityDetails>
        {phiReportsEnabled && <UsIdAlerts alerts={caseDetail.alerts ?? []} />}
      </ParoleIdentityBlock>

      <FullWidthHr />

      <UsIdPersonalDetails caseDetail={caseDetail} />

      {tools.length > 0 && (
        <>
          <Hr />
          <AssessmentsSidebarSection
            riskAssessments={caseDetail.riskAssessments}
            tools={tools}
            showScoreChange={phiReportsEnabled}
          />
        </>
      )}

      <FullWidthHr />

      <div>
        <ParoleSidebarTitle>Report Status</ParoleSidebarTitle>
        <StackedFacts>
          <ReportStatusRow>
            <ParoleFactLabel>Report Type</ParoleFactLabel>
            <ParoleSmallFactValue>
              {caseDetail.hearingType}
            </ParoleSmallFactValue>
          </ReportStatusRow>
          {reportAuthor && (
            <ReportStatusRow>
              <ParoleFactLabel>Report Author</ParoleFactLabel>
              <ParoleSmallFactValue>{reportAuthor}</ParoleSmallFactValue>
            </ReportStatusRow>
          )}
          <ReportStatusRow>
            <ParoleFactLabel>Parole Board Hearing</ParoleFactLabel>
            <ParoleSmallFactValue>{hearingLabel}</ParoleSmallFactValue>
          </ReportStatusRow>
          {reportCompletedAt && (
            <ReportStatusRow>
              <ParoleFactLabel>Report Completed</ParoleFactLabel>
              <ParoleSmallFactValue>
                {formatDate(reportCompletedAt)}
              </ParoleSmallFactValue>
            </ReportStatusRow>
          )}
        </StackedFacts>
      </div>
    </>
  );
}
