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

import { rem, rgba } from "polished";
import { Form } from "react-bootstrap";
import styled, { css } from "styled-components";

import { palette, typography } from "~design-system";

import { statusStyles } from "../../../BadgePill/BadgePill";

export const ClassificationForm = styled(Form)`
  padding: 40px;
  margin-left: 1px;
  margin-top: 120px;
  border-left: 1px solid ${palette.slate20};
  background-color: ${palette.marble3};
`;

export const FlexColumn = styled.div`
  display: flex;
  flex-direction: column;
`;

export const FullWidthHr = styled.hr`
  width: 100%;
`;

export const FormTitle = styled.div`
  text-align: left;
  margin-bottom: 5px;
  font-size: ${rem(24)};
  color: black;
  width: 100%;
`;

export const StickyHeader = styled.div<{
  $headerVisible?: boolean;
}>`
  position: fixed;
  z-index: 4000;
  display: flex;
  justify-content: space-between;
  flex-direction: row;
  align-items: center;
  background: white;
  padding: 10px 20px;
  border-bottom: 1px solid ${palette.slate20};
  border-left: 1px solid ${palette.slate20};
  transition: all 0.5s ease-in-out;
  width: -webkit-fill-available;

  ${({ $headerVisible }) =>
    !$headerVisible &&
    `
    height: 60px;
    transition: all 0.5s ease-in-out;
    position: fixed;`}
`;

export const SubHeading = styled.div<{
  $headerVisible?: boolean;
}>`
  width: 100%;
  font-size: ${rem(14)};
  margin: 5px 0;

  ${({ $headerVisible }) =>
    !$headerVisible &&
    `
    display: none;
  `}
`;

export const ReferTo = styled.div<{
  $headerVisible?: boolean;
}>`
  display: ${({ $headerVisible }) => ($headerVisible ? "flex" : "none")};
  align-items: center;
  gap: ${rem(18)};
  margin-top: ${rem(16)};
`;

export const ReferToLabel = styled.span`
  ${typography.Sans12}
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${palette.slate60};
`;

export const ResourceLink = styled.a`
  ${typography.Sans14}
  display: inline-flex;
  align-items: center;
  gap: ${rem(8)};
  padding-bottom: ${rem(2)};
  border-bottom: 1px solid ${palette.slate30};
  color: ${palette.text.links};
  text-decoration: none;

  &:hover,
  &:focus {
    color: ${palette.pine4};
    border-bottom-color: ${palette.text.links};
  }
`;

export const SubsectionHeading = styled.div`
  color: black;
  font-weight: 600;
  font-size: ${rem(18)};
`;

export const StatusBadge = styled.div<{
  $headerVisible?: boolean;
}>`
  padding: 15px;
  margin: 10px 0;
  display: flex;
  flex-direction: row;
  align-items: center;
  box-shadow:
    0 0 1px rgba(var(--slate-rgb), 0.1),
    0 4px 8px rgba(var(--slate-rgb), 0.06),
    0 8px 56px rgba(var(--slate-rgb), 0.12);
  ${({ $headerVisible }) =>
    !$headerVisible &&
    `
  align-items: center;
  text-wrap: nowrap;
  `}
`;

export const LevelBadge = styled.div<{
  $headerVisible?: boolean;
}>`
  display: flex;
  flex-direction: column;
  ${({ $headerVisible }) =>
    !$headerVisible &&
    `
    flex-direction: row;
    align-items: center;
    `}
`;

export const CurrentLevelLabel = styled.div`
  font-size: ${rem(12)};
`;

export const CurrentLevelValue = styled.div`
  font-weight: 700;
  color: ${palette.text.primary};
  padding: 0px 5px;
`;

export const SaveStatus = styled.div`
  flex-grow: 5;
  font-size: ${rem(12)};
  margin: 0px 5px;
`;

export const VerticalHr = styled.hr`
  transform: rotate(90deg);
  width: 40px;
  color: ${palette.slate60};
  margin: 2px;
`;

// for questions

export const QuestionBox = styled.div<{
  $required?: boolean;
}>`
  display: flex;
  flex-direction: column;
  margin: 10px 0px;
  background: white;
  padding: 18px;
  border: 1px solid ${palette.slate40};
  border-radius: 10px;

  ${({ $required }) =>
    $required &&
    `background: rgba(224, 168, 82, 0.05);
    border: 1px solid rgba(224, 168, 82, 0.55);
    `}
`;

