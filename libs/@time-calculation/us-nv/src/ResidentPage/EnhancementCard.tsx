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

import { rem } from "polished";
import styled from "styled-components";

import { palette, spacing, typography } from "~design-system";

import { UsNvEnhancement as Enhancement } from "../types";
import { formatOrDash } from "../utils/formatting";
import {
  formatOffenseCaption,
  SentenceTerms,
  StatusBadge,
  UppercaseLabel,
} from "./SentenceDetails";

const Nested = styled.div`
  padding-left: ${rem(52)};
  position: relative;

  /* Joins the card to the sentence it adds to. */
  &::before {
    border-bottom: 1px solid ${palette.slate30};
    border-left: 1px solid ${palette.slate30};
    content: "";
    height: ${rem(40)};
    left: ${rem(12)};
    position: absolute;
    top: 0;
    width: ${rem(40)};
  }
`;

const Card = styled.article`
  border: 1px solid ${palette.slate20};
  border-radius: ${rem(6)};
  max-width: ${rem(400)};
  padding: ${rem(12)};
`;

const TitleRow = styled.div`
  align-items: baseline;
  display: flex;
  gap: ${rem(spacing.sm)};
  justify-content: space-between;
`;

const Title = styled.span`
  ${typography.Sans16}

  color: ${palette.pine1};
`;

const Caption = styled.div`
  ${typography.Sans12}

  align-items: center;
  color: ${palette.slate80};
  display: flex;
  flex-wrap: wrap;
  gap: ${rem(spacing.sm)};
  margin: ${rem(spacing.xs)} 0;
`;

const Relation = styled.p`
  ${typography.Sans12}

  color: ${palette.slate80};
  margin: 0 0 ${rem(spacing.sm)};
`;

/**
 * An enhancement, in a card joined to the sentence it adds to, with its own
 * terms.
 *
 * @param enhancement The enhancement.
 * @param sentenceNumber The sequence number of the sentence it adds to.
 */
export function EnhancementCard({
  enhancement,
  sentenceNumber,
}: {
  enhancement: Enhancement;
  sentenceNumber: number;
}) {
  const runs = enhancement.consecutiveToSequenceNumbers.includes(sentenceNumber)
    ? "runs consecutive to it"
    : "runs concurrent with it";

  return (
    <Nested>
      <Card aria-label={`Enhancement ${enhancement.sequenceNumber}`}>
        <TitleRow>
          <Title>
            {enhancement.sequenceNumber}.{" "}
            {formatOrDash(enhancement.offenseDescription)}
          </Title>
          <UppercaseLabel>Enhancement</UppercaseLabel>
        </TitleRow>
        <Caption>
          {formatOffenseCaption(enhancement)}
          <StatusBadge status={enhancement.status} />
        </Caption>
        <Relation>
          Adds to Sentence {sentenceNumber} and {runs}
        </Relation>
        <SentenceTerms sentence={enhancement} />
      </Card>
    </Nested>
  );
}
