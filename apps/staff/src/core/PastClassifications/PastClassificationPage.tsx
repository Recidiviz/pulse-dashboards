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

import { spacing, typography } from "@recidiviz/design-system";
import { ErrorBoundary, FallbackRender } from "@sentry/react";
import { QueryErrorResetBoundary } from "@tanstack/react-query";
import { observer } from "mobx-react-lite";
import { rem } from "polished";
import React, { Suspense } from "react";
import { useParams } from "react-router-dom";
import styled from "styled-components";

import { Button, palette } from "~design-system";

import Loading from "../../components/Loading";
import NotFound from "../../components/NotFound";
import {
  useFeatureVariants,
  useRootStore,
} from "../../components/StoreProvider";
import { formatWorkflowsDate } from "../../utils/formatStrings";
import { Resident } from "../../WorkflowsStore/Resident";
import {
  ShadedSidebarTableCell,
  SidebarTable,
  SidebarTableCell,
  SidebarTableRow,
} from "../WorkflowsJusticeInvolvedPersonProfile/styles";
import { WorkflowsNavLayout } from "../WorkflowsLayouts";
import {
  formatAssessmentDate,
  isNotFoundError,
  usePastClassification,
} from "./api";
import {
  classificationTypeLabel,
  pastClassificationsConfigFor,
  PastClassificationsStateConfig,
} from "./config";

const Heading = styled.h1`
  ${typography.Serif24};
  color: ${palette.pine2};
  margin: ${rem(spacing.lg)} 0 ${rem(spacing.xs)};
`;

const Subtitle = styled.p`
  ${typography.Sans14};
  color: ${palette.slate80};
`;

const Message = styled.p`
  ${typography.Sans16};
  color: ${palette.slate80};
  margin-top: ${rem(spacing.lg)};
`;

const NOT_FOUND_COPY = "This classification could not be found.";

type ContentProps = {
  resident: Resident;
  classificationId: string;
  config: PastClassificationsStateConfig;
};

const PastClassificationContent = observer(function PastClassificationContent({
  resident,
  classificationId,
  config,
}: ContentProps): React.ReactElement {
  const { data: form } = usePastClassification(classificationId);

  // A form id from another resident's URL must not render under this one.
  if (form.personExternalId !== resident.externalId) {
    return <Message>{NOT_FOUND_COPY}</Message>;
  }

  const rows = [
    {
      label: "Assessment date",
      value: formatAssessmentDate(form.assessmentDate),
    },
    { label: "Calculated level", value: form.calculatedLevel },
    { label: "Actual level", value: form.actualLevel },
    ...(form.totalScore === null
      ? []
      : [{ label: "Total score", value: String(form.totalScore) }]),
  ];

  const summaryTable = (
    <>
      <Subtitle>
        Completed {formatWorkflowsDate(form.completedAt)}. This form is
        read-only.
      </Subtitle>
      <SidebarTable>
        <tbody>
          {rows.map(({ label, value }) => (
            <SidebarTableRow key={label}>
              <ShadedSidebarTableCell>{label}</ShadedSidebarTableCell>
              <SidebarTableCell>{value}</SidebarTableCell>
            </SidebarTableRow>
          ))}
        </tbody>
      </SidebarTable>
    </>
  );
  const { ReadOnlyView } = config;

  return (
    <>
      <Heading>
        {classificationTypeLabel(config, form.classificationType)}{" "}
        classification
      </Heading>
      {ReadOnlyView ? (
        <ReadOnlyView form={form} resident={resident} fallback={summaryTable} />
      ) : (
        summaryTable
      )}
    </>
  );
});

const errorFallback: FallbackRender = ({ error, resetError }) =>
  isNotFoundError(error) ? (
    <Message>{NOT_FOUND_COPY}</Message>
  ) : (
    <Message>
      This classification could not be loaded.{" "}
      <Button kind="link" onClick={resetError}>
        Try again
      </Button>
    </Message>
  );

/**
 * The read-only view of one completed classification, at the
 * pastClassification route. It shows the saved summary until the state's
 * read-only form preview renders the saved formData here.
 */
export const PastClassificationPage = observer(
  function PastClassificationPage(): React.ReactElement | null {
    const { pastClassifications } = useFeatureVariants();
    const {
      workflowsStore: { selectedPerson },
    } = useRootStore();
    const { justiceInvolvedPersonId, classificationId } = useParams();

    if (!pastClassifications || !classificationId) return <NotFound />;
    // Wait until Workflows has selected the resident in the URL.
    if (
      !(selectedPerson instanceof Resident) ||
      selectedPerson.pseudonymizedId !== justiceInvolvedPersonId
    )
      return null;
    const config = pastClassificationsConfigFor(selectedPerson.stateCode);
    if (!config) return <NotFound />;

    return (
      <WorkflowsNavLayout>
        <QueryErrorResetBoundary>
          {({ reset }) => (
            <ErrorBoundary
              key={classificationId}
              onReset={reset}
              fallback={errorFallback}
            >
              <Suspense fallback={<Loading />}>
                <PastClassificationContent
                  resident={selectedPerson}
                  classificationId={classificationId}
                  config={config}
                />
              </Suspense>
            </ErrorBoundary>
          )}
        </QueryErrorResetBoundary>
      </WorkflowsNavLayout>
    );
  },
);
