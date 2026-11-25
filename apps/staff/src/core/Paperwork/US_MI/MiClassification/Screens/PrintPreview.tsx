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
import { ReactNode, useRef } from "react";
import toast from "react-hot-toast";

import { ClassificationNote, UsMiAssessmentQuestionNote } from "~datatypes";
import { Button, Icon } from "~design-system";

import {
  PaginatedPrintablePages,
  PrintableBlock,
} from "../../../PaginatedPrintablePages";
import { generate } from "../../../PDFFormGenerator";
import { PrintablePageContainer } from "../../../styles";
import { UsMiClassificationSummary } from "../classificationSummary";
import { questionNoteRows } from "../FormNotes";
import { NoNoteFound, NotesContainer, SectionTitle } from "../Styles";
import {
  BlackHr,
  BoldValue,
  CenteredSpaceBetweenRow,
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
  ScoreBox,
  SubtotalRow,
  TableCell,
} from "./PreviewStyle";

/** The details printed at the top of the form, about the resident and assessment. */
export type UsMiClassificationPrintDetails = {
  prisonerNumber: string;
  prisonerName: string;
  assessedDate: string;
  assessedBy: string | undefined;
  workUnit: string | undefined;
};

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

/** Returns the letter that labels the score at index, so 0 is "A". */
function scoreLetter(index: number): string {
  return String.fromCharCode("A".charCodeAt(0) + index);
}