// Uses the same warning colors as an unanswered QuestionBox.
export const QuestionWarning = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 16px;
  padding: 11px 23px;
  border-radius: 6px;
  font-size: ${rem(14)};
  background: rgba(224, 168, 82, 0.15);
  border: 1px solid rgba(224, 168, 82, 0.55);
  color: #6b4a14;
`;

export const QuestionWarningIcon = styled.span`
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: rgb(224, 168, 82);
  color: ${palette.white};
  font-size: ${rem(14)};
  font-weight: 700;
`;

export const QuestionWarningTitle = styled.span`
  color: ${palette.pine1};
  font-weight: 700;
`;

export const QuestionStatusBadge = styled.div<{ $status: string }>`
  font-weight: 700;
  padding: 5px 8px;
  margin-right: 10px;
  border-radius: 999px;
  font-size: ${rem(12)};
  width: fit-content;
  text-wrap: nowrap;
  height: fit-content;
  ${({ $status }) => {
    if ($status === "AUTO-FILLED") {
      return `color: ${palette.pine3};
    background-color: rgba(0, 196, 157, 0.16);`;
    }
    // The same blue as the Finalized status pill.
    if ($status === "EDITED") {
      return `color: ${statusStyles.BLUE.color};
    background-color: ${statusStyles.BLUE.backgroundColor};`;
    }
    if ($status === "REQUIRED") {
      return `color: ${palette.signal.important};
    background-color: ${rgba(palette.signal.important, 0.16)};`;
    }
    return `color: rgb(138, 100, 32);
    background-color: rgba(224, 168, 82, 0.22);`;
  }}
`;

export const QuestionTextArea = styled.textarea`
  width: 100%;
  min-height: 64px;
  border: 1px solid ${palette.slate20};
  border-radius: 8px;
  color: ${palette.slate85};
  padding: 10px 12px;
  font-size: ${rem(14)};
`;

export const FormFooter = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
  margin: 10px 10px;
`;

export const RemainingFields = styled.div<{ $remaining: boolean }>`
  color: rgb(138, 100, 32);
  font-size: ${rem(14)};
  font-weight: 600;
  ${({ $remaining }) =>
    $remaining
      ? `
      color: rgb(138, 100, 32);
    `
      : `
    color: ${palette.pine3}`}
`;

export const ScoringNote = styled.div`
  color: ${palette.slate60};
  font-size: ${rem(14)};
  margin: 8px 0;
`;

export const SectionHeading = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: space-between;
`;

export const SectionTitle = styled.div`
  font-weight: 600;
  color: black;
`;

export const TotalScore = styled.span`
  font-size: ${rem(24)};
  color: black;
`;

/*
 * Styling Below for the individual questions
 */

export const StyledQuestionButton = styled.div`
  background: white;
  border-radius: 10px;
  margin: 5px;
  font-size: ${rem(14)};

  &:has(input:checked) {
    border-color: ${palette.pine3};
  }

  &:hover {
    cursor: pointer;
  }
`;

export const QuestionHeader = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: space-between;
`;

export const RequiredAsterisk = styled.span`
  color: ${palette.signal.error};
`;

export const QuestionHeaderRight = styled.div`
  display: flex;
  flex-direction: row;
`;

export const QuestionScore = styled.div`
  font-weight: 600;
  color: black;
`;

export const QuestionOptions = styled.div`
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
`;

export const QuestionNotesSection = styled.div`
  display: flex;
  flex-direction: column;
  width: 80%;
`;

export const OptionScore = styled.span`
  color: ${palette.slate50};
`;

export const NumberQuestionContainer = styled.div`
  width: 100%;
`;

export const NumberQuestionError = styled.div`
  color: rgb(138, 100, 32);
`;

// The columns are the count input, the multiplier, the equals sign, and the
// score. The multiplier and score columns have fixed widths so that a longer
// score does not move the input.
export const NumberCalculation = styled.div`
  display: grid;
  grid-template-columns: auto 6ch auto 5ch;
  column-gap: 8px;
  align-items: center;
  flex-shrink: 0;
`;

export const NumberScore = styled.div`
  text-align: right;
`;

export const QuestionDescription = styled.div`
  color: ${palette.slate50};
  font-size: ${rem(14)};
  margin: 8px 0;
`;

export const QuestionDescriptionLink = styled.a`
  color: ${palette.text.links};
  text-decoration: none;

  svg {
    margin-left: ${rem(4)};
    vertical-align: -1px;
  }

  &:hover,
  &:focus {
    color: ${palette.pine4};
  }
`;

