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
import { pluralize } from "~utils";

import {
  UsNvAggregate as Aggregate,
  UsNvSentence as Sentence,
  UsNvSentenceStatus as SentenceStatus,
} from "../types";
import { SENTENCE_STATUS_LABELS } from "../utils/formatting";
import { MainCard, MainCardHeading } from "./cardStyles";
import { ControllingBanner, SentenceCard } from "./SentenceCard";

const SECTION_STATUSES = Object.keys(
  SENTENCE_STATUS_LABELS,
) as SentenceStatus[];

const Card = styled(MainCard)`
  margin-top: ${rem(spacing.lg)};
`;

const Section = styled.section`
  margin-top: ${rem(20)};
`;

const SectionHeading = styled.h4`
  ${typography.Sans18}

  color: ${palette.slate80};
  margin: 0;
`;

const Count = styled.span`
  ${typography.Sans14}

  color: ${palette.slate80};
  margin-left: ${rem(spacing.sm)};
`;

const Groups = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(12)};
  margin-top: ${rem(10)};
`;

const AggregatedGroup = styled.div`
  border: 1px dashed ${palette.slate30};
  border-radius: ${rem(10)};
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.sm)};
  padding: ${rem(10)};

  & > ${ControllingBanner} {
    margin: -${rem(10)} -${rem(10)} ${rem(2)};
  }
`;

const AggregatedLabel = styled.div`
  ${typography.Sans14}

  align-self: flex-start;
  background: ${palette.slate10};
  border-radius: ${rem(999)};
  font-weight: 600;
  padding: ${rem(3)} ${rem(10)};
`;

/** One unaggregated sentence, or the sentences of one aggregate. */
type SentenceGroup = { sentences: Sentence[]; aggregate: Aggregate | null };

/**
 * Returns the sentences in their original order, with each aggregate's
 * sentences gathered where its first sentence appears.
 */
function groupSentences(
  sentences: Sentence[],
  aggregates: Aggregate[],
): SentenceGroup[] {
  const aggregateOf = new Map(
    aggregates.flatMap((aggregate) =>
      aggregate.sequenceNumbers.map(
        (sequenceNumber) => [sequenceNumber, aggregate] as const,
      ),
    ),
  );
  const placed = new Set<Aggregate>();
  const groups: SentenceGroup[] = [];
  for (const sentence of sentences) {
    const aggregate = aggregateOf.get(sentence.sequenceNumber);
    if (!aggregate) {
      groups.push({ sentences: [sentence], aggregate: null });
    } else if (!placed.has(aggregate)) {
      placed.add(aggregate);
      groups.push({
        sentences: sentences.filter(
          (other) => aggregateOf.get(other.sequenceNumber) === aggregate,
        ),
        aggregate,
      });
    }
  }
  return groups;
}

function sentenceCount(groups: SentenceGroup[]): number {
  return groups
    .flatMap((group) => group.sentences)
    .reduce((count, sentence) => count + 1 + sentence.enhancements.length, 0);
}

function Group({ group }: { group: SentenceGroup }) {
  const isControlling = group.aggregate
    ? group.aggregate.isControllingPexd
    : group.sentences[0].isControllingPexd;
  const cards = group.sentences.map((sentence) => (
    <SentenceCard
      key={sentence.sequenceNumber}
      sentence={sentence}
      isInitiallyOpen={isControlling}
    />
  ));
  if (!group.aggregate) return <>{cards}</>;

  const sequenceNumbers = group.sentences
    .map((sentence) => sentence.sequenceNumber)
    .join(" + ");
  return (
    <AggregatedGroup>
      {group.aggregate.isControllingPexd && (
        <ControllingBanner>▸ Controlling sentence</ControllingBanner>
      )}
      <AggregatedLabel>
        Aggregated · Sentences {sequenceNumbers}
      </AggregatedLabel>
      {cards}
    </AggregatedGroup>
  );
}

function StatusSection({
  label,
  groups,
}: {
  label: string;
  groups: SentenceGroup[];
}) {
  return (
    <Section aria-label={label}>
      <SectionHeading>
        {label}
        <Count>{pluralize(sentenceCount(groups), "sentence")}</Count>
      </SectionHeading>
      <Groups>
        {groups.map((group) => (
          <Group key={group.sentences[0].sequenceNumber} group={group} />
        ))}
      </Groups>
    </Section>
  );
}

/**
 * The resident's sentences, with each aggregate outlined, under Active,
 * Pending, Unknown status, and Discharged by the status of the sentence or the
 * aggregate. Each sentence starts collapsed unless it's controlling.
 */
export function CurrentSentences({
  sentences,
  aggregates,
}: {
  sentences: Sentence[];
  aggregates: Aggregate[];
}) {
  const groups = groupSentences(sentences, aggregates);
  return (
    <Card aria-labelledby="current-sentences-heading">
      <MainCardHeading id="current-sentences-heading">
        Current sentences
      </MainCardHeading>
      {SECTION_STATUSES.map((status) => {
        const sectionGroups = groups.filter(
          (group) =>
            (group.aggregate?.status ?? group.sentences[0].status) === status,
        );
        if (!sectionGroups.length) return null;
        return (
          <StatusSection
            key={status}
            label={SENTENCE_STATUS_LABELS[status]}
            groups={sectionGroups}
          />
        );
      })}
    </Card>
  );
}
