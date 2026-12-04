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

import { useState } from "react";

import { pluralize } from "~utils";

import { UsNvSentence as Sentence } from "../types";
import { formatOrDash } from "../utils/formatting";
import { EnhancementCard } from "./EnhancementCard";
import {
  Body,
  Caption,
  Card,
  CaseNumber,
  ControllingBanner,
  Offense,
  OffenseName,
  Sequence,
  Summary,
  TitleRow,
  ToggleButton,
} from "./sentenceCardStyles";
import {
  DetailColumns,
  formatOffenseCaption,
  OffenseDetails,
  SentenceTerms,
  StatusBadge,
} from "./SentenceDetails";

/** A sentence's terms and offense details, then its enhancements' cards. */
export function SentenceBody({ sentence }: { sentence: Sentence }) {
  return (
    <>
      <DetailColumns>
        <SentenceTerms sentence={sentence} />
        <OffenseDetails sentence={sentence} />
      </DetailColumns>
      {sentence.enhancements.map((enhancement) => (
        <EnhancementCard
          key={enhancement.sequenceNumber}
          enhancement={enhancement}
          sentenceNumber={sentence.sequenceNumber}
        />
      ))}
    </>
  );
}

/**
 * Returns the line under a sentence's offense: its code, its statute, and how
 * many enhancements add to it.
 */
export function formatSentenceCaption(sentence: Sentence): string {
  const { enhancements } = sentence;
  return [
    formatOffenseCaption(sentence),
    enhancements.length > 0 &&
      `with ${pluralize(enhancements.length, "enhancement")}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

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
  const caption = formatSentenceCaption(sentence);

  return (
    <Card aria-label={`Sentence ${sentence.sequenceNumber}`}>
      {sentence.isControllingPexd && (
        <ControllingBanner>Controlling sentence</ControllingBanner>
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
          <SentenceBody sentence={sentence} />
        </Body>
      )}
    </Card>
  );
}
