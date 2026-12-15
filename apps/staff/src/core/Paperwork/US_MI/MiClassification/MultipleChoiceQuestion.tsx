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

import { observer } from "mobx-react-lite";
import { ChangeEventHandler, useState } from "react";

import {
  AssessmentOption,
  US_MI_NO_ASSAULTIVE_MISCONDUCT_CAP_NOTE,
  UsMiAssessmentQuestionSpec,
} from "~datatypes";
import { Icon, IconSVG } from "~design-system";
import * as Styled from "~sentencing-client/components/CaseDetails/CaseDetails.styles";

import { UsMiInitialClassificationForm } from "../../../../WorkflowsStore/Opportunity/Forms/UsMiInitialClassification2026Form";
import { UsMiReviewClassificationForm } from "../../../../WorkflowsStore/Opportunity/Forms/UsMiReviewClassification2026Form";
import { useOpportunityFormContext } from "../../OpportunityFormContext";
import { QuestionNotes } from "./FormNotes";
import { usMiIntervalTitle } from "./intervalTitle";
import {
  FlexColumn,
  FormInput,
  MultipleQuestionContainer,
  MultipleSubsectionTitle,
  MultipleSubsubsectionBox,
  MultipleSubsubsectionLabel,
  MultiplierLabel,
  NumberCalculation,
  NumberQuestionContainer,
  NumberQuestionError,
  NumberScore,
  OptionScore,
  OptionSubtext,
  OptionText,
  PlacementsSection,
  PlacementsSubsection,
  QuestionBox,
  QuestionDescription,
  QuestionDescriptionLink,
  QuestionDescriptionLinkText,
  QuestionHeader,
  QuestionHeaderRight,
  QuestionNotesSection,
  QuestionOptions,
  QuestionScore,
  QuestionStatusBadge,
  QuestionTitle,
  QuestionWarning,
  QuestionWarningIcon,
  QuestionWarningTitle,
  RequiredAsterisk,
  StyledQuestionButton,
} from "./Styles";