/** Returns the printable blocks of the form, in order. */
function formBlocks(
  summary: UsMiClassificationSummary,
  details: UsMiClassificationPrintDetails,
): PrintableBlock[] {
  const tableRows = {
    "Prisoner Number": (
      <span className="fs-exclude">{details.prisonerNumber}</span>
    ),
    "Prisoner Name": <span className="fs-exclude">{details.prisonerName}</span>,

    // Purpose & Supervisor reviewing are intentionally left
    // blank as staff will fill this out manually
    Purpose: "",

    "Assessed date": details.assessedDate,
    "Assessed by": <span className="fs-exclude">{details.assessedBy}</span>,
    "Supervisor reviewing": "",
    "Assessed work unit": details.workUnit,
  };

  // The section subtotals are A, B, C and so on, and the total takes the next
  // letter, so a form with three sections prints "Total points [D] = A + B + C".
  // Currently, as set up, when there are no subtotals, the Total is still labeled as A
  const sectionLetters = summary.sections.map((_, index) => scoreLetter(index));
  const totalPointsLabel = (
    <>
      Total points <ScoreBox>{scoreLetter(sectionLetters.length)}</ScoreBox>
      {sectionLetters.length > 0 && ` = ${sectionLetters.join(" + ")}`}
    </>
  );

  const levelRows = [
    {
      "Total points": summary.totalScore,
      "Calculated level": summary.calculatedLevel,
    },
    {
      Departure: summary.departureReason,
      "True Security Level": summary.trueLevel,
    },
    {
      Waiver: summary.waiverReason,
      "Actual Placement Level": summary.actualLevel,
    },
  ];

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
          <BoldValue as="span">{summary.currentLevel}</BoldValue>
          <LevelFlow>
            {levelRows.map((section, s_index) => {
              const arrow = levelRows.length === s_index + 1;
              return (
                <LevelStep key={Object.keys(section)[0]}>
                  <FullWidth>
                    {Object.entries(section).map(([key, value]) => {
                      return (
                        <TableCell key={key}>
                          <div>
                            {key === "Total points" ? totalPointsLabel : key}
                          </div>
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
            {summary.levelBreakdowns.map((value) => (
              <PointRangeItem
                key={value.title}
              >{`${value.title} ${value.range}`}</PointRangeItem>
            ))}
          </PointRanges>
        </LevelSection>
      ),
    },
  ];

  summary.sections.forEach((section, sectionIndex) => {
    section.questions.forEach((question, q_index) => {
      const isFirstInSection = q_index === 0;
      const isLastInSection = q_index === section.questions.length - 1;

      // The section heading shares a block with the first question, and the
      // subtotal with the last, so that neither prints alone on a page.
      const questionHeader = (
        <>
          {isFirstInSection && (
            <>
              <SectionTitle>{section.title}</SectionTitle>
              <BlackHr />
            </>
          )}
          <QuestionRow>
            <div>{question.number}.</div>
            <div>{question.title}</div>
            <div>
              {question.type === "NUMBER" && (
                <div>
                  <BoldValue as="span">{question.count}</BoldValue>
                  <span> x {question.multiplier}</span>
                </div>
              )}
              {question.type === "SINGLE" && <div>{question.answer}</div>}
            </div>
            <div>{question.points}</div>
          </QuestionRow>
        </>
      );

      const questionFooter = (
        <>
          <BlackHr />
          {isLastInSection && (
            <SubtotalRow>
              {section.title} subtotal{" "}
              <ScoreBox>{scoreLetter(sectionIndex)}</ScoreBox> {section.points}{" "}
              pts
            </SubtotalRow>
          )}
        </>
      );

      if (question.type !== "MULTIPLE") {
        blocks.push(
          ...questionBlocks({
            key: question.key,
            heading: questionHeader,
            note: question.note,
            noteInfo: question.noteInfo,
            footer: questionFooter,
          }),
        );
        return;
      }

      // Each subsection of a MULTIPLE question has its own heading block,
      // holding its interval rows, followed by its notes.
      question.subsections.forEach((subsection, subsectionIndex) => {
        const intervalRows = subsection.intervals.map((interval) => (
          <QuestionRow key={`${question.key}-${interval.title}`}>
            <div />
            <div>{interval.title}</div>
            <div>
              <BoldValue as="span">{interval.count ?? ""}</BoldValue>
              <span> x {interval.multiplier}</span>
            </div>
            <div>{interval.points}</div>
          </QuestionRow>
        ));

        blocks.push(
          ...questionBlocks({
            key: `${question.key}-${subsectionIndex}`,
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
            note: subsection.note,
            noteInfo: subsection.noteInfo ?? question.noteInfo,
            footer:
              subsectionIndex === question.subsections.length - 1
                ? questionFooter
                : undefined,
          }),
        );
      });
    });
  });

  return blocks;
}

/**
 * Generates the PDF of a printed form and saves it as filename. Shows an
 * error toast and returns false when it fails.
 */
export async function saveClassificationPdf(
  element: HTMLElement,
  filename: string,
): Promise<boolean> {
  try {
    const pdf = await generate(element, `${PrintablePageContainer}`);
    pdf.save(filename);
    return true;
  } catch (e) {
    Sentry.captureException(e);
    toast.error("Error downloading the classification form.", {
      position: "bottom-left",
    });
    return false;
  }
}

/**
 * The printed Michigan classification form, paginated as it prints, with a
 * bar to download it. onDownload receives the element to generate the PDF
 * from.
 */
export function UsMiClassificationPrintPreview({
  summary,
  details,
  isDraft,
  downloading,
  onDownload,
}: {
  summary: UsMiClassificationSummary;
  details: UsMiClassificationPrintDetails;
  isDraft: boolean;
  downloading: boolean;
  onDownload: (element: HTMLElement) => void;
}) {
  const previewRef = useRef<HTMLDivElement>(null);
  const documentNumber = summary.formTitle.includes("Initial")
    ? "CSJ-480-P"
    : "CSJ-481-P";

  const pageHeader = (
    <>
      <CenteredSpaceBetweenRow>
        <div>
          <div>Michigan Department of Corrections</div>
          <PageTitle>Security Classification: {summary.formTitle}</PageTitle>
        </div>
        <div>
          <div>{documentNumber}</div>
          <div>2026 Pilot</div>
        </div>
      </CenteredSpaceBetweenRow>
      <PageHr />
    </>
  );

  return (
    <PreviewFormSection id="preview-form" ref={previewRef}>
      <DownloadBar id="buttons">
        <div>{isDraft ? "Draft Printed Form" : "Printed Form"}</div>
        <Button
          onClick={() => previewRef.current && onDownload(previewRef.current)}
          disabled={downloading}
        >
          {downloading ? "Downloading..." : "Download"}
        </Button>
      </DownloadBar>
      <PaginatedPrintablePages
        pageHeader={pageHeader}
        blocks={formBlocks(summary, details)}
      />
    </PreviewFormSection>
  );
}
