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

import { randomUUID } from "node:crypto";

import type { FastifyReply, FastifyRequest } from "fastify";

import { usMiMaleLevelBreakdowns } from "~datatypes";
import type { ModuleUserInfo } from "~module-registry";

import type { CompleteInput } from "../../src/schema";

// All people, staff and answers here are synthetic.

export const miStaff: ModuleUserInfo = {
  email: "MI.Supervisor@example.com",
  isRecidivizUser: false,
  featureVariants: {},
  stateCode: "US_MI",
  allowedTenants: ["US_MI"],
  routes: { workflowsFacilities: true },
};

export const otherMiStaff: ModuleUserInfo = {
  ...miStaff,
  email: "mi.counselor@example.com",
};

export const tnStaff: ModuleUserInfo = {
  ...miStaff,
  email: "tn.counselor@example.com",
  stateCode: "US_TN",
};

export const recidivizStaff: ModuleUserInfo = {
  email: "staff@recidiviz.org",
  isRecidivizUser: true,
  featureVariants: {},
  stateCode: "RECIDIVIZ",
  allowedTenants: ["US_MI"],
  routes: {},
};

/** A tRPC context for a request with the given token and StateCode header. */
export function contextFor(
  user: ModuleUserInfo | undefined,
  stateCode?: string,
) {
  const headers: Record<string, string> = {};
  if (stateCode !== undefined) headers["tenantid"] = stateCode;
  return {
    req: { headers } as unknown as FastifyRequest,
    res: {} as FastifyReply,
    tenantId: stateCode ?? "",
    isAuth0Authorized: user !== undefined,
    user,
  };
}

export const usMiFormData = {
  formTitle: "Review",
  workUnit: "Housing Unit 3",
  gender: "MALE",
  levelBreakdowns: usMiMaleLevelBreakdowns,
  questions: [
    {
      id: "s1q1",
      section: "Background",
      prompt: "Number of prior felony convictions",
      answer: "One",
      points: 2,
      type: "SINGLE",
      note: { kind: "felony", data: { felonyCount: 1 } },
      noteInfo: {
        header: "Felony convictions",
        notfound: "No felony convictions on record.",
      },
    },
    {
      id: "s2q2",
      section: "Disciplinary history",
      prompt: "Administrative segregation placements",
      answer: "1 Placements x 4.2",
      points: 4.2,
      type: "NUMBER",
      count: 1,
      multiplier: 4.2,
      note: null,
    },
    {
      id: "s2q3",
      section: "Disciplinary history",
      prompt: "Class I misconducts",
      answer: "Current incarceration period, In past 6 months: 0 x 12.3",
      points: 0,
      type: "MULTIPLE",
      subsections: [
        {
          subtitle: "Current incarceration period",
          intervals: [
            {
              title: "In past 6 months",
              count: 0,
              multiplier: 12.3,
              points: 0,
            },
          ],
          note: null,
        },
      ],
    },
  ],
  sectionScores: [
    { section: "Background", points: 2 },
    { section: "Disciplinary history", points: 4.2 },
  ],
  currentLevel: "Level IV",
  trueSecurityLevel: "Level II",
  actualPlacementLevel: "Level II",
  summary: [
    { label: "Purpose", value: "Annual review" },
    { label: "Work unit", value: "Housing Unit 3" },
  ],
};

/** A valid Michigan annual review completion; override any field. */
export function usMiCompletion(
  overrides: Partial<CompleteInput> = {},
): CompleteInput {
  return {
    idempotencyKey: randomUUID(),
    personExternalId: "900001",
    opportunityType: "usMiAnnualClassificationReview2026Policy",
    assessmentDate: new Date("2026-10-30T00:00:00Z"),
    calculatedLevel: "Level II",
    actualLevel: "Level II",
    totalScore: 12.5,
    formSchemaVersion: "US_MI_2026_V1",
    formData: usMiFormData,
    ...overrides,
  };
}
