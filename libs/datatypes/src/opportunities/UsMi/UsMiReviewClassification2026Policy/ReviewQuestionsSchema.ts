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

import {
  UsMiAssessmentQuestionSpec,
  UsMiAssessmentSectionsSpec,
} from "../UsMiInitialClassification2026Policy/InitialQuestionSchema";

const miAgeReviewClassificationQuestion = {
  title: "Age",
  type: "SINGLE",
  description: "Auto-filled from date of birth.",
  options: [
    { text: "25 or Younger", score: 13.1 },
    {
      text: "25 or Younger",
      subtext:
        "with 12 months served and no misconducts for assault, homicide, sexual violence, inciting a riot or strike, fighting, threatening behavior, or possession of a weapon in past 12 months",
      score: 11.2,
    },
    { text: "26-30", score: 11.2 },
    { text: "31-35", score: 10.5 },
    { text: "36-40", score: 9.1 },
    { text: "41-49", score: 8.8 },
    { text: "50 or Older", score: 8.0 },
  ],
  note: {
    header: "Date of Birth",
    notfound: "No age found",
  },
} satisfies UsMiAssessmentQuestionSpec;

export const miBaseReviewClassificationQuestions = [
  {
    title: "Disciplinary history",
    questions: [
      {
        title: "Administrative segregation placements in past 36 months",
        type: "NUMBER",
        countDescriptor: "Placements",
        description:
          "Auto-fills distinct administrative segregation placement starts (current and previous incarceration periods) in past 36 months. If a placement was for MSP referral, protective order with no other beds, or TB test refusal, manually subtract it from the count.",
        bounds: 0,
        multiplier: 4.2,
        note: {
          header: "Administrative segregation placements, past 36 months",
          notfound: "None recorded in the past 36 months",
        },
      },
      {
        title:
          "Number of misconducts for assault, homicide, sexual violence, inciting a riot or strike",
        description:
          "Auto-fills misconduct counts based on defined windows and where each incident date falls. If every row in Q4 is 0, the prisoner can’t score above Level IV, even if their total points are higher.",
        autofilled: true,
        type: "MULTIPLE",
        note: {
          header:
            "Misconducts, past 36 months in current incarceration period (incident date)",
          secondary:
            "Misconducts, past 36 months in previous incarceration periods (incident date)",
          notfound: "None recorded in the past 36 months",
        },
        subsections: [
          {
            subtitle: "Current incarceration period",
            subsubsections: [
              {
                title: "In past 6 months",
                monthsAgo: [0, 6],
                multiplier: 12.3,
                bounds: 0,
              },
              {
                title: "In past 6-12 months",
                monthsAgo: [6, 12],
                multiplier: 7.5,
                bounds: 0,
              },
              {
                title: "In past 12-24 months",
                monthsAgo: [12, 24],
                multiplier: 4.6,
                bounds: 0,
              },
              {
                title: "In past 24-36 months",
                monthsAgo: [24, 36],
                multiplier: 3.7,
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
                multiplier: 3.7,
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
            "Misconducts, past 36 months in current incarceration period (incident date)",
          secondary:
            "Misconducts, past 36 months in previous incarceration periods (incident date)",
          notfound: "None recorded in the past 36 months",
        },
        subsections: [
          {
            subtitle: "Current incarceration period",
            subsubsections: [
              {
                title: "In the past 6 months",
                monthsAgo: [0, 6],
                multiplier: 6,
                bounds: 0,
              },
              {
                title: "In past 6-12 months",
                monthsAgo: [6, 12],
                multiplier: 3.5,
                bounds: 0,
              },
              {
                title: "In past 12-36 months",
                monthsAgo: [12, 36],
                multiplier: 2,
                bounds: 0,
              },
            ],
          },
          {
            subtitle: "Previous incarceration period(s)",
            subsubsections: [
              {
                title: "In past 0-36 months",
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
          header: "Other non-violent Class I and II misconducts, past 6 months",
          notfound: "None recorded in the past 6 months.",
        },
      },
    ],
  },
  {
    title: "Good behavior and programming",
    questions: [
      {
        title:
          "Time since most recent Class I or Class II misconduct or administrative segregation placement",
        type: "SINGLE",
        description:
          "Based on Class I or Class II misconducts (incident date) and administrative segregation placements. If a placement was for MSP referral, protective order with no other beds, or TB test refusal, update the answer so that placement doesn't count.",
        options: [
          { text: "4 or more months", score: -2.6 },
          {
            text: "Under 4 months and went 4 months in a row with no misconduct or placement in the 12 months before the most recent misconduct or placement",
            score: -1.7,
          },
          {
            text: "Under 4 months and did not go 4 months in a row with no misconduct or placement in the 12 months before the most recent misconduct or placement",
            score: 0.0,
          },
        ],
        note: {
          header:
            "Most recent misconduct (incident date) and/or administrative segregation placement",
          secondary:
            "Misconducts (incident date) and/or administrative segregation placements in the 12 months before",
          notfound: "None recorded.",
        },
      },

      {
        title:
          "Count of core program completions since 2021 and in current incarceration period",
        type: "NUMBER",
        countDescriptor: "Programs",
        description: "Auto-fills count of completions, max 2.",
        bounds: 2,
        multiplier: -2.1,
        note: {
          header: "Count of Core program completions",
          notfound: "No Core program completions recorded",
        },
      },
      {
        title:
          "Violence Prevention Intervention completion since 2021 and in current incarceration period",
        type: "SINGLE",
        description:
          "Auto-fills based on completion of Violence Prevention Intervention or Beyond Violence program.",
        options: [
          { text: "Yes", score: -2.3 },
          { text: "No", score: 0 },
        ],
        note: {
          header:
            "List of Violence Prevention Intervention or Beyond Violence program completions",
          notfound:
            "No Violence Prevention Intervention or Beyond Violence program completions recorded",
        },
      },
      {
        title: "Satisfactory work performance",
        type: "NUMBER",
        countDescriptor: "Periods with satisfactory work",
        autofilled: false,
        description:
          "Not auto-filled. Count of 4-month periods of satisfactory work performance in past 12 months and in current incarceration period (max 3). Periods don’t need to match calendar months. Facility staff determine satisfactory performance.",
        bounds: 3,
        multiplier: -1,
      },
    ],
  },
] satisfies UsMiAssessmentSectionsSpec[];

const miMaleAgeClassificationQuestions = {
  title: "Background factors",
  questions: [
    miAgeReviewClassificationQuestion,
    {
      title: "VFO score",
      type: "SINGLE",
      description:
        "Based on most recent COMPAS assessment on record (all time). “None” applies if the person has no COMPAS assessment on record.",
      options: [
        { text: "Low", score: -1.2 },
        { text: "Medium", score: 0 },
        { text: "High", score: 2.1 },
        { text: "None", subtext: "No COMPAS assessment on record", score: 0 },
      ],
      note: {
        header: "Most recent COMPAS assessment",
        notfound: "No VFO score found",
      },
    },
  ],
} satisfies UsMiAssessmentSectionsSpec;

export const miMaleReviewClassificationQuestions = [
  miMaleAgeClassificationQuestions,
  ...miBaseReviewClassificationQuestions,
] satisfies UsMiAssessmentSectionsSpec[];

const miFemaleAgeClassificationQuestions = {
  title: "Background factors",
  questions: [
    miAgeReviewClassificationQuestion,
    {
      title: "VFO score",
      type: "SINGLE",
      description:
        "Based on most recent COMPAS assessment on record (all time). “None” applies if the person has no COMPAS assessment on record.",
      options: [
        { text: "Low", score: -1.2 },
        { text: "Medium", score: 0 },
        { text: "None", score: 0 },
      ],
      note: {
        header: "Most recent COMPAS assessment",
        notfound: "No VFO score found",
      },
    },
  ],
} satisfies UsMiAssessmentSectionsSpec;

export const miFemaleReviewClassificationQuestions = [
  miFemaleAgeClassificationQuestions,
  ...miBaseReviewClassificationQuestions,
] satisfies UsMiAssessmentSectionsSpec[];
