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
import { useState } from "react";
import styled from "styled-components";

import { palette, spacing, typography } from "~design-system";
import { pluralize } from "~utils";

import { UsNvSentence as Sentence } from "../types";
import { formatOrDash } from "../utils/formatting";
import { EnhancementCard } from "./EnhancementCard";
import {
  DetailColumns,
  formatOffenseCaption,
  OffenseDetails,
  SentenceTerms,
  StatusBadge,
} from "./SentenceDetails";

const Card = styled.article`
  background: ${palette.white};
  border: 1px solid ${palette.slate20};
  border-radius: ${rem(8)};
  padding: ${rem(spacing.md)};
`;

export const ControllingBanner = styled.div`
  ${typography.Sans14}

  background: ${palette.pine3};
  border-radius: ${rem(6)} ${rem(6)} 0 0;
  color: ${palette.white};
  font-weight: 700;
  margin: -${rem(spacing.md)} -${rem(spacing.md)} ${rem(12)};
  padding: ${rem(7)} ${rem(14)};
`;

const Summary = styled.div`
  align-items: flex-start;
  display: flex;
  gap: ${rem(12)};
`;

const Sequence = styled.span`
  ${typography.Sans12}

  align-items: center;
  background: ${palette.slate10};
  border-radius: 50%;
  color: ${palette.slate80};
  display: inline-flex;
  flex: none;
  height: ${rem(24)};
  justify-content: center;
  width: ${rem(24)};
`;

const Offense = styled.div`
  flex: 1 1 auto;
  min-width: 0;
`;

const TitleRow = styled.div`
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: ${rem(spacing.sm)};
`;

const OffenseName = styled.span`
  ${typography.Sans16}

  color: ${palette.pine1};
`;

const Caption = styled.div`
  ${typography.Sans12}

  color: ${palette.slate80};
  margin-top: ${rem(spacing.xs)};
`;

const CaseNumber = styled.span`
  ${typography.Sans12}

  color: ${palette.slate80};
  flex: none;
`;

const ToggleButton = styled.button`
  ${typography.Sans16}

  background: transparent;
  border: 0;
  color: ${palette.pine1};
  cursor: pointer;
  flex: none;
  line-height: 1;
  padding: 0 ${rem(spacing.xs)};
`;

const Body = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.md)};
  margin-top: ${rem(spacing.md)};
`;

/**
 * One sentence, collapsed to its offense, status, and case number until
 * opened to show its terms and the enhancements that add to it.
 *
 * @param isInitiallyOpen Whether the card starts open, as a controlling
 * sentence's does.
 */
export function SentenceCard({
  sentence,
  isInitiallyOpen = false,
}: {
  sentence: Sentence;
  isInitiallyOpen?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(isInitiallyOpen);
  const { enhancements } = sentence;
  const caption = [
    formatOffenseCaption(sentence),
    enhancements.length > 0 &&
      `with ${pluralize(enhancements.length, "enhancement")}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Card aria-label={`Sentence ${sentence.sequenceNumber}`}>
      {sentence.isControllingPexd && (
        <ControllingBanner>▸ Controlling sentence</ControllingBanner>
      )}
      <Summary>
        <Sequence aria-hidden>{sentence.sequenceNumber}</Sequence>
        <Offense>
          <TitleRow>
            <OffenseName>
              {formatOrDash(sentence.offenseDescription)}
            </OffenseName>
            <StatusBadge status={sentence.status} />
          </TitleRow>
          {caption && <Caption>{caption}</Caption>}
        </Offense>
        <CaseNumber>Case # {formatOrDash(sentence.caseNumber)}</CaseNumber>
        <ToggleButton
          type="button"
          aria-expanded={isOpen}
          aria-label={`${isOpen ? "Hide" : "Show"} details for Sentence ${sentence.sequenceNumber}`}
          onClick={() => setIsOpen(!isOpen)}
        >
          <span aria-hidden>{isOpen ? "−" : "+"}</span>
        </ToggleButton>
      </Summary>
      {isOpen && (
        <Body>
          <DetailColumns>
            <SentenceTerms sentence={sentence} />
            <OffenseDetails sentence={sentence} />
          </DetailColumns>
          {enhancements.map((enhancement) => (
            <EnhancementCard
              key={enhancement.sequenceNumber}
              enhancement={enhancement}
              sentenceNumber={sentence.sequenceNumber}
            />
          ))}
        </Body>
      )}
    </Card>
  );
}
