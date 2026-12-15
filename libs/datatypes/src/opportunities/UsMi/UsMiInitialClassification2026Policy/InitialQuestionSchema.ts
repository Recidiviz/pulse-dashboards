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

import type { SingleSectionAssessmentQuestionSpec } from "../../UsTn/reclassificationScoreUtils";

export type UsMiAssessmentQuestionNote = {
  header: string;
  secondary?: string;
  notfound: string;
};

export type UsMiAssessmentQuestionLink = {
  text: string;
  url: string;
};

export type SingleExtendedAssessmentQuestionSpec =
  SingleSectionAssessmentQuestionSpec & {
    description: string;
    descriptionLink?: UsMiAssessmentQuestionLink;
    note?: UsMiAssessmentQuestionNote;
    autofilled?: boolean;
  };

export type MultiplierExtendedAssessmentQuestionSpec = {
  title: string;
  type: "NUMBER";
  description: string;
  bounds: number;
  multiplier: number;
  countDescriptor?: string;
  note?: UsMiAssessmentQuestionNote;
  autofilled?: boolean;
};

// Months-ago boundaries that the record has a date for, plus 0 for today.
export type UsMiMonthsAgo = 0 | 6 | 12 | 24 | 36;

export type UsMiTimeIntervalSections = {
  title: string;
  description: string;
  autofilled: boolean;
  type: "MULTIPLE";
  note?: UsMiAssessmentQuestionNote;
  countDescriptor?: string;
  subsections: {
    subtitle: string;
    subsubsections: {
      title: string;
      multiplier: number;
      bounds: number;
      // The window this row counts, as [near, far] months ago. When the record
      // has the boundary dates, the form shows them in place of title.
      monthsAgo?: [UsMiMonthsAgo, UsMiMonthsAgo];
    }[];
  }[];
};

export type UsMiAssessmentQuestionSpec =
  | MultiplierExtendedAssessmentQuestionSpec
  | SingleExtendedAssessmentQuestionSpec
  | UsMiTimeIntervalSections;

export type UsMiAssessmentSectionsSpec = {
  title: string;
  questions: UsMiAssessmentQuestionSpec[];
};

export const miBaseInitialClassificationQuestions = [
  {
    title: "Criminal & incarceration history",
    questions: [
      {
        title:
          "Most recent release in past 60 months was at True Security Level V",
        type: "SINGLE",
        description:
          "Based on the most recent release to supervision or liberty in the past 60 months and the True Security Level at that release.",
        options: [
          { text: "Yes", score: 8 },
          { text: "No", score: 0 },
        ],
        note: {
          header: "Most recent release, past 60 months",
          notfound:
            "No release to supervision or liberty in the past 60 months.",
        },
      },
      {
        title:
          "Was sentenced for an assaultive felony conviction in past 36 months",
        type: "SINGLE",
        autofilled: false,
        description:
          "Not auto-filled. Review the relevant felony convictions below and determine if any are assaultive per MDOC policy.",
        descriptionLink: {
          text: "per MDOC policy",
          url: "https://docs.google.com/document/d/e/2PACX-1vQ4b7VYKufhnq6vhK67OeU0aeGYHmuf9AiZGnFck3vawuOoYeSx2sCmYEQsDyEQq80Ku-SxdqvX-w8k/pub",
        },
        options: [
          { text: "Yes", score: 1.6 },
          { text: "No", score: 0 },
        ],
        note: {
          header: "Felony convictions, past 36 months (sentence date)",
          notfound:
            "No felony convictions with a sentence date in the past 36 months.",
        },
      },
    ],
  },
  {
    title: "Disciplinary history",
    questions: [
      {
        title: "Administrative segregation placements in past 36 months",
        type: "NUMBER",
        countDescriptor: "Placements",
        description:
          "Auto-fills distinct administrative segregation placement starts (current and previous incarceration periods) in past 36 months. If a placement was for MSP referral, protective order with no other beds, or TB test refusal, manually subtract it from the count.",
        bounds: 99,
        multiplier: 4.2,
        note: {
          header: "Administrative segregation placements, past 36 months",
          notfound: "None recorded in the past 36 months.",
        },
      },
      {
        title: "Assaultive acts in jail in the past 12 months (max 4)",
        type: "SINGLE",
        autofilled: false,
        description: "Not auto-filled.",
        options: [
          { text: "None", score: 0 },
          { text: "One", score: 6.5 },
          { text: "Two", score: 13 },
          { text: "Three", score: 19.5 },
          { text: "Four or more", score: 26.0 },
        ],
      },
      {
        title:
          "Number of misconducts for assault, homicide, sexual violence, inciting a riot or strike",
        description:
          "Auto-fills misconduct counts based on defined windows and where each incident date falls.",
        autofilled: true,
        type: "MULTIPLE",
        note: {
          header:
            "Misconducts, past 6 months in current incarceration period (incident date)",
          secondary:
            "Misconducts, past 36 months in previous incarceration periods (incident date)",
          notfound: "None recorded",
        },
        subsections: [
          {
            subtitle: "Current incarceration period",
            subsubsections: [
              {
                title: "In past 6 months",
                monthsAgo: [0, 6],
                multiplier: 24.1,
                bounds: 0,
              },
            ],
          },
          {
            subtitle: "Previous incarceration period(s)",
            subsubsections: [
              {
                title: "In past 36 months",
                monthsAgo: [0, 36],
                multiplier: 9.7,
                bounds: 4,
              },
            ],
          },
        ],
      },
      {
        title:
          "Number of misconducts for fighting, threatening behavior, or possession of a weapon",
        description:
          "Auto-fills misconduct counts based on defined windows and where each incident date falls.",
        autofilled: true,
        type: "MULTIPLE",
        note: {
          header:
            "Misconducts, past 6 months in current incarceration period (incident date)",
          secondary:
            "Misconducts, past 36 months in previous incarceration periods (incident date)",
          notfound: "None recorded",
        },
        subsections: [
          {
            subtitle: "Current incarceration period",
            subsubsections: [
              {
                title: "In past 6 months",
                monthsAgo: [0, 6],
                multiplier: 6,
                bounds: 0,
              },
            ],
          },
          {
            subtitle: "Previous incarceration period(s)",
            subsubsections: [
              {
                title: "In past 36 months",
                monthsAgo: [0, 36],
                multiplier: 2,
                bounds: 4,
              },
            ],
          },
        ],
      },
      {
        title:
          "Number of other Class I or Class II misconducts in past 6 months in current incarceration period",
        type: "NUMBER",
        countDescriptor: "Misconducts",
        description:
          "Auto-fills misconduct counts based on defined windows and where each incident date falls. Doesn’t include misconducts counted in the assault or fighting questions above.",
        bounds: 0,
        multiplier: 1,
        note: {
          header: "Other Class I and II misconducts, past 6 months",
          notfound: "None recorded in the past 6 months",
        },
      },
    ],
  },
] satisfies UsMiAssessmentSectionsSpec[];

