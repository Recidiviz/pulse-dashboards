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

import "react-loading-skeleton/dist/skeleton.css";

import { spacing, typography } from "@recidiviz/design-system";
import { ErrorBoundary, FallbackRender } from "@sentry/react";
import { QueryErrorResetBoundary } from "@tanstack/react-query";
import { observer } from "mobx-react-lite";
import { rem } from "polished";
import React, { Suspense, useState } from "react";
import Skeleton from "react-loading-skeleton";
import styled from "styled-components";

import { Button, palette } from "~design-system";

import { useFeatureVariants } from "../../components/StoreProvider";
import { Link } from "../Link";
import { workflowsUrl } from "../views";
import {
  DetailsHeading,
  DetailsSection,
} from "../WorkflowsJusticeInvolvedPersonProfile/styles";
import { ResidentProfileProps } from "../WorkflowsJusticeInvolvedPersonProfile/types";
import { formatAssessmentDate, usePastClassificationList } from "./api";
import {
  classificationTypeLabel,
  pastClassificationsConfigFor,
  PastClassificationsStateConfig,
} from "./config";
import { PAST_CLASSIFICATIONS_TITLE } from "./copy";

// With more rows than this, the list starts collapsed to two rows.
const MAX_ROWS_BEFORE_COLLAPSING = 3;
const COLLAPSED_ROW_COUNT = 2;

const Table = styled.table.attrs({ className: "fs-exclude" })`
  ${typography.Sans14};
  width: 100%;
  border: 1px solid ${palette.slate20};
  border-collapse: collapse;
  color: ${palette.slate85};
`;

const HeaderCell = styled.th`
  padding: ${rem(spacing.sm)} ${rem(spacing.md)};
  background: ${palette.marble3};
  border-bottom: 1px solid ${palette.slate20};
  color: ${palette.slate80};
  font-weight: 600;
  text-align: left;
  white-space: nowrap;
`;

const Cell = styled.td`
  padding: ${rem(spacing.sm)} ${rem(spacing.md)};
  border-top: 1px solid ${palette.slate10};
  white-space: nowrap;
`;

// The only column that wraps, so a long type label fits the side panel. It
// wraps between words; break-word splits a word only if it can't fit alone.
const TypeCell = styled(Cell)`
  width: 100%;
  white-space: normal;
  overflow-wrap: break-word;
`;

const ViewCell = styled(Cell)`
  text-align: right;
`;

const ViewLink = styled(Link)`
  color: ${palette.pine4};
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
`;

const EmptyCopy = styled.dd`
  color: ${palette.slate80};
`;

const ToggleButton = styled(Button).attrs({ kind: "link" })`
  margin-top: ${rem(spacing.sm)};
`;

type PastClassificationsContentProps = ResidentProfileProps & {
  config: PastClassificationsStateConfig;
};

const PastClassificationsContent = observer(
  function PastClassificationsContent({
    resident,
    config,
  }: PastClassificationsContentProps): React.ReactElement {
    const { data: rows } = usePastClassificationList(resident.externalId);
    const [expanded, setExpanded] = useState(false);

    if (rows.length === 0) {
      return <EmptyCopy>No past pilot classifications</EmptyCopy>;
    }

    const collapsible = rows.length > MAX_ROWS_BEFORE_COLLAPSING;
    const visibleRows =
      collapsible && !expanded ? rows.slice(0, COLLAPSED_ROW_COUNT) : rows;

    return (
      <dd>
        <Table>
          <thead>
            <tr>
              <HeaderCell>Date</HeaderCell>
              <HeaderCell>Type</HeaderCell>
              <HeaderCell>Actual level</HeaderCell>
              <HeaderCell aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => {
              const date = formatAssessmentDate(row.assessmentDate);
              return (
                <tr key={row.id}>
                  <Cell>{date}</Cell>
                  <TypeCell>
                    {classificationTypeLabel(config, row.classificationType)}
                  </TypeCell>
                  <Cell>{row.actualLevel}</Cell>
                  <ViewCell>
                    <ViewLink
                      to={workflowsUrl("pastClassification", {
                        justiceInvolvedPersonId: resident.pseudonymizedId,
                        classificationId: row.id,
                      })}
                      aria-label={`View past classification from ${date}`}
                    >
                      View
                    </ViewLink>
                  </ViewCell>
                </tr>
              );
            })}
          </tbody>
        </Table>
        {collapsible && (
          <ToggleButton
            aria-expanded={expanded}
            onClick={() => setExpanded((e) => !e)}
          >
            {expanded
              ? "Show fewer"
              : `Show ${rows.length - COLLAPSED_ROW_COUNT} more`}
          </ToggleButton>
        )}
      </dd>
    );
  },
);

function PastClassificationsSkeleton(): React.ReactElement {
  return (
    <dd aria-busy="true" aria-label={`Loading ${PAST_CLASSIFICATIONS_TITLE}`}>
      <Skeleton count={2} height={32} />
    </dd>
  );
}

const errorFallback: FallbackRender = ({ resetError }) => (
  <EmptyCopy>
    {PAST_CLASSIFICATIONS_TITLE} could not be loaded.{" "}
    <Button kind="link" onClick={resetError}>
      Try again
    </Button>
  </EmptyCopy>
);

/**
 * A resident's classifications completed in Recidiviz, newest first, each
 * linking to its read-only form. It renders only with the pastClassifications
 * feature variant and in a state the Classification module serves.
 */
export const PastClassifications = observer(function PastClassifications({
  resident,
}: ResidentProfileProps): React.ReactElement | null {
  const { pastClassifications } = useFeatureVariants();
  const config = pastClassificationsConfigFor(resident.stateCode);
  if (!pastClassifications || !config) return null;

  return (
    <DetailsSection>
      <DetailsHeading>{PAST_CLASSIFICATIONS_TITLE}</DetailsHeading>
      {/* Keyed so switching residents in the side panel starts fresh. */}
      <QueryErrorResetBoundary>
        {({ reset }) => (
          <ErrorBoundary
            key={resident.pseudonymizedId}
            onReset={reset}
            fallback={errorFallback}
          >
            <Suspense fallback={<PastClassificationsSkeleton />}>
              <PastClassificationsContent resident={resident} config={config} />
            </Suspense>
          </ErrorBoundary>
        )}
      </QueryErrorResetBoundary>
    </DetailsSection>
  );
});
