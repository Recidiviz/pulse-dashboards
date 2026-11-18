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

import * as Sentry from "@sentry/react";
import { observer } from "mobx-react-lite";
import { ReactNode, useRef } from "react";
import toast from "react-hot-toast";

import {
  calculateUsMiClassificationLevels,
  ClassificationNote,
  UsMiAssessmentQuestionNote,
  usMiDepartureReasons,
  usMiFemaleLevelBreakdowns,
  usMiMaleLevelBreakdowns,
  usMiWaiverReasons,
} from "~datatypes";
import { Button, Icon, palette, StepDot } from "~design-system";

import { useFeatureVariants } from "../../../../../components/StoreProvider";
import { formatWorkflowsDate } from "../../../../../utils";
import { UsMiInitialClassificationForm } from "../../../../../WorkflowsStore/Opportunity/Forms/UsMiInitialClassification2026Form";
import { UsMiReviewClassificationForm } from "../../../../../WorkflowsStore/Opportunity/Forms/UsMiReviewClassification2026Form";
import { WorkflowsBadgePill } from "../../../../BadgePill/BadgePill";
import { useOpportunityFormContext } from "../../../OpportunityFormContext";
import {
  PaginatedPrintablePages,
  PrintableBlock,
} from "../../../PaginatedPrintablePages";
import { generate } from "../../../PDFFormGenerator";
import { PrintablePageContainer } from "../../../styles";
import { classificationPdfFilename } from "../classificationPdfFilename";
import { questionNoteRows } from "../FormNotes";
import { FormStages } from "../FormUsMiClassification";
import { NoNoteFound, NotesContainer, SectionTitle } from "../Styles";
import { ClassificationText, OverrideContainer } from "./OverrideStyle";
import {
  AfterCompleteHeading,
  AfterCompleteList,
  BlackHr,
  BoldValue,
  CardHr,
  CenteredSpaceBetweenRow,
  CompletionCard,
  CompletionCardBody,
  CompletionCardHeader,
  CompletionCardText,
  DownloadBar,
  FullWidth,
  InfoGrid,
  LevelFlow,
  LevelSection,
  LevelStep,
  PageHr,
  PageTitle,
  PointRangeItem,
  PointRanges,
  PreviewBlock,
  PreviewFormSection,
  PreviewNotesBox,
  QuestionNotesIndent,
  QuestionRow,
  ReadOnlyCard,
  ReadOnlyCompletedBy,
  ReadOnlyHr,
  ReadOnlyLabel,
  ReadOnlyRow,
  SignatureBlock,
  SignatureLine,
  SignatureRow,
  StepList,
  StepRow,
  SubtotalRow,
  TableCell,
} from "./PreviewStyle";
import { SummaryBanner } from "./SummaryBanner";

/**
 * Returns the printable blocks for a question or for one subsection of it: the
 * heading, one block per note row, and the footer. A list of notes longer than
 * a page continues on the next one, because the page can break between any
 * two rows. The heading stays with the first row and the footer with the last.
 *
 * Args:
 *   key: Prefix that makes the keys of these blocks unique on the form.
 *   heading: The question text and score, printed above the notes.
 *   note: The data behind the notes, if the resident has any.
 *   noteInfo: The question's note configuration. Without it no notes print.
 *   footer: Content that closes the question, printed below the notes.
 */
function questionBlocks({
  key,
  heading,
  note,
  noteInfo,
  footer,
}: {
  key: string;
  heading: ReactNode;
  note: ClassificationNote | null | undefined;
  noteInfo: UsMiAssessmentQuestionNote | undefined;
  footer?: ReactNode;
}): PrintableBlock[] {
  const { rows, notFound } = noteInfo
    ? questionNoteRows(note, noteInfo)
    : { rows: [], notFound: false };

  const noteContents = notFound
    ? [<NoNoteFound key="not-found">{noteInfo?.notfound}</NoNoteFound>]
    : rows.map((row, index) => (
        <PreviewNotesBox
          key={row.key}
          $first={index === 0}
          $last={index === rows.length - 1}
        >
          {row}
        </PreviewNotesBox>
      ));

  const noteBlocks = noteContents.map((content, index) => ({
    // The index keeps the key unique when two rows show the same event and
    // date.
    key: `${key}-note-${index}`,
    content: (
      <PreviewBlock>
        <QuestionNotesIndent>
          <NotesContainer $preview>{content}</NotesContainer>
        </QuestionNotesIndent>
      </PreviewBlock>
    ),
    keepWithNext: !!footer && index === noteContents.length - 1,
  }));

  return [
    {
      key,
      content: <PreviewBlock>{heading}</PreviewBlock>,
      keepWithNext: noteBlocks.length > 0 || !!footer,
    },
    ...noteBlocks,
    ...(footer
      ? [
          {
            key: `${key}-footer`,
            content: <PreviewBlock>{footer}</PreviewBlock>,
          },
        ]
      : []),
  ];
}

