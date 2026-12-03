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

import { formatIsoDate } from "~@time-calculation/common";
import { palette, spacing, typography } from "~design-system";
import { pluralize } from "~utils";

import {
  UsNvEnhancement as Enhancement,
  UsNvSentence as Sentence,
} from "../types";
import { formatTerm, SENTENCE_STATUS_LABELS } from "../utils/formatting";

const Card = styled.article`
  background: ${palette.white};
  border: 1px solid ${palette.slate30};
  border-radius: ${rem(8)};
  padding: ${rem(14)} ${rem(spacing.md)};
`;

export const ControllingBanner = styled.div`
  ${typography.Sans14}

  background: ${palette.pine3};
  border-radius: ${rem(6)} ${rem(6)} 0 0;
  color: ${palette.white};
  font-weight: 700;
  margin: -${rem(14)} -${rem(spacing.md)} ${rem(12)};
  padding: ${rem(7)} ${rem(14)};
`;

const Summary = styled.div`
  align-items: flex-start;
  display: flex;
  gap: ${rem(12)};
`;

const Sequence = styled.span`
  ${typography.Sans14}

  align-items: center;
  background: ${palette.slate10};
  border-radius: 50%;
  display: inline-flex;
  flex: none;
  font-weight: 700;
  height: ${rem(26)};
  justify-content: center;
  width: ${rem(26)};
`;

const Offense = styled.div`
  align-items: baseline;
  display: flex;
  flex: 1 1 auto;
  flex-wrap: wrap;
  gap: ${rem(spacing.xs)} ${rem(10)};
  min-width: 0;
`;

const OffenseName = styled.span`
  ${typography.Sans16}

  color: ${palette.pine1};
  font-weight: 600;
`;

const Caption = styled.span`
  ${typography.Sans14}

  color: ${palette.slate70};
`;

const Tag = styled.span`
  ${typography.Sans12}

  border: 1px solid ${palette.slate30};
  border-radius: ${rem(999)};
  font-weight: 600;
  padding: ${rem(1)} ${rem(spacing.sm)};
`;

const ToggleButton = styled.button`
  background: transparent;
  border: 0;
  color: ${palette.pine1};
  cursor: pointer;
  flex: none;
`;

const Details = styled.dl`
  ${typography.Sans14}

  display: grid;
  gap: ${rem(10)};
  grid-template-columns: repeat(auto-fill, minmax(${rem(130)}, 1fr));
  margin: ${rem(12)} 0 0;
`;

const Term = styled.dt`
  ${typography.Sans12}

  color: ${palette.slate70};
`;

const Definition = styled.dd`
  margin: ${rem(2)} 0 0;
`;

const Nested = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.sm)};
  margin-left: ${rem(spacing.lg)};
  margin-top: ${rem(spacing.sm)};
`;

function SentenceDetails({ sentence }: { sentence: Sentence | Enhancement }) {
  const detailRows: Array<[string, string]> = [
    ["Min. term", formatTerm(sentence.minTerm)],
    ["Max. term", formatTerm(sentence.maxTerm)],
    ["Begin date", formatIsoDate(sentence.beginDate)],
    ["Jail credit", pluralize(sentence.jailCreditDays, "day")],
  ];
  const consecutiveTo = sentence.consecutiveToSequenceNumbers;
  if (consecutiveTo.length > 0) {
    const noun = consecutiveTo.length === 1 ? "Sentence" : "Sentences";
    detailRows.push(["Consec. to", `${noun} ${consecutiveTo.join(", ")}`]);
  }
  detailRows.push([
    "Min. term eligible",
    sentence.isMinTermEligible ? "Yes" : "No",
  ]);

  return (
    <Details>
      {detailRows.map(([term, definition]) => (
        <div key={term}>
          <Term>{term}</Term>
          <Definition>{definition}</Definition>
        </div>
      ))}
    </Details>
  );
}

/**
 * One sentence, collapsed to its offense and case number until opened, with
 * any enhancements nested beneath it.
 *
 * @param isInitiallyOpen Whether the card starts open, as a controlling
 * sentence's does.
 */
export function SentenceCard({
  sentence,
  isEnhancement = false,
  isInitiallyOpen = false,
}: {
  sentence: Sentence | Enhancement;
  isEnhancement?: boolean;
  isInitiallyOpen?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(isInitiallyOpen);

  return (
    <div>
      <Card aria-label={`Sentence ${sentence.sequenceNumber}`}>
        {sentence.isControllingPexd && (
          <ControllingBanner>▸ Controlling sentence</ControllingBanner>
        )}
        <Summary>
          <Sequence aria-hidden>{sentence.sequenceNumber}</Sequence>
          <Offense>
            {isEnhancement && <Tag>ENHANCEMENT</Tag>}
            <OffenseName>{sentence.offenseDescription}</OffenseName>
            <Caption>
              NOC {sentence.offenseCode} · {sentence.statute}
            </Caption>
            {sentence.status !== "ACTIVE" && (
              <Tag>{SENTENCE_STATUS_LABELS[sentence.status]}</Tag>
            )}
          </Offense>
          <Caption>Case # {sentence.caseNumber}</Caption>
          <ToggleButton
            type="button"
            aria-expanded={isOpen}
            aria-label={`${isOpen ? "Hide" : "Show"} details for Sentence ${sentence.sequenceNumber}`}
            onClick={() => setIsOpen(!isOpen)}
          >
            <span aria-hidden>{isOpen ? "−" : "+"}</span>
          </ToggleButton>
        </Summary>
        {isOpen && <SentenceDetails sentence={sentence} />}
      </Card>
      {sentence.enhancements.length > 0 && (
        <Nested>
          {sentence.enhancements.map((enhancement) => (
            <SentenceCard
              key={enhancement.sequenceNumber}
              sentence={enhancement}
              isEnhancement
            />
          ))}
        </Nested>
      )}
    </div>
  );
}
