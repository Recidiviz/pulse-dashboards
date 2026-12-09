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

import { Icon, IconSVG } from "~design-system";

import { UsAzSentenceCount } from "../types";
import {
  countChips,
  countDates,
  countDatesHeading,
  countFields,
  CountState,
} from "./countDerivations";
import { CountTabs } from "./CountTabs";
import {
  CaseNumber,
  ControllingBanner,
  CountArticle,
  CountCaret,
  CountChip,
  CountChips,
  CountDate,
  CountDateKey,
  CountDates,
  CountDatesHeading,
  CountDateValue,
  CountDetails,
  CountDivider,
  CountNumber,
  CountOffense,
  CountRelationship,
  CountStatute,
  CountTitle,
  CountToggle,
  Field,
  FieldGrid,
  FieldLabel,
  FieldSource,
  FieldValue,
} from "./currentSentencesStyles";

/**
 * One count: a header that opens and closes it, and inside, the sentence
 * info with each field's source, the count's dates, and the tabs.
 *
 * @param count The count.
 * @param stages The counts served together at each stage.
 * @param state The count's state.
 * @param isControlling Whether this is the controlling sentence.
 */
export function CountRow({
  count,
  stages,
  state,
  isControlling,
}: {
  count: UsAzSentenceCount;
  stages: number[][];
  state: CountState;
  isControlling: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const detailsId = `count-${count.number}-details`;
  return (
    <CountArticle aria-label={`Count ${count.number}`}>
      {isControlling && (
        <ControllingBanner>
          <Icon kind={IconSVG["Caret"]} width={8} aria-hidden="true" />
          Controlling sentence
        </ControllingBanner>
      )}
      <CountToggle
        type="button"
        aria-expanded={isOpen}
        aria-controls={detailsId}
        onClick={() => setIsOpen(!isOpen)}
      >
        <CountNumber>{count.number}</CountNumber>
        <CountTitle>
          <span>
            <CountOffense>{count.offense}</CountOffense>{" "}
            <CountStatute>
              A.R.S. {count.statute} · {count.felonyClass}
            </CountStatute>
          </span>
          <CountRelationship>{count.relationship}</CountRelationship>
          <CountChips>
            {countChips(count, state).map((chip) => (
              <CountChip key={chip}>{chip}</CountChip>
            ))}
          </CountChips>
        </CountTitle>
        <CaseNumber>Case # {count.caseNumber}</CaseNumber>
        <CountCaret aria-hidden="true">
          <Icon kind={IconSVG["DownChevron"]} size={10} />
        </CountCaret>
      </CountToggle>
      {isOpen && (
        <CountDetails id={detailsId}>
          <FieldGrid aria-label="Sentence info">
            {countFields(count, stages, state).map((field) => (
              <Field key={field.label}>
                <FieldLabel>{field.label}</FieldLabel>
                <FieldValue>{field.value}</FieldValue>
                <FieldSource $isFlagged={field.isFlagged}>
                  {field.source}
                </FieldSource>
              </Field>
            ))}
          </FieldGrid>
          <CountDivider />
          <div>
            <CountDatesHeading>{countDatesHeading(count)}</CountDatesHeading>
            <CountDates>
              {countDates(count).map((date) => (
                <CountDate key={date.key}>
                  <CountDateKey>{date.key}</CountDateKey>
                  <CountDateValue>{date.value}</CountDateValue>
                </CountDate>
              ))}
            </CountDates>
          </div>
          <CountTabs count={count} stages={stages} />
        </CountDetails>
      )}
    </CountArticle>
  );
}