function QuestionDescriptionText({
  question,
}: {
  question: UsMiAssessmentQuestionSpec;
}) {
  const { description } = question;
  const link =
    question.type === "SINGLE" ? question.descriptionLink : undefined;
  const linkStart = link ? description.indexOf(link.text) : -1;
  if (!link || linkStart === -1) return description;

  const after = description.slice(linkStart + link.text.length);
  const punctuation = after.match(/^[.,;:]/)?.[0] ?? "";
  return (
    <>
      {description.slice(0, linkStart)}
      <QuestionDescriptionLink
        href={link.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${link.text} (opens in new tab)`}
      >
        <QuestionDescriptionLinkText>{link.text}</QuestionDescriptionLinkText>
        {punctuation}
        <Icon kind={IconSVG.Open} width={12} aria-hidden="true" />
      </QuestionDescriptionLink>
      {after.slice(punctuation.length)}
    </>
  );
}

function boundsMessage(bounds: number) {
  return `Counted as ${bounds} (max ${bounds})`;
}

type MiMultipleQuestionSpec = Extract<
  UsMiAssessmentQuestionSpec,
  { type: "MULTIPLE" }
>;

type MiQuestionSubsection = MiMultipleQuestionSpec["subsections"][number];

function useNumberInput(selectionKey: string, bounds: number) {
  const opportunityForm = useOpportunityFormContext();
  const inputNumber = opportunityForm.formData[selectionKey];

  const [lastWrite, setLastWrite] = useState<{
    value: number | "";
    error: string | null;
  } | null>(null);

  // The error describes the value onChange last wrote. Once the selection holds
  // anything else, such as after the form is reverted, the error no longer applies.
  const error =
    lastWrite && lastWrite.value === inputNumber ? lastWrite.error : null;

  const writeSelection = (value: number | "", error: string | null) => {
    setLastWrite({ value, error });
    opportunityForm.updateDraftData(selectionKey, value);
  };

  const onChange: ChangeEventHandler<HTMLInputElement> = (event) => {
    const value = event.target.value.trim();

    if (value === "" || Number(value) < 0 || !/^\d+$/.test(value)) {
      // this can't be deleteField() because that comes through as 0
      // which then doesn't work for the remaining field section
      writeSelection("", "Required. Enter a whole number of 0 or more");
      return;
    }

    const number = Number(value);
    if (bounds && number > bounds) {
      writeSelection(bounds, boundsMessage(bounds));
      return;
    }
    writeSelection(number, null);
  };

  return { inputNumber, onChange, error };
}

// Distributes over a union, so it collects the value types of every member
// rather than only those of keys the members share.
type ValueOf<T> = T extends unknown ? T[keyof T] : never;

function hasKey<T extends object, K extends PropertyKey>(
  obj: T,
  key: K,
): obj is T & Record<K, ValueOf<T>> {
  return key in obj;
}

// The initial and review forms have different MULTIPLE questions, so their
// interval score keys differ and hasKey checks that derivedData has scoreKey
// before reading it.
function useDerivedScore(scoreKey: string): number {
  const { derivedData } = useOpportunityFormContext() as
    | UsMiInitialClassificationForm
    | UsMiReviewClassificationForm;
  if (!hasKey(derivedData, scoreKey)) return 0;
  const score = derivedData[scoreKey];
  return typeof score === "number" ? score : 0;
}

// Renders both NUMBER and MULTIPLE questions - MULTIPLE questions are multiple
// NUMBER questions - divided by time intervals - and grouped together to provide
// a nested view displayed as one singular question with subsets such as 1a, 1b, 1c, etc.
// They both accept user text input and then multiply that number by a multiplier
// to deliver a bounded score.
const NumberMultiplierQuestion = observer(function NumberMultiplierQuestion({
  title,
  multiplier,
  bounds,
  keyPrefix,
  nested = false,
}: {
  title?: string;
  multiplier: number;
  bounds: number;
  keyPrefix: string;
  nested?: boolean;
}) {
  const { inputNumber, onChange, error } = useNumberInput(
    `${keyPrefix}Selection`,
    bounds,
  );
  const score = useDerivedScore(`${keyPrefix}Score`);

  const Container = nested ? MultipleSubsubsectionBox : NumberQuestionContainer;
  const Row = nested ? PlacementsSubsection : PlacementsSection;
  const Label = nested ? MultipleSubsubsectionLabel : FlexColumn;

  return (
    <Container>
      <Row>
        <Label>
          <div>{title}</div>
          {error && <NumberQuestionError>{error}</NumberQuestionError>}
        </Label>
        <NumberCalculation>
          <FormInput
            value={inputNumber ?? ""}
            onChange={onChange}
            type="text"
          />
          <MultiplierLabel>x {multiplier}</MultiplierLabel>
          <div>=</div>
          <NumberScore>{score}</NumberScore>
        </NumberCalculation>
      </Row>
    </Container>
  );
});

// Interval keys number the subsubsections across all subsections, starting at
// 1, so firstInterval is the number of the section's first row.
export const MultipleSectionQuestion = observer(
  function MultipleSectionQuestion({
    section,
    questionKey,
    firstInterval,
  }: {
    section: MiQuestionSubsection;
    questionKey: string;
    firstInterval: number;
  }) {
    const form = useOpportunityFormContext() as
      | UsMiInitialClassificationForm
      | UsMiReviewClassificationForm;
    const dates = form.opportunity.record?.formInformation;
    return (
      <div>
        <MultipleSubsectionTitle>{section.subtitle}</MultipleSubsectionTitle>
        <div>
          {section.subsubsections.map((subsubsection, index) => (
            <NumberMultiplierQuestion
              key={subsubsection.title}
              title={usMiIntervalTitle(subsubsection, dates)}
              multiplier={subsubsection.multiplier}
              bounds={subsubsection.bounds}
              keyPrefix={`${questionKey}_${firstInterval + index}`}
              nested
            />
          ))}
        </div>
      </div>
    );
  },
);

export const SingleSelectionQuestion = function SingleSelectionQuestion({
  index,
  selection,
  value,
  onChangeSingle,
}: {
  index: number;
  selection: number | undefined;
  value: AssessmentOption;
  onChangeSingle: (index: number) => void;
}) {
  return (
    <StyledQuestionButton>
      <Styled.RecommendationOption
        selected={index === selection}
        onClick={() => onChangeSingle(index)}
      >
        <Styled.InputSelection
          type="radio"
          checked={index === selection}
          readOnly
        />
        <Styled.RecommendationDetails>
          <Styled.RecommendationOptionLabel smallFont={true}>
            <OptionText>
              {value.text}
              {value.subtext && <OptionSubtext>{value.subtext}</OptionSubtext>}
            </OptionText>
            <OptionScore>
              {value.score > 0 ? `+${value.score}` : value.score}
            </OptionScore>
          </Styled.RecommendationOptionLabel>
        </Styled.RecommendationDetails>
      </Styled.RecommendationOption>
    </StyledQuestionButton>
  );
};

export const ClassificationQuestion = observer(function ClassificationQuestion({
  questionSection,
  questionNumber,
  question,
}: {
  questionNumber: number;
  questionSection: number;
  question: UsMiAssessmentQuestionSpec;
}) {
  const questionKey = `s${questionSection}q${questionNumber}`;
  const selectionKey = `${questionKey}Selection`;
  const form = useOpportunityFormContext() as
    | UsMiInitialClassificationForm
    | UsMiReviewClassificationForm;
  const selection = form.formData[selectionKey] as number | undefined;

  const onChangeSingle = (index: number) => {
    form.updateDraftData(selectionKey, index);
  };

  const { derivedData } = form;
  const scoreKey = `s${questionSection}q${questionNumber}Score` as Exclude<
    Extract<keyof typeof derivedData, `${string}Score`>,
    "totalScore"
  >;

  const score = derivedData[scoreKey];

  type NotesKey = Extract<keyof typeof derivedData, `${string}Notes`>;

  // MULTIPLE questions split their notes into current and previous
  // incarceration periods.
  const isMultiple = question.type === "MULTIPLE";
  const note =
    derivedData[
      `${questionKey}${isMultiple ? "Current" : ""}Notes` as NotesKey
    ];
  const pastNote = isMultiple
    ? derivedData[`${questionKey}PastNotes` as NotesKey]
    : undefined;

  // MULTIPLE questions save one answer per interval row, numbered from 1.
  const answerKeys =
    question.type === "MULTIPLE"
      ? question.subsections
          .flatMap((s) => s.subsubsections)
          .map((_, i) => `${questionKey}_${i + 1}Selection`)
      : [selectionKey];
  // A question is edited once the user saves an answer that differs from the
  // pre-filled one. Changing it back to the pre-filled answer undoes this.
  const edited = answerKeys.some(
    (key) =>
      key in form.draftData &&
      form.draftData[key as keyof typeof form.draftData] !==
        form.prefilledData[key as keyof typeof form.prefilledData],
  );

  const status =
    (edited && "EDITED") || (question.autofilled !== false && "AUTO-FILLED");

  // Only the review form's derived data has levelFourCapApplies, which comes
  // from its assaultive misconducts question, s2q4, and only for men.
  const showCapWarning =
    questionKey === "s2q4" &&
    "levelFourCapApplies" in derivedData &&
    derivedData.levelFourCapApplies;

  const required = form.isQuestionUnanswered(
    selectionKey,
    questionNumber,
    question.type,
  );

  return (
    <QuestionBox $required={required}>
      <QuestionHeader>
        <QuestionTitle>
          {questionNumber}: {question.title}
          {required && <RequiredAsterisk>{` *`}</RequiredAsterisk>}
        </QuestionTitle>

        <QuestionHeaderRight>
          {status && (
            <QuestionStatusBadge $status={status}>{status}</QuestionStatusBadge>
          )}

          <QuestionScore>
            {typeof score === "number" ? score : "-"}
          </QuestionScore>
        </QuestionHeaderRight>
      </QuestionHeader>
      <QuestionDescription>
        <QuestionDescriptionText question={question} />
      </QuestionDescription>
      <FlexColumn>
        <QuestionOptions>
          {question.type === "SINGLE" &&
            question.options.map((value: AssessmentOption, index: number) => (
              <SingleSelectionQuestion
                key={value.text}
                value={value}
                selection={selection}
                index={index}
                onChangeSingle={onChangeSingle}
              />
            ))}
          {question.type === "NUMBER" && (
            <NumberMultiplierQuestion
              title={question.countDescriptor}
              multiplier={question.multiplier}
              bounds={question.bounds}
              keyPrefix={questionKey}
            />
          )}
          {question.type === "MULTIPLE" && (
            <MultipleQuestionContainer>
              {question.subsections.map((section, index) => (
                <MultipleSectionQuestion
                  key={section.subtitle}
                  section={section}
                  questionKey={questionKey}
                  firstInterval={question.subsections
                    .slice(0, index)
                    .reduce((n, s) => n + s.subsubsections.length, 1)}
                />
              ))}
            </MultipleQuestionContainer>
          )}
        </QuestionOptions>
        <QuestionNotesSection>
          <QuestionNotes noteInfo={question.note} note={note} />
          {isMultiple && question.note?.secondary && (
            <QuestionNotes
              noteInfo={{ ...question.note, header: question.note.secondary }}
              note={pastNote}
            />
          )}
        </QuestionNotesSection>
      </FlexColumn>
      {showCapWarning && (
        <QuestionWarning role="status">
          <QuestionWarningIcon aria-hidden>!</QuestionWarningIcon>
          <div>
            <QuestionWarningTitle>
              {US_MI_NO_ASSAULTIVE_MISCONDUCT_CAP_NOTE.title}
            </QuestionWarningTitle>{" "}
            {US_MI_NO_ASSAULTIVE_MISCONDUCT_CAP_NOTE.detail}
          </div>
        </QuestionWarning>
      )}
    </QuestionBox>
  );
});
