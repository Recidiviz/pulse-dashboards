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
import { useId, useState } from "react";
import styled from "styled-components";

import { formatIsoDate } from "~@time-calculation/common";
import { palette, spacing, typography } from "~design-system";
import { pluralize } from "~utils";

import { SHOW_CREDITS } from "../constants";
import { UsNvAggregate as Aggregate, UsNvSentence as Sentence } from "../types";
import { formatDays, formatOrDash } from "../utils/formatting";
import { formatSentenceCaption, SentenceBody } from "./SentenceCard";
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
  caseNumberOf,
  DetailColumn,
  DetailColumns,
  distinctSentencedDates,
  StatusBadge,
} from "./SentenceDetails";

/**
 * The fewest sentences an aggregate has before its pill shows a count, such as
 * "12 Aggregated", in place of every sentence number.
 */
const MIN_SENTENCES_FOR_COUNT_LABEL = 5;

/**
 * Returns the label of an aggregate's pill: its sentence numbers joined by "+",
 * such as "6+7+8", or a count, such as "12 Aggregated", once the numbers would
 * make the pill too long.
 */
function formatAggregatePillLabel(sequenceNumbers: number[]): string {
  return sequenceNumbers.length >= MIN_SENTENCES_FOR_COUNT_LABEL
    ? `${sequenceNumbers.length} Aggregated`
    : sequenceNumbers.join("+");
}

const AggregatePill = styled(Sequence)`
  border-radius: ${rem(999)};
  padding: 0 ${rem(spacing.sm)};
  width: auto;
`;

// A group rather than a section, so an open card doesn't add a landmark per
// sentence to the page.
const Part = styled.div.attrs({ role: "group" })`
  border-top: 1px solid ${palette.slate20};
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.md)};
  padding-top: ${rem(spacing.md)};
`;

const PartTitle = styled.h5`
  ${typography.Sans18}

  color: ${palette.slate80};
  margin: 0;
`;

/**
 * Returns a percent to at most one decimal place, such as "35%" or "33.3%",
 * since the file can carry floating-point noise like 30.000000000000004.
 */
function formatPercent(percent: number): string {
  return `${Number(percent.toFixed(1))}%`;
}

function formatOffMinTerm(days: number): string {
  return days === 0 ? "Not reduced" : formatDays(days);
}

/** The credits that apply to every sentence in the aggregate, under each regime. */
function Credits({
  aggregate,
  label,
}: {
  aggregate: Aggregate;
  label: string;
}) {
  const titleId = useId();
  const current = aggregate.currentLawCredits;
  const sb413 = aggregate.sb413Credits;
  return (
    <Part aria-labelledby={titleId}>
      <PartTitle id={titleId}>Credits applied to Sentences {label}</PartTitle>
      <DetailColumns>
        <DetailColumn
          title="Current law · NRS 209.4465"
          rows={[
            ["Work", formatOrDash(current && formatDays(current.workDays))],
            ["Merit", formatOrDash(current && formatDays(current.meritDays))],
            [
              "STAT (net)",
              formatOrDash(current && formatDays(current.statDays)),
            ],
            [
              "Total off max. term",
              formatOrDash(
                current &&
                  formatDays(
                    current.workDays + current.meritDays + current.statDays,
                  ),
              ),
            ],
            [
              "Total off min. term",
              formatOrDash(current && formatOffMinTerm(current.offMinTermDays)),
            ],
          ]}
        />
        <DetailColumn
          title="SB 413 · NRS 209.4467"
          rows={[
            [
              "Total off max. term",
              formatOrDash(
                sb413 &&
                  `${formatPercent(sb413.offMaxTermPercent)} · ${formatDays(sb413.offMaxTermDays)}`,
              ),
            ],
            [
              "Total off min. term",
              formatOrDash(sb413 && formatOffMinTerm(sb413.offMinTermDays)),
            ],
          ]}
        />
      </DetailColumns>
    </Part>
  );
}

/**
 * Returns the dates an aggregate's sentences were sentenced, earliest first and
 * each once, such as "02/20/2024, 03/05/2024", leaving out sentences with no
 * date. Returns "—" when none has one.
 */
function formatSentencedDates(sentences: Sentence[]): string {
  const dates = distinctSentencedDates(sentences);
  return dates.length
    ? dates.map((date) => formatIsoDate(date)).join(", ")
    : formatIsoDate(null);
}

