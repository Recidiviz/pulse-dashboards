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

import addDays from "date-fns/addDays";

import { UsNeResidentJiiData } from "~@jii/schemas";

export type SuccessPlan = NonNullable<UsNeResidentJiiData["successPlan"]>;

const targetDates = [3, 7, 30, 105].map((n) => addDays(new Date(), n));

export const sampleSuccessPlan: SuccessPlan = {
  skills: ["Carpentry", "Customer service", "Basic computer skills"],
  strengths: [
    "I am good at problem solving.",
    "I never give up when faced with a challenge.",
    "I work hard and learn quickly.",
  ],
  focusAreas: [
    {
      description: "Family relationships",
      benefit:
        "Staying close to my spouse and kids so I have support at home and can be there for them.",
      goal: "Maintain a good relationship with my family",
      actionSteps: [
        {
          description: "Call my spouse and kids weekly",
          targetDate: null,
          completedDate: null,
        },
        {
          description: "Explore parenting classes and/or books at the library",
          targetDate: targetDates[0],
          completedDate: null,
        },
      ],
    },
    {
      description: "Job skills",
      benefit:
        "Getting the training I need to find steady work that pays enough to support my family.",
      goal: "Find and keep a steady job",
      actionSteps: [
        {
          description:
            "Get certifications or training I will need to improve my chances of getting hired",
          targetDate: targetDates[2],
          completedDate: null,
        },
        {
          description: "Finish my GED",
          targetDate: targetDates[3],
          completedDate: null,
        },
        {
          description:
            "Identify three types of jobs I can apply for based on my skills",
          targetDate: targetDates[1],
          completedDate: null,
        },
      ],
    },
    {
      description: "Health and wellness",
      benefit:
        "Taking care of my body and mind so I can stay sober and handle stress in healthy ways.",
      goal: "Maintain a healthy lifestyle",
      actionSteps: [
        {
          description: "Find a mentor or group to support my sobriety",
          targetDate: targetDates[0],
          completedDate: null,
        },
        {
          description: "Create a weekly exercise routine",
          targetDate: targetDates[1],
          completedDate: null,
        },
        {
          description:
            "Find hobbies and volunteer activities that help me relieve stress",
          targetDate: targetDates[2],
          completedDate: null,
        },
        {
          description: "Attend counseling sessions",
          targetDate: targetDates[3],
          completedDate: null,
        },
      ],
    },
  ],
};
