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

import { formatIsoDate } from "~@time-calculation/common";
import { palette, spacing, typography } from "~design-system";
import { pluralize, pluralizeWord } from "~utils";

import { UsNvAggregate as Aggregate, UsNvSentence as Sentence } from "../types";
import { AggregateCard } from "./AggregateCard";
import { MainCard, MainCardHeading } from "./cardStyles";
import { SentenceCard } from "./SentenceCard";
import { caseNumberOf, distinctSentencedDates } from "./SentenceDetails";

/** The title of the section that holds the sentences in no known case. */
const NO_CASE_NUMBER_TITLE = "No case number";

/** The title of a case we don't yet have a case number for in the data. */
const CASE_WITHOUT_NUMBER_TITLE = "Case (number missing)";

/**
 * A case's date of sentencing when its sentences were sentenced on different
 * dates.
 */
const MORE_THAN_ONE_DATE = "More than one date";

const Card = styled(MainCard)`
  margin-top: ${rem(spacing.lg)};
`;

const CaseSection = styled.section`
  margin-top: ${rem(spacing.lg)};

  & + & {
    border-top: 1px solid ${palette.slate20};
    margin-left: -${rem(spacing.lg)};
    margin-right: -${rem(spacing.lg)};
    padding: ${rem(spacing.lg)} ${rem(spacing.lg)} 0;
  }
`;

const CaseTitle = styled.h4`
  ${typography.Sans18}

  color: ${palette.slate85};
  font-weight: 600;
  margin: 0;
`;

const CaseSummary = styled.p`
  ${typography.Sans12}

  color: ${palette.slate85};
  margin: ${rem(spacing.xs)} 0 0;
`;

const CaseFields = styled.dl`
  display: flex;
  gap: ${rem(30)};
  margin: ${rem(spacing.md)} 0 0;
`;

const CaseField = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.xs)};
  width: ${rem(166)};
`;

const CaseFieldLabel = styled.dt`
  ${typography.Sans14}

  color: ${palette.slate85};
`;

const CaseFieldValue = styled.dd`
  ${typography.Sans14}

  color: ${palette.pine1};
  margin: 0;
`;

const SentencesLabel = styled.p`
  ${typography.Sans16}

  color: ${palette.slate85};
  margin: ${rem(spacing.lg)} 0 0;
`;

const Groups = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.md)};
  margin-top: ${rem(spacing.md)};
`;

/** One unaggregated sentence, or the sentences of one aggregate. */
type SentenceGroup = { sentences: Sentence[]; aggregate: Aggregate | null };

/**
 * Returns the sentences in sequence number order, with each aggregate's
 * sentences gathered where its first sentence appears.
 */
function groupSentences(
  sentences: Sentence[],
  aggregates: Aggregate[],
): SentenceGroup[] {
  const sortedSentences = [...sentences].sort(
    (a, b) => a.sequenceNumber - b.sequenceNumber,
  );
  const aggregateOf = new Map(
    aggregates.flatMap((aggregate) =>
      aggregate.sequenceNumbers.map(
        (sequenceNumber) => [sequenceNumber, aggregate] as const,
      ),
    ),
  );
  const placed = new Set<Aggregate>();
  const groups: SentenceGroup[] = [];
  for (const sentence of sortedSentences) {
    const aggregate = aggregateOf.get(sentence.sequenceNumber);
    if (!aggregate) {
      groups.push({ sentences: [sentence], aggregate: null });
    } else if (!placed.has(aggregate)) {
      placed.add(aggregate);
      groups.push({
        sentences: sortedSentences.filter(
          (other) => aggregateOf.get(other.sequenceNumber) === aggregate,
        ),
        aggregate,
      });
    }
  }
  return groups;
}

/**
 * One court case's groups, or, with a null caseKey, the groups whose sentences
 * are in no known case.
 */
type Case = {
  /**
   * The NDOC case ID the case's sentences share, or their case number when the
   * Modules Backend predates the case ID. Never shown.
   */
  caseKey: string | null;
  /** The case's number, or null when we do not have a case number for it. */
  caseNumber: string | null;
  groups: SentenceGroup[];
  /**
   * Every sentence in the case, including one inside an aggregate that is put
   * in another case.
   */
  sentences: Sentence[];
};