const miAgeInitialClassificationQuestion = {
  title: "Age",
  type: "SINGLE",
  description: "Auto-filled from date of birth.",
  options: [
    { text: "25 or Younger", score: 13.8 },
    { text: "26-30", score: 9.7 },
    { text: "31-35", score: 8.3 },
    { text: "36-40", score: 7.7 },
    { text: "41-49", score: 6.4 },
    { text: "50 or Older", score: 6.3 },
  ],
  note: {
    header: "Date of Birth",
    notfound: "No age found",
  },
} satisfies UsMiAssessmentQuestionSpec;

const miMaleAgeClassificationQuestions = {
  title: "Background factors",
  questions: [
    miAgeInitialClassificationQuestion,
    {
      title: "VFO score",
      type: "SINGLE",
      description:
        "Based on most recent COMPAS assessment on record (all time). “None” applies if the person has no COMPAS assessment on record.",
      options: [
        { text: "Low", score: -1.2 },
        { text: "Medium", score: 0 },
        { text: "High", score: 2.1 },
        { text: "None", score: 0 },
      ],
      note: {
        header: "Most recent COMPAS assessment",
        notfound: "No VFO score found",
      },
    },
  ],
} satisfies UsMiAssessmentSectionsSpec;

export const miMaleInitialClassificationQuestions = [
  miMaleAgeClassificationQuestions,
  ...miBaseInitialClassificationQuestions,
] satisfies UsMiAssessmentSectionsSpec[];

const miFemaleAgeClassificationQuestions = {
  title: "Background factors",
  questions: [
    miAgeInitialClassificationQuestion,
    {
      title: "VFO score",
      type: "SINGLE",
      description:
        "Based on most recent COMPAS assessment on record (all time). “None” applies if the person has no COMPAS assessment on record.",
      options: [
        { text: "Low", score: -1.2 },
        { text: "Medium", score: 0 },
        { text: "None", subtext: "No COMPAS assessment on record", score: 0 },
      ],
      note: {
        header: "Most recent COMPAS assessment",
        notfound: "No VFO score found",
      },
    },
  ],
} satisfies UsMiAssessmentSectionsSpec;

export const miFemaleInitialClassificationQuestions = [
  miFemaleAgeClassificationQuestions,
  ...miBaseInitialClassificationQuestions,
] satisfies UsMiAssessmentSectionsSpec[];
