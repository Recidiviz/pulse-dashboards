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

import { darken, rem, rgba } from "polished";
import { useId } from "react";
import styled from "styled-components";

import { formatIsoDate } from "~@time-calculation/common";
import { palette, spacing, typography } from "~design-system";

import {
  UsNvAggregate as Aggregate,
  UsNvEnhancement as Enhancement,
  UsNvSentence as Sentence,
  UsNvSentenceStatus as SentenceStatus,
} from "../types";
import {
  formatDays,
  formatOrDash,
  formatTerm,
  SENTENCE_STATUS_LABELS,
} from "../utils/formatting";

const STATUS_COLORS: Record<
  SentenceStatus,
  { text: string; border: string; background: string }
> = {
  ACTIVE: {
    text: palette.pine4,
    border: rgba(palette.pine4, 0.4),
    background: rgba(palette.pine4, 0.06),
  },
  PENDING: {
    text: darken(0.25, palette.data.gold2),
    border: palette.data.gold1,
    background: rgba(palette.data.gold1, 0.15),
  },
  DISCHARGED: {
    text: palette.slate80,
    border: palette.slate30,
    background: palette.slate10,
  },
  OVERTURNED: {
    text: palette.slate80,
    border: palette.slate30,
    background: palette.slate10,
  },
  UNKNOWN: {
    text: palette.slate80,
    border: palette.slate30,
    background: palette.slate10,
  },
};

const Badge = styled.span<{ $status: SentenceStatus }>`
  ${typography.Sans12}

  background: ${({ $status }) => STATUS_COLORS[$status].background};
  border: 1px solid ${({ $status }) => STATUS_COLORS[$status].border};
  border-radius: ${rem(4)};
  color: ${({ $status }) => STATUS_COLORS[$status].text};
  padding: ${rem(2)} ${rem(6)};
  white-space: nowrap;
`;

/** A sentence's status, colored by whether it's being served, waiting, or done. */
export function StatusBadge({ status }: { status: SentenceStatus }) {
  return <Badge $status={status}>{SENTENCE_STATUS_LABELS[status]}</Badge>;
}

/**
 * Returns the line under a sentence's offense, such as "NOC 50402 · NRS
 * 205.060", leaving out whichever the sentence data doesn't have.
 */