/**
 * Returns collections of sentences that all have the same NDOC case ID,
 * followed by the sentences with no known case.
 *
 * An aggregate whose sentences do not all have the same case is put in the
 * case of its first sentence. Cases are distinguished by NDOC's case ID
 * (offenderCaseId), not by case number, because we're missing case numbers for
 * some recent sentences. An older backend sends no offenderCaseId key at all;
 * if we don't get one we distinguish cases by number instead.
 *
 * Each case is numbered with the first non-empty case number among its own
 * sentences, or null when none has one. A sentence from another case, inside
 * an aggregate placed in this one, doesn't count.
 */
function groupByCase(groups: SentenceGroup[]): Case[] {
  const isGroupedByCaseId = groups.some(({ sentences }) =>
    sentences.some((sentence) => sentence.offenderCaseId !== undefined),
  );
  const caseKeyOf = (sentence: Sentence) =>
    isGroupedByCaseId
      ? sentence.offenderCaseId ?? null
      : caseNumberOf(sentence);
  const sentencesByCaseKey = new Map<string | null, Sentence[]>();
  for (const sentence of groups.flatMap((group) => group.sentences)) {
    const caseKey = caseKeyOf(sentence);
    sentencesByCaseKey.set(caseKey, [
      ...(sentencesByCaseKey.get(caseKey) ?? []),
      sentence,
    ]);
  }
  const groupsByCaseKey = new Map<string | null, SentenceGroup[]>();
  for (const group of groups) {
    const caseKey = caseKeyOf(group.sentences[0]);
    groupsByCaseKey.set(caseKey, [
      ...(groupsByCaseKey.get(caseKey) ?? []),
      group,
    ]);
  }
  const cases = [...groupsByCaseKey].map(([caseKey, caseGroups]) => {
    const [caseNumber = null] = caseGroups
      .flatMap((group) => group.sentences)
      .filter((sentence) => caseKeyOf(sentence) === caseKey)
      .map(caseNumberOf)
      .filter((number): number is string => number !== null);
    return {
      caseKey,
      caseNumber,
      groups: caseGroups,
      sentences: sentencesByCaseKey.get(caseKey) ?? [],
    };
  });
  return [
    ...cases.filter(({ caseKey }) => caseKey !== null),
    ...cases.filter(({ caseKey }) => caseKey === null),
  ];
}

/**
 * Returns a case's title: "Case # " and its number, "Case (number missing)"
 * when we do not have a case number for it, or "No case number" for the
 * sentences in no known case.
 */
function caseTitle({ caseKey, caseNumber }: Case): string {
  if (caseKey === null) return NO_CASE_NUMBER_TITLE;
  if (caseNumber === null) return CASE_WITHOUT_NUMBER_TITLE;
  return `Case # ${caseNumber}`;
}

/** Returns the name of a case's region: its title, without the "#". */
function caseRegionName(caseToShow: Case): string {
  return caseTitle(caseToShow).replace("Case # ", "Case ");
}

/**
 * Returns the distinct dates a case's sentences were sentenced on, earliest
 * first.
 */
function sentencedDatesOf({ sentences }: Case): string[] {
  // An aggregate's own sentencing date doesn't count; in NV's data it is
  // always one of its sentences' dates.
  return distinctSentencedDates(sentences);
}

/**
 * Returns how many sentences the groups list: one for each aggregate or
 * unaggregated sentence, plus one for each enhancement.
 */
function sentenceCount(groups: SentenceGroup[]): number {
  return groups.reduce(
    (count, group) =>
      count +
      1 +
      group.sentences.reduce(
        (enhancements, sentence) => enhancements + sentence.enhancements.length,
        0,
      ),
    0,
  );
}

/**
 * A case's card for one aggregate or one unaggregated sentence.
 *
 * @param includeSentencedDate Whether the card's caption ends with the
 * sentenced date, as when the sentences of its case were sentenced on
 * different dates.
 */