/**
 * Sentences NDOC aggregates and serves as one term, in a single card. Opened,
 * it shows the case and current-law dates the sentences share, and each
 * sentence's case number, terms and offense. When SHOW_CREDITS is on, its
 * caption also says credits apply to the total, and opened it shows the
 * credits applied to the whole.
 *
 * @param sentences The aggregate's sentences, in order.
 * @param includeSentencedDate Whether its caption and each sentence's caption
 * end with when they were sentenced, as when the sentences of its case were
 * sentenced on different dates.
 */
export function AggregateCard({
  aggregate,
  sentences,
  includeSentencedDate,
}: {
  aggregate: Aggregate;
  sentences: Sentence[];
  includeSentencedDate: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const numbers = sentences.map((sentence) => sentence.sequenceNumber);
  const label = numbers.join(" + ");
  // The aggregate starts when its earliest sentence does.
  const [beginDate = null] = sentences
    .map((sentence) => sentence.beginDate)
    .filter((date): date is string => date !== null)
    .sort();

  return (
    <Card aria-label={`Sentences ${label}`}>
      {aggregate.isControllingPexd && (
        <ControllingBanner>Controlling sentence</ControllingBanner>
      )}
      <Summary>
        {/* Hidden because the title beside it names every sentence. */}
        <AggregatePill aria-hidden>
          {formatAggregatePillLabel(numbers)}
        </AggregatePill>
        <Offense>
          <TitleRow>
            <OffenseName>Aggregated · Sentences {label}</OffenseName>
            <StatusBadge status={aggregate.status} />
          </TitleRow>
          <Caption>
            {pluralize(sentences.length, "sentence")} served as one combined
            term{SHOW_CREDITS && " · credits apply to the total"}
            {includeSentencedDate &&
              ` · Sentenced ${formatSentencedDates(sentences)}`}
          </Caption>
        </Offense>
        <ToggleButton
          type="button"
          aria-expanded={isOpen}
          aria-label={`${isOpen ? "Hide" : "Show"} details for Sentences ${label}`}
          onClick={() => setIsOpen(!isOpen)}
        >
          <span aria-hidden>{isOpen ? "−" : "+"}</span>
        </ToggleButton>
      </Summary>
      {isOpen && (
        <Body>
          <DetailColumns>
            <DetailColumn
              title="Case · shared"
              rows={[
                [
                  "County of conviction",
                  formatOrDash(aggregate.countyOfConviction),
                ],
                ["Date of conviction", formatIsoDate(aggregate.convictionDate)],
                ["Date of sentencing", formatIsoDate(aggregate.sentencingDate)],
              ]}
            />
            <DetailColumn
              title="Dates · current law · shared"
              rows={[
                ["RETRO", formatIsoDate(aggregate.retroDate)],
                ["Sentence begins (SBD)", formatIsoDate(beginDate)],
                [
                  "Parole eligibility (PED)",
                  formatIsoDate(aggregate.paroleEligibilityDate),
                ],
                [
                  "Max discharge (PEXD)",
                  formatIsoDate(aggregate.maxDischargeDate),
                ],
              ]}
            />
          </DetailColumns>
          {sentences.map((sentence) => {
            const caption = formatSentenceCaption(sentence, {
              includeSentencedDate,
            });
            return (
              <Part
                key={sentence.sequenceNumber}
                aria-label={`Sentence ${sentence.sequenceNumber}`}
              >
                <Summary>
                  <Sequence aria-hidden>{sentence.sequenceNumber}</Sequence>
                  <Offense>
                    <OffenseName>
                      {formatOrDash(sentence.offenseDescription)}
                    </OffenseName>
                    {caption && <Caption>{caption}</Caption>}
                  </Offense>
                  {/* An aggregate's sentences can come from different cases,
                      so each shows its own. */}
                  <CaseNumber>
                    Case # {formatOrDash(caseNumberOf(sentence))}
                  </CaseNumber>
                </Summary>
                <SentenceBody sentence={sentence} />
              </Part>
            );
          })}
          {SHOW_CREDITS && <Credits aggregate={aggregate} label={label} />}
        </Body>
      )}
    </Card>
  );
}