export const QuestionDescriptionLinkText = styled.span`
  text-decoration: underline;
`;

export const OptionText = styled.div`
  display: flex;
  flex-direction: column;
`;

export const OptionSubtext = styled.span`
  color: ${palette.slate60};
  font-size: ${rem(13)};
`;

export const QuestionTitle = styled.div`
  font-weight: 600;
  font-size: ${rem(16)};
  color: black;
`;

export const FormInput = styled.input`
  border-radius: 5px;
  border: 1px grey solid;
  height: 30px;
  max-width: 70px;
  margin: 0 10px;
  text-align: center;
`;

export const PlacementsSubsection = styled.div`
  border-bottom: 1px ${palette.slate30} solid;
  width: 100%;
  padding: 12px;
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
`;

export const PlacementsSection = styled.div`
  border-radius: 8px;
  border: 1px grey solid;
  width: 100%;
  padding: 12px;
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
  margin: 5px;
  background: white;
`;

export const MultipleQuestionContainer = styled.div`
  border: 1px solid ${palette.slate30};
  border-radius: 10px;
  width: 100%;
  background: ${palette.marble1};
`;

export const MultipleSubsectionTitle = styled.div`
  background: ${palette.slate05};
  font-weight: 600;
  font-size: ${rem(14)};
  color: black;
  padding: 8px 10px;
  border-bottom: 1px solid ${palette.slate30};
`;

export const MultipleSubsubsectionBox = styled.div`
  width: 100%;
  &:last-child ${PlacementsSubsection} {
    border-bottom: none;
  }
`;

export const MultipleSubsubsectionLabel = styled(FlexColumn)`
  ${typography.Sans14}
`;

export const MultiplierLabel = styled.div`
  white-space: nowrap;
`;

export const ViewMoreQuestionNotes = styled.button`
  color: ${palette.pine4};
  border: none;
  background: none;
  font-weight: 500;
  padding: 5px;
  text-align: left;
`;

export const NotesBox = styled.div`
  border-left: 2px solid ${palette.slate20};
  margin-left: 5px;
  padding: 2px;
`;

export const NotesRow = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  color: ${palette.slate70};
`;

export const NoNoteFound = styled.div`
  font-style: italic;
  font-weight: 300;
  color: ${palette.slate70};
  display: flex;
  flex-direction: row;
  border-left: 2px solid ${palette.slate20};
  margin-left: 5px;
  padding-left: 5px;
`;

export const NoteHeader = styled.div`
  color: ${palette.slate90};
  font-weight: 500;
  margin: 5px;
`;

export const NoteMisconducts = styled.div`
  display: flex;
  flex-grow: 0;
  text-wrap: wrap;
  font-weight: 300;
  color: ${palette.slate70};
  padding-left: 5px;
  margin-left: 5px;
`;

export const NoteDate = styled.div`
  display: flex;
  flex-grow: 0;
  text-wrap: nowrap;
  font-weight: 300;
  color: ${palette.slate70};
  padding-left: 5px;
  margin-left: 5px;
`;

export const NoteEvent = styled.div`
  flex: 1;
`;

export const NoteStatute = styled.div<{ $widthCh: number }>`
  flex: none;
  width: ${({ $widthCh }) => $widthCh}ch;
  padding-right: 0.75em;
  box-sizing: content-box;
`;

export const NoteField = styled.div`
  color: ${palette.slate70};
  display: flex;
  flex-direction: row;
  padding-left: 5px;
`;

// Doubles the class (&&) so these rules outrank the note styles above.
export const NotesContainer = styled.div<{ $preview?: boolean }>`
  ${({ $preview }) =>
    $preview &&
    css`
      &&,
      && * {
        color: black;
      }

      && ${NotesRow} {
        justify-content: flex-start;
      }

      && ${NotesBox}, && ${NoNoteFound} {
        border-left: 2px solid black;
      }
    `}
`;

export const LeftFooter = styled.div`
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-around;
`;

export const ScoreSection = styled.div`
  display: flex;
  flex-direction: column;
  border-right: 1px solid ${palette.slate10};
  padding-right: 20px;
  margin-right: 20px;
`;

export const ScoreCapNote = styled.div`
  max-width: ${rem(320)};
  margin-top: 4px;
  color: rgb(138, 100, 32);
  font-size: ${rem(14)};
  font-weight: 500;
`;

export const ScoreSupportingText = styled.span`
  font-size: ${rem(14)};
  color: ${palette.slate80};
  font-weight: 600;
`;