function Group({
  group,
  includeSentencedDate,
}: {
  group: SentenceGroup;
  includeSentencedDate: boolean;
}) {
  if (group.aggregate) {
    return (
      <AggregateCard
        aggregate={group.aggregate}
        sentences={group.sentences}
        includeSentencedDate={includeSentencedDate}
      />
    );
  }
  const [sentence] = group.sentences;
  return (
    <SentenceCard
      sentence={sentence}
      includeSentencedDate={includeSentencedDate}
    />
  );
}

/**
 * One court case, titled with its case number, or "Case (number missing)" when
 * it has none, over its date of sentencing and a list of its sentence and
 * aggregate cards in sequence number order. With no case key, it holds the
 * sentences in no known case, titled "No case number".
 *
 * The date of sentencing is the date all the case's sentences share, ignoring
 * those with none, or "—" when none has one. It counts a sentence inside an
 * aggregate that is put in another case, and not one from another case inside
 * an aggregate put in this one. When the case's sentences were sentenced on
 * different dates, it says "More than one date". The sentences with no known
 * case have no date of sentencing, since they share no case.
 *
 * @param datedSequenceNumbers The sentences whose cards' captions end with
 * their sentenced dates, as those whose cases' sentences were sentenced on
 * different dates.
 */
function CaseCard({
  datedSequenceNumbers,
  ...caseToShow
}: Case & { datedSequenceNumbers: Set<number> }) {
  const { caseKey, groups } = caseToShow;
  const count = sentenceCount(groups);
  const dates = sentencedDatesOf(caseToShow);
  const [date = null] = dates;
  return (
    <CaseSection aria-label={caseRegionName(caseToShow)}>
      <CaseTitle>{caseTitle(caseToShow)}</CaseTitle>
      <CaseSummary>{pluralize(count, "sentence")}</CaseSummary>
      {caseKey !== null && (
        <CaseFields>
          <CaseField>
            <CaseFieldLabel>Date of sentencing</CaseFieldLabel>
            <CaseFieldValue>
              {dates.length > 1 ? MORE_THAN_ONE_DATE : formatIsoDate(date)}
            </CaseFieldValue>
          </CaseField>
        </CaseFields>
      )}
      <SentencesLabel>
        {pluralizeWord({ term: "Sentence", count })}
      </SentencesLabel>
      <Groups>
        {groups.map((group) => (
          <Group
            key={group.sentences[0].sequenceNumber}
            group={group}
            includeSentencedDate={group.sentences.some(({ sequenceNumber }) =>
              datedSequenceNumbers.has(sequenceNumber),
            )}
          />
        ))}
      </Groups>
    </CaseSection>
  );
}

/**
 * The resident's sentences, one section per court case by NDOC's case ID, with
 * each aggregate in one card. Sentences with no case ID share one last
 * section. Every case shows its cards, each badged with its status and
 * collapsed until opened.
 */
export function CurrentSentences({
  sentences,
  aggregates,
}: {
  sentences: Sentence[];
  aggregates: Aggregate[];
}) {
  const cases = groupByCase(groupSentences(sentences, aggregates));
  // A card dates a sentence whose case's sentences differ even when the card
  // is in another case, so each date behind a "More than one date" is shown.
  const datedSequenceNumbers = new Set(
    cases
      .filter(
        (caseToShow) =>
          caseToShow.caseKey !== null &&
          sentencedDatesOf(caseToShow).length > 1,
      )
      .flatMap((caseToShow) =>
        caseToShow.sentences.map(({ sequenceNumber }) => sequenceNumber),
      ),
  );
  return (
    <Card aria-labelledby="current-sentences-heading">
      <MainCardHeading id="current-sentences-heading">
        Current sentences
      </MainCardHeading>
      {cases.map((caseToShow) => (
        <CaseCard
          key={caseToShow.groups[0].sentences[0].sequenceNumber}
          {...caseToShow}
          datedSequenceNumbers={datedSequenceNumbers}
        />
      ))}
    </Card>
  );
}