export function formatOffenseCaption(sentence: Sentence | Enhancement): string {
  return [
    sentence.offenseCode && `NOC ${sentence.offenseCode}`,
    sentence.statute,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Returns a sentence's case number, or null when it has none. We're missing
 * some case numbers for recent sentences in ingest.
 */
export function caseNumberOf(sentence: Sentence): string | null {
  return sentence.caseNumber?.trim() || null;
}

/** Lays out a sentence's detail columns side by side. */
export const DetailColumns = styled.div`
  display: grid;
  gap: ${rem(spacing.md)} ${rem(40)};
  grid-template-columns: repeat(auto-fit, minmax(${rem(260)}, 1fr));
`;

/** A small uppercase label, such as an enhancement card's "Enhancement". */
export const UppercaseLabel = styled.span`
  ${typography.Sans12}

  color: ${palette.slate80};
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
`;

const ColumnTitle = styled(UppercaseLabel)`
  display: block;
  margin-bottom: ${rem(spacing.sm)};
`;

const Rows = styled.dl`
  ${typography.Sans14}

  margin: 0;
`;

const Row = styled.div`
  border-top: 1px solid ${palette.slate10};
  display: flex;
  gap: ${rem(spacing.md)};
  justify-content: space-between;
  padding: ${rem(spacing.sm)} 0;
`;

const RowLabel = styled.dt`
  color: ${palette.slate80};
`;

const RowValue = styled.dd`
  color: ${palette.pine1};
  margin: 0;
  text-align: right;
`;

function DetailRows({ rows }: { rows: Array<[label: string, value: string]> }) {
  return (
    <Rows>
      {rows.map(([label, value]) => (
        <Row key={label}>
          <RowLabel>{label}</RowLabel>
          <RowValue>{value}</RowValue>
        </Row>
      ))}
    </Rows>
  );
}

/** A titled column of labeled values, such as a sentence's terms. */
export function DetailColumn({
  title,
  rows,
}: {
  title: string;
  rows: Array<[label: string, value: string]>;
}) {
  return (
    <div>
      <ColumnTitle>{title}</ColumnTitle>
      <DetailRows rows={rows} />
    </div>
  );
}

const ReleaseDatesBlock = styled.div.attrs({ role: "group" })`
  display: flex;
  flex-direction: column;
`;

const RegimeTitle = styled.span`
  ${typography.Sans14}

  color: ${palette.pine1};
  display: block;
  font-weight: 600;
  margin-bottom: ${rem(spacing.sm)};
`;

type SentenceDates = NonNullable<Sentence["preSb413Dates"]>;

/**
 * Returns how a sentence's release dates show one date: "Not applicable" when
 * the sentence's type rules the date out, or a dash when there's no date, as
 * when the residents file predates per-sentence dates.
 */
function formatSentenceDate(
  trackedDate: SentenceDates[keyof SentenceDates] | undefined,
): string {
  if (trackedDate?.isNotApplicable) return "Not applicable";
  return formatIsoDate(trackedDate?.date ?? null);
}

/** One regime's column of a sentence's release dates. */
function RegimeDatesColumn({
  title,
  dates,
}: {
  title: string;
  dates: SentenceDates | null | undefined;
}) {
  return (
    <div>
      <RegimeTitle>{title}</RegimeTitle>
      <DetailRows
        rows={[
          [
            "Parole eligibility (PED)",
            formatSentenceDate(dates?.paroleEligibilityDate),
          ],
          ["Max discharge (PEXD)", formatSentenceDate(dates?.maxDischargeDate)],
        ]}
      />
    </div>
  );
}

/**
 * The statuses of sentences the person is serving or has yet to serve, the
 * only ones whose release dates are all projected.
 */
const STATUSES_WITH_RELEASE_DATES: ReadonlySet<SentenceStatus> = new Set([
  "ACTIVE",
  "PENDING",
]);

/**
 * A sentence's or an aggregate's own PED and PEXD under current law, from OSM,
 * and under SB 413, calculated by Recidiviz, side by side. Shows nothing
 * unless the sentence is active or pending, even when the residents
 * file has dates for it, since a finished sentence's dates can be the day the
 * person stopped serving it rather than a projection.
 */
export function ReleaseDates({
  sentence,
}: {
  sentence: Pick<
    Sentence | Aggregate,
    "status" | "preSb413Dates" | "sb413Dates"
  >;
}) {
  const titleId = useId();
  if (!STATUSES_WITH_RELEASE_DATES.has(sentence.status)) return null;
  return (
    <ReleaseDatesBlock aria-labelledby={titleId}>
      <ColumnTitle id={titleId}>Release dates</ColumnTitle>
      <DetailColumns>
        <RegimeDatesColumn title="Current law" dates={sentence.preSb413Dates} />
        <RegimeDatesColumn title="SB 413" dates={sentence.sb413Dates} />
      </DetailColumns>
    </ReleaseDatesBlock>
  );
}

/**
 * A sentence's begin date. A missing date reads "Sentence not started" only
 * when the sentence is pending; otherwise it stays a dash, since a missing date
 * can also be a data gap or a sentence whose date the calculator doesn't
 * return yet.
 */
function formatBeginDate(sentence: Sentence | Enhancement): string {
  if (sentence.beginDate === null && sentence.status === "PENDING") {
    return "Sentence not started";
  }
  return formatIsoDate(sentence.beginDate);
}

/**
 * A sentence's terms as the court ordered them, with the credit it starts
 * with and the sentences it follows.
 */
export function SentenceTerms({
  sentence,
}: {
  sentence: Sentence | Enhancement;
}) {
  const rows: Array<[string, string]> = [
    ["Min. term", formatTerm(sentence.minTerm, sentence.sentenceType)],
    ["Max. term", formatTerm(sentence.maxTerm, sentence.sentenceType)],
    ["Begin date", formatBeginDate(sentence)],
    ["Jail credit", formatDays(sentence.jailCreditDays)],
  ];
  const consecutiveTo = sentence.consecutiveToSequenceNumbers;
  if (consecutiveTo.length > 0) {
    const noun = consecutiveTo.length === 1 ? "Sentence" : "Sentences";
    rows.push(["Consec. to", `${noun} ${consecutiveTo.join(", ")}`]);
  }
  // OSM's codes for whether credits can reduce the minimum term.
  rows.push([
    "Min. credit eligibility",
    sentence.isMinTermEligible ? "MIN" : "MIN_NA",
  ]);
  return <DetailColumn title="Sentence terms" rows={rows} />;
}

/**
 * Returns the date a sentence was sentenced, or null when it has none. An
 * older Modules Backend can leave the key out of the residents file.
 */
export function sentencedDateOf(sentence: Sentence): string | null {
  return sentence.sentencedDate ?? null;
}

/**
 * Returns the dates the sentences were sentenced, earliest first and each
 * once, leaving out sentences with no date.
 */
export function distinctSentencedDates(sentences: Sentence[]): string[] {
  return [
    ...new Set(
      sentences
        .map(sentencedDateOf)
        .filter((date): date is string => date !== null),
    ),
  ].sort();
}

/** What the offense was and when it happened. */
export function OffenseDetails({ sentence }: { sentence: Sentence }) {
  // The mocks' severity row is left out until severity is known to matter.
  return (
    <DetailColumn
      title="Offense"
      rows={[
        ["Felony category", formatOrDash(sentence.felonyCategory)],
        ["Offense group", formatOrDash(sentence.offenseGroup)],
        ["Date of offense", formatIsoDate(sentence.offenseDate)],
        ["Date of sentencing", formatIsoDate(sentencedDateOf(sentence))],
      ]}
    />
  );
}