export const UsMiClassificationPreviewScreen = observer(
  function UsMiClassificationPreviewScreen({
    onChangeNavigation,
  }: {
    onChangeNavigation: (page: FormStages) => void;
  }) {
    const today = formatWorkflowsDate(new Date());
    const form = useOpportunityFormContext() as
      | UsMiInitialClassificationForm
      | UsMiReviewClassificationForm;

    const { usMiCanFinalizeClassification } = useFeatureVariants();
    const { formData, derivedData, draftData } = form;

    const readOnly = form.opportunity.isCompleted;
    const previewRef = useRef<HTMLDivElement>(null);

    const residentName = (
      <span className="fs-exclude">{form.person.displayName}</span>
    );

    const steps = [
      {
        id: "coms-complete",
        text: "The current COMS classification screen is complete.",
      },
      {
        id: "departure-d12",
        text: "True Security Level uses departure reason D12: Classification Pilot Based Departure.",
      },
      {
        id: "supervisor-approval",
        text: "The classification has been submitted for supervisor approval in COMS.",
      },
      {
        id: "past-classifications",
        text: (
          <>
            The classification moves to past classifications on {residentName}’s
            profile.
          </>
        ),
      },
    ];

    const FinalizeForm = () => {
      form.opportunity.setCompletedIfEligible();
    };

    const completedUpdate = form.opportunity.updates?.completed?.update;
    // date is null until Firestore resolves the serverTimestamp() written on
    // finalize, so the line briefly shows no date right after finalizing.
    const completedDate = completedUpdate?.date
      ? formatWorkflowsDate(completedUpdate.date.toDate())
      : undefined;

    const tableRows = {
      "Prisoner Number": (
        <span className="fs-exclude">{form.person.displayId}</span>
      ),
      "Prisoner Name": residentName,

      // Purpose & Supervisor reviewing are intentionally left
      // blank as staff will fill this out manually
      Purpose: "",

      "Assessed date": completedDate ?? today,
      "Assessed by": (
        <span className="fs-exclude">
          {completedUpdate?.by ?? form.currentUserId}
        </span>
      ),
      "Supervisor reviewing": "",
      "Assessed work unit": form.person.unitId,
    };

    const documentNumber = form.formTitle.includes("Initial")
      ? "CSJ-480-P"
      : "CSJ-481-P";

    const levelBreakdowns =
      form.person.gender === "MALE"
        ? usMiMaleLevelBreakdowns
        : usMiFemaleLevelBreakdowns;

    const { calculatedLevel, trueLevel, actualLevel } =
      calculateUsMiClassificationLevels({
        totalScore: derivedData.totalScore,
        override1_2Selection: draftData.override1_2Selection,
        override2_2Selection: draftData.override2_2Selection,
        currentLevel: form.displayCustodyLevel,
        levelBreakdowns,
      });

    const levelRows = [
      {
        "Total points": derivedData.totalScore,
        "Calculated level": calculatedLevel,
      },
      {
        Departure: draftData.override1_1Selection
          ? usMiDepartureReasons[draftData.override1_1Selection]
          : undefined,
        "True Security Level": trueLevel,
      },
      {
        Waiver: draftData.override2_1Selection
          ? usMiWaiverReasons[draftData.override2_1Selection]
          : undefined,
        "Actual Placement Level": actualLevel,
      },
    ];

    const pageHeader = (
      <>
        <CenteredSpaceBetweenRow>
          <div>
            <div>Michigan Department of Corrections</div>
            <PageTitle>Security Classification: {form.formTitle}</PageTitle>
          </div>
          <div>
            <div>{documentNumber}</div>
            <div>2026 Pilot</div>
          </div>
        </CenteredSpaceBetweenRow>
        <PageHr />
      </>
    );

    // Each block stays whole on one printed page.
    const blocks: PrintableBlock[] = [
      {
        key: "info",
        content: (
          <InfoGrid>
            {Object.entries(tableRows).map(([key, value]) => (
              <TableCell key={key}>
                <div>{key}</div>
                <BoldValue>{value}</BoldValue>
              </TableCell>
            ))}
          </InfoGrid>
        ),
      },
      {
        key: "levels",
        content: (
          <LevelSection>
            Current Security Level:{" "}
            <BoldValue as="span">{form.displayCustodyLevel}</BoldValue>
            <LevelFlow>
              {levelRows.map((section, s_index) => {
                const arrow = levelRows.length === s_index + 1;
                return (
                  <LevelStep key={Object.keys(section)[0]}>
                    <FullWidth>
                      {Object.entries(section).map(([key, value]) => {
                        return (
                          <TableCell key={key}>
                            <div>{key}</div>
                            <BoldValue>
                              {value === undefined || value === null
                                ? "None"
                                : value}
                            </BoldValue>
                          </TableCell>
                        );
                      })}
                    </FullWidth>
                    {!arrow && <Icon kind="Next" size={10} />}
                  </LevelStep>
                );
              })}
            </LevelFlow>
            <PointRanges>
              <div>Point ranges:</div>
              {levelBreakdowns.map((value) => (
                <PointRangeItem
                  key={value.title}
                >{`${value.title} ${value.range}`}</PointRangeItem>
              ))}
            </PointRanges>
          </LevelSection>
        ),
      },
    ];

    let questionNumber = 0;

    const downloadForm = async () => {
      if (!previewRef.current) return;
      form.markDownloading();

      try {
        const pdf = await generate(
          previewRef.current,
          `${PrintablePageContainer}`,
        );
        pdf.save(
          classificationPdfFilename({
            lastName: form.person.fullName.surname ?? "",
            prisonerNumber: form.person.displayId,
            formType: form.formTitle,
            date: completedUpdate?.date?.toDate() ?? new Date(),
            isDraft: !readOnly,
          }),
        );
        if (readOnly) await form.recordSuccessfulDownload();
      } catch (e) {
        Sentry.captureException(e);
        toast.error("Error downloading the classification form.", {
          position: "bottom-left",
        });
      } finally {
        form.formIsDownloading = false;
      }
    };

    form.questionList?.forEach((section, s_index) => {
      section.questions.forEach((question, q_index) => {
        questionNumber += 1;
        const currentQuestionNumber = questionNumber;
        const questionKey = `s${s_index + 1}q${currentQuestionNumber}`;

        const selectionKey = `${questionKey}Selection`;
        const scoreKey = `${questionKey}Score`;
        const notesKey = `${questionKey}Notes`;

        const rawSelection = formData[selectionKey];
        const selection =
          typeof rawSelection === "number" ? rawSelection : undefined;
        const selectedOption =
          question.type === "SINGLE" && selection !== undefined
            ? question.options[selection]
            : undefined;

        const score =
          derivedData[
            scoreKey as Extract<keyof typeof derivedData, `${string}Score`>
          ];

        const note =
          derivedData[
            notesKey as Extract<keyof typeof derivedData, `${string}Notes`>
          ];

        const isFirstInSection = q_index === 0;
        const isLastInSection = q_index === section.questions.length - 1;

        // The section heading shares a block with the first question, and the
        // subtotal with the last, so that neither prints alone on a page.
        const questionHeader = (
          <>
            {isFirstInSection && (
              <>
                <CenteredSpaceBetweenRow>
                  <SectionTitle>{section.title}</SectionTitle>
                  <div>{derivedData["subscores"][s_index]} Points</div>
                </CenteredSpaceBetweenRow>
                <BlackHr />
              </>
            )}
            <QuestionRow>
              <div>{currentQuestionNumber}.</div>
              <div>{question.title}</div>
              <div>
                {question.type === "NUMBER" && (
                  <div>
                    <BoldValue as="span">{selection}</BoldValue>
                    <span> x {question.multiplier}</span>
                  </div>
                )}
                {question.type === "SINGLE" && (
                  <div>{selectedOption?.text}</div>
                )}
              </div>
              <div>{score}</div>
            </QuestionRow>
          </>
        );

        const questionFooter = (
          <>
            <BlackHr />
            {isLastInSection && (
              <SubtotalRow>
                {section.title} subtotal {form.derivedData.subscores[s_index]}{" "}
                pts
              </SubtotalRow>
            )}
          </>
        );

        if (question.type !== "MULTIPLE") {
          blocks.push(
            ...questionBlocks({
              key: questionKey,
              heading: questionHeader,
              note,
              noteInfo: question.note,
              footer: questionFooter,
            }),
          );
          return;
        }

        // Each subsection of a MULTIPLE question has its own heading block,
        // holding its interval rows, followed by its notes.
        // Interval keys number the subsubsections across all subsections,
        // starting at 1.
        let intervalNumber = 0;
        question.subsections.forEach((subsection, subsectionIndex) => {
          // The first subsection is the current incarceration period and the
          // second is previous periods, which matches the CurrentNotes and
          // PastNotes entries in derivedData.
          const subsectionNotesKey = `${questionKey}${
            subsectionIndex === 0 ? "Current" : "Past"
          }Notes`;
          const subsectionNote =
            derivedData[
              subsectionNotesKey as Extract<
                keyof typeof derivedData,
                `${string}Notes`
              >
            ];

          const intervalRows = subsection.subsubsections.map((interval) => {
            intervalNumber += 1;
            const intervalKey = `${questionKey}_${intervalNumber}`;
            const count = formData[`${intervalKey}Selection`];
            const intervalScore =
              derivedData[
                `${intervalKey}Score` as Extract<
                  keyof typeof derivedData,
                  `${string}Score`
                >
              ];

            return (
              <QuestionRow key={intervalKey}>
                <div />
                <div>{interval.title}</div>
                <div>
                  <BoldValue as="span">
                    {typeof count === "number" ? count : ""}
                  </BoldValue>
                  <span> x {interval.multiplier}</span>
                </div>
                <div>{intervalScore}</div>
              </QuestionRow>
            );
          });

          blocks.push(
            ...questionBlocks({
              key: `${questionKey}-${subsectionIndex}`,
              heading: (
                <>
                  {subsectionIndex === 0 && questionHeader}
                  <QuestionRow>
                    <div />
                    <BoldValue>{subsection.subtitle}</BoldValue>
                  </QuestionRow>
                  {intervalRows}
                </>
              ),
              note: subsectionNote,
              noteInfo: question.note,
              footer:
                subsectionIndex === question.subsections.length - 1
                  ? questionFooter
                  : undefined,
            }),
          );
        });
      });
    });

    blocks.push({
      key: "signatures",
      content: (
        <PreviewBlock>
          <SignatureRow>
            <SignatureBlock>
              <SignatureLine />
              <div>Assessed by / date</div>
            </SignatureBlock>
            <SignatureBlock>
              <SignatureLine />
              <div>Supervisor reviewing / date</div>
            </SignatureBlock>
          </SignatureRow>
        </PreviewBlock>
      ),
    });

    return (
      <OverrideContainer>
        {!readOnly && (
          <Button
            type="button"
            kind="secondary"
            onClick={() => onChangeNavigation("OVERRIDE")}
          >
            Back
          </Button>
        )}
        {readOnly && (
          <ReadOnlyCard>
            <ReadOnlyLabel>Read Only</ReadOnlyLabel>
            <ReadOnlyHr />
            <ReadOnlyRow>
              <div>
                <ReadOnlyCompletedBy>Recidiviz</ReadOnlyCompletedBy>
                <div>
                  Completed {completedDate} by{" "}
                  <span className="fs-exclude">{completedUpdate?.by}</span>
                </div>
              </div>
              <div>
                <WorkflowsBadgePill text="Completed" palette="GREEN" />
              </div>
            </ReadOnlyRow>
          </ReadOnlyCard>
        )}
        {usMiCanFinalizeClassification && (
          <CompletionCard>
            <CompletionCardHeader>
              <ClassificationText
                $fontWeight={600}
                $color={palette.text.primary}
                $fontSize={18}
              >
                {form.type} Classification Summary
              </ClassificationText>

              <Button
                kind="primary"
                onClick={() => FinalizeForm()}
                disabled={readOnly}
              >
                Complete Classification
              </Button>
            </CompletionCardHeader>
            <CardHr />
            <CompletionCardBody>
              <ClassificationText
                $fontWeight={500}
                $color={palette.text.primary}
                $fontSize={16}
              >
                Confirm that the classification has been entered in COMS
              </ClassificationText>
              <CompletionCardText>
                The PC enters the classification in COMS. Check that COMS
                matches the values here, then complete.
              </CompletionCardText>
              <StepList>
                {steps.map((step, index) => (
                  <StepRow key={step.id}>
                    <StepDot
                      $isCompleted={true}
                      $isCurrent={false}
                      $compact={false}
                      $accentColor={palette.pine3}
                    >
                      {index + 1}
                    </StepDot>
                    <ClassificationText as="span" $padding="0 0 0 5px">
                      {step.text}
                    </ClassificationText>
                  </StepRow>
                ))}
              </StepList>
              <AfterCompleteHeading>After you complete</AfterCompleteHeading>
              <AfterCompleteList>
                <li>Answers and overrides are locked.</li>
                <li>
                  The classification moves to Past classifications on{" "}
                  {residentName}’s profile.
                </li>
                <li>You can still download the form.</li>
              </AfterCompleteList>
            </CompletionCardBody>
          </CompletionCard>
        )}
        <SummaryBanner final={true} />
        <PreviewFormSection id="preview-form" ref={previewRef}>
          <DownloadBar id="buttons">
            <div>{readOnly ? "Printed Form" : "Draft Printed Form"}</div>
            <Button
              onClick={() => downloadForm()}
              disabled={form.formIsDownloading}
            >
              {form.formIsDownloading ? "Downloading..." : "Download"}
            </Button>
          </DownloadBar>
          <PaginatedPrintablePages pageHeader={pageHeader} blocks={blocks} />
        </PreviewFormSection>
      </OverrideContainer>
    );
  },
);
