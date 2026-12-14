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
import { pluralize, pluralizeWord } from "~utils";

import { UsNvAggregate as Aggregate, UsNvSentence as Sentence } from "../types";
import { AggregateCard } from "./AggregateCard";
import { MainCard, MainCardHeading } from "./cardStyles";
import { SentenceCard } from "./SentenceCard";
import { caseNumberOf } from "./SentenceDetails";

/** The title of the section that holds the sentences in no known case. */
const NO_CASE_NUMBER_TITLE = "No case number";

/** The title of a case we don't yet have a case number for in the data. */
const CASE_WITHOUT_NUMBER_TITLE = "Case (number missing)";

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
    return { caseKey, caseNumber, groups: caseGroups };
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

/** A case's card for one aggregate or one unaggregated sentence. */
function Group({ group }: { group: SentenceGroup }) {
  if (group.aggregate) {
    return (
      <AggregateCard aggregate={group.aggregate} sentences={group.sentences} />
    );
  }
  const [sentence] = group.sentences;
  return <SentenceCard sentence={sentence} />;
}

/**
 * One court case, titled with its case number, or "Case (number missing)" when
 * it has none, over a list of its sentence and aggregate cards in sequence
 * number order. With no case key, it holds the sentences in no known case,
 * titled "No case number".
 */
function CaseCard(caseToShow: Case) {
  const { groups } = caseToShow;
  const count = sentenceCount(groups);
  return (
    <CaseSection aria-label={caseRegionName(caseToShow)}>
      <CaseTitle>{caseTitle(caseToShow)}</CaseTitle>
      <CaseSummary>{pluralize(count, "sentence")}</CaseSummary>
      <SentencesLabel>
        {pluralizeWord({ term: "Sentence", count })}
      </SentencesLabel>
      <Groups>
        {groups.map((group) => (
          <Group key={group.sentences[0].sequenceNumber} group={group} />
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
  return (
    <Card aria-labelledby="current-sentences-heading">
      <MainCardHeading id="current-sentences-heading">
        Current sentences
      </MainCardHeading>
      {cases.map((caseToShow) => (
        <CaseCard
          key={caseToShow.groups[0].sentences[0].sequenceNumber}
          {...caseToShow}
        />
      ))}
    </Card>
  );
}
