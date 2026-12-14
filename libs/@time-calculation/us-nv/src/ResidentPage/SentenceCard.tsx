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

import { formatIsoDate } from "~@time-calculation/common";
import { pluralize } from "~utils";

import { UsNvSentence as Sentence } from "../types";
import { formatOrDash } from "../utils/formatting";
import { EnhancementCard } from "./EnhancementCard";
import {
  Body,
  Card,
  ControllingBanner,
  InlineCaption,
  Offense,
  OffenseName,
  Summary,
  TitleRow,
  ToggleButton,
} from "./sentenceCardStyles";
import {
  DetailColumns,
  formatOffenseCaption,
  OffenseDetails,
  ReleaseDates,
  sentencedDateOf,
  SentenceTerms,
  StatusBadge,
} from "./SentenceDetails";

/**
 * A sentence's terms and offense details, its release dates under both laws if
 * includeReleaseDates is true, then its enhancements' cards.
 *
 * @param includeReleaseDates Whether to show the sentence's release dates. A
 * sentence inside an aggregate leaves them out, since the person serves it on
 * the aggregate's dates.
 */
export function SentenceBody({
  sentence,
  includeReleaseDates,
}: {
  sentence: Sentence;
  includeReleaseDates: boolean;
}) {
  return (
    <>
      <DetailColumns>
        <SentenceTerms sentence={sentence} />
        <OffenseDetails sentence={sentence} />
      </DetailColumns>
      {includeReleaseDates && <ReleaseDates sentence={sentence} />}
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
 * Returns the line beside a sentence's offense: its code, its statute, how
 * many enhancements add to it and, if asked, when it was sentenced, such as
 * "NOC 50137 · NRS 200.380 · with 1 enhancement · Sentenced 08/25/2024".
 *
 * @param includeSentencedDate Whether to end with the sentenced date, as a
 * sentence does when its case's sentences were sentenced on different dates.
 */
export function formatSentenceCaption(
  sentence: Sentence,
  { includeSentencedDate }: { includeSentencedDate: boolean },
): string {
  const { enhancements } = sentence;
  return [
    formatOffenseCaption(sentence),
    enhancements.length > 0 &&
      `with ${pluralize(enhancements.length, "enhancement")}`,
    includeSentencedDate &&
      `Sentenced ${formatIsoDate(sentencedDateOf(sentence))}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * One sentence, collapsed to its number, offense, caption and status until
 * opened to show its terms and the enhancements that add to it. Its case shows
 * its case number.
 *
 * @param includeSentencedDate Whether the caption ends with the sentenced
 * date, as when the sentences of its case were sentenced on different dates.
 */
export function SentenceCard({
  sentence,
  includeSentencedDate,
}: {
  sentence: Sentence;
  includeSentencedDate: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const caption = formatSentenceCaption(sentence, { includeSentencedDate });

  return (
    <Card aria-label={`Sentence ${sentence.sequenceNumber}`}>
      {sentence.isControllingPexd && (
        <ControllingBanner>Controlling sentence</ControllingBanner>
      )}
      <Summary>
        <Offense>
          <TitleRow>
            <OffenseName>
              {sentence.sequenceNumber}.{" "}
              {formatOrDash(sentence.offenseDescription)}
            </OffenseName>
            {caption && <InlineCaption>{caption}</InlineCaption>}
            <StatusBadge status={sentence.status} />
          </TitleRow>
        </Offense>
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
          <SentenceBody sentence={sentence} includeReleaseDates />
        </Body>
      )}
    </Card>
  );
}
