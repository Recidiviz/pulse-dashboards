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

import { z } from "zod";

import { isoDateSchema } from "../residents/residents.schema";

export const usNvResidentSortKeys = [
  "NAME",
  "NDOC_ID",
  "BOOKING_NUMBER",
  "PAROLE_ELIGIBILITY_DATE",
  "MAX_DISCHARGE_DATE",
  "SENTENCING_REGIME",
  "IMPRISONMENT_STATUS",
] as const;
export type UsNvResidentSortKey = (typeof usNvResidentSortKeys)[number];

/** Why NDOC is holding the resident. A safekeeper is held for another jurisdiction. */
// TODO(NV-125): These are not real categories from Nevada. Update this list when
// we know the range of values this should hold.
const imprisonmentStatusSchema = z.enum([
  "NEW_COMMIT",
  "PROBATION_VIOLATOR",
  "PAROLE_VIOLATOR",
  "SAFEKEEPER",
]);

/**
 * Whether Recidiviz calculated the resident's SB 413 dates, and if not, why
 * not: the sentence data has errors, no sentences are recorded yet, or the
 * resident's dates should not be calculated.
 */
const calculationStatusSchema = z.enum([
  "CALCULATED",
  "CALCULATION_ERROR",
  "NOT_YET_CALCULATED",
  "NOT_APPLICABLE",
]);

const fullNameSchema = z.object({
  givenNames: z.string(),
  surname: z.string(),
});

/**
 * A projected date. The date is null when the resident has no such date, and
 * isNotApplicable says when that's because a LIFE, LWO, or DEATH sentence
 * means the date can't exist.
 */
const projectedDateSchema = z.object({
  date: isoDateSchema.nullable(),
  /** True when a LIFE, LWO, or DEATH sentence means the date can't exist. */
  isNotApplicable: z.boolean(),
});

/** A row of the Nevada resident list. Its dates are OSM's pre-SB 413 dates. */
export const usNvResidentSummarySchema = z.object({
  pseudonymizedId: z.string(),
  fullName: fullNameSchema,
  ndocId: z.string(),
  bookingNumber: z.string(),
  /** Null until NDOC's data says why each resident is held. */
  imprisonmentStatus: imprisonmentStatusSchema.nullable(),
  calculationStatus: calculationStatusSchema,
  /** Null when the resident has no sentence data. */
  // TODO(NV-126): Set from each resident's regime election once elections are
  // recorded. Until then everyone with sentence data serves under CLASSICAL.
  sentencingRegime: z.enum(["CLASSICAL", "SB_413"]).nullable(),
  paroleEligibilityDate: projectedDateSchema,
  maxDischargeDate: projectedDateSchema,
});
export type UsNvResidentSummary = z.infer<typeof usNvResidentSummarySchema>;

export type DerivationNode = {
  label: string;
  /** A count of days, a multiplier, or an ISO date. */
  value: string | number;
  /** How the value was computed from derivedFrom, or null for an input. */
  formula: string | null;
  rule: string | null;
  derivedFrom: DerivationNode[];
};

/** One step in how the calculator arrived at a value, with the steps beneath it. */
const derivationNodeSchema: z.ZodType<DerivationNode> = z.lazy(() =>
  z.object({
    label: z.string(),
    value: z.union([z.string(), z.number()]),
    formula: z.string().nullable(),
    rule: z.string().nullable(),
    derivedFrom: z.array(derivationNodeSchema),
  }),
);

/** A projected date and how it was derived. */
const trackedDateSchema = projectedDateSchema.extend({
  derivation: derivationNodeSchema.nullable(),
});

/** The four projected dates under one sentencing regime. */
const regimeDatesSchema = z.object({
  bottomParoleEligibilityDate: trackedDateSchema,
  paroleEligibilityDate: trackedDateSchema,
  mandatoryParoleReleaseDate: trackedDateSchema,
  maxDischargeDate: trackedDateSchema,
});

/**
 * A sentence's or an aggregate's own PED and PEXD under one law. A date its
 * own sentence type rules out is not applicable.
 */
const sentenceDatesSchema = z.object({
  paroleEligibilityDate: trackedDateSchema,
  maxDischargeDate: trackedDateSchema,
});

/**
 * A sentence's or an aggregate's own dates under current law and under SB
 * 413. Optional, so a residents file written before these dates existed still
 * parses, and the page shows a dash in their place. Both are null for a
 * sentence or aggregate that isn't active or pending, so every date is
 * projected, and for a sentence inside an aggregate, since the page shows only
 * the aggregate's dates.
 */
const sentenceRegimeDatesSchema = z.object({
  /** OSM's dates. */
  preSb413Dates: sentenceDatesSchema.nullable().optional(),
  /**
   * Calculated by Recidiviz. The PED is the sentence's own, before adjusting
   * for overlapping sentences. Null when the resident's SB 413 dates couldn't
   * be calculated.
   */
  sb413Dates: sentenceDatesSchema.nullable().optional(),
});

// TODO(NV-127): When it exists, add a check to keep this in sync with the backend.
/** A term as the court ordered it, such as 1 year 6 months. */
const termSchema = z.object({
  years: z.number().int().nonnegative(),
  months: z.number().int().nonnegative(),
  days: z.number().int().nonnegative(),
});

/**
 * A sentence's or aggregate's status. OVERTURNED when a court overturned the
 * sentence, which NDOC records as status OT. UNKNOWN when NDOC's status doesn't
 * say whether the sentence is being served, waiting to start, or finished, such
 * as a suspended sentence.
 */
const sentenceStatusSchema = z.enum([
  "ACTIVE",
  "PENDING",
  "DISCHARGED",
  "OVERTURNED",
  "UNKNOWN",
]);

/**
 * The sentence's type, as the sentence calculator records it. OTHER is any
 * sentence with an end date. A LIFE sentence has no max term, and an LWO (life
 * without parole) or DEATH sentence has neither a min nor a max term, so their
 * empty terms are all zeros.
 */
const sentenceTypeSchema = z.enum(["LIFE", "LWO", "DEATH", "OTHER"]);

const baseSentenceSchema = z.object({
  sequenceNumber: z.number().int().positive(),
  /** Null while the offense's description isn't in the sentence data. */
  offenseDescription: z.string().nullable(),
  /**
   * The Nevada Offense Code, such as "50402". Null when the sentence data has
   * none, as for an aggregate, which has one per sentence it combines.
   */
  offenseCode: z.string().nullable(),
  /** Null while statutes aren't in the sentence data. */
  statute: z.string().nullable(),
  /**
   * The case number NDOC records for the sentence's case, such as a court case
   * number. The page titles each case's card with it. Null when the sentence
   * data has none, as before NDOC's case numbers reach it.
   */
  caseNumber: z.string().nullable(),
  /**
   * NDOC's internal ID for the sentence's case, OFFSENTENCES.OFFENDERCASESID.
   * The page groups sentences into one card per case by it and never shows it.
   * Null when we do not have a case ID for it. Optional to accept data from a
   * version of the modules server that doesn't yet pass this value, in which
   * case the page groups by caseNumber; the optional can be removed once every
   * version does.
   */
  // TODO(NV-210): Remove .optional() once the frontend and Modules Backend are
  // in sync.
  offenderCaseId: z.string().nullable().optional(),
  minTerm: termSchema,
  maxTerm: termSchema,
  /** Null when the sentence data has none, which the calculator can't use. */
  sentenceType: sentenceTypeSchema.nullable(),
  /** Null when neither NDOC nor the calculator gives the sentence a start. */
  beginDate: isoDateSchema.nullable(),
  /**
   * The date the court sentenced the resident, from NDOC's sentence date. Null
   * when the sentence data has none.
   */
  sentencedDate: isoDateSchema.nullable(),
  jailCreditDays: z.number().int().nonnegative(),
  /**
   * The sentences this one is consecutive to: one sentence, or every sentence
   * in the aggregate it follows. Empty when the sentence runs concurrently.
   */
  consecutiveToSequenceNumbers: z.array(z.number().int().positive()),
  isMinTermEligible: z.boolean(),
  status: sentenceStatusSchema,
  /**
   * Whether this sentence controls the resident's next-up PED. Only an active
   * sentence can be controlling.
   */
  isControllingPed: z.boolean(),
  /**
   * Whether this sentence controls the resident's next-up PEXD. Only an active
   * sentence can be controlling.
   */
  isControllingPexd: z.boolean(),
});

/** A sentence with the enhancements that add to it. */
const sentenceSchema = baseSentenceSchema.extend({
  /** Nevada's felony category, such as "B". Null while it isn't in the sentence data. */
  felonyCategory: z.string().nullable(),
  /** Null while offense groups aren't in the sentence data. */
  offenseGroup: z.string().nullable(),
  /** The date of the offense. Null when the sentence data has none. */
  offenseDate: isoDateSchema.nullable(),
  enhancements: z.array(
    baseSentenceSchema.extend({ enhancements: z.array(z.never()) }),
  ),
  ...sentenceRegimeDatesSchema.shape,
});

/** Sentences NDOC aggregates and serves as one. */
const aggregateSchema = z.object({
  /** The sequence numbers of the sentences in this aggregate. */
  sequenceNumbers: z.array(z.number().int().positive()).min(2),
  /** The aggregate's own status, which its sentences share. */
  status: sentenceStatusSchema,
  /**
   * Whether this aggregate sentence controls the resident's next-up PED. Only
   * an active sentence can be controlling.
   */
  isControllingPed: z.boolean(),
  /**
   * Whether this aggregate sentence controls the resident's next-up PEXD. Only
   * an active sentence can be controlling.
   */
  isControllingPexd: z.boolean(),
  /** Null while it isn't in the sentence data, as for convictionDate. */
  countyOfConviction: z.string().nullable(),
  convictionDate: isoDateSchema.nullable(),
  /** The date the aggregate was imposed. Null when the sentence data has none. */
  sentencingDate: isoDateSchema.nullable(),
  /** The aggregate's RETRO date as OSM shows it. */
  retroDate: isoDateSchema.nullable(),
  // TODO(NV-218): Remove paroleEligibilityDate and maxDischargeDate once
  // nothing reads them, before the residents file stops writing them.
  /**
   * The aggregate's parole eligibility date under current law, from OSM. The
   * page reads preSb413Dates instead.
   */
  paroleEligibilityDate: isoDateSchema.nullable(),
  /**
   * The aggregate's max discharge date under current law, from OSM. The page
   * reads preSb413Dates instead.
   */
  maxDischargeDate: isoDateSchema.nullable(),
  /** The credits OSM applies to the aggregate under current law. */
  currentLawCredits: z
    .object({
      workDays: z.number().int().nonnegative(),
      meritDays: z.number().int().nonnegative(),
      /** Statutory credit, net of any forfeited. */
      statDays: z.number().int().nonnegative(),
      /** Zero when credits don't reduce the minimum term. */
      offMinTermDays: z.number().int().nonnegative(),
    })
    .nullable(),
  /** The credits the calculator applies to the aggregate under SB 413. */
  sb413Credits: z
    .object({
      /** The share of the maximum term the credits take off, such as 35. */
      offMaxTermPercent: z.number().nonnegative(),
      offMaxTermDays: z.number().int().nonnegative(),
      /** Zero when credits don't reduce the minimum term. */
      offMinTermDays: z.number().int().nonnegative(),
    })
    .nullable(),
  ...sentenceRegimeDatesSchema.shape,
});

/** Everything the Nevada resident page shows for one resident. */
export const usNvResidentDetailSchema = z.object({
  pseudonymizedId: z.string(),
  fullName: fullNameSchema,
  ndocId: z.string(),
  bookingNumber: z.string(),
  /** Null until NDOC's data says why each resident is held. */
  imprisonmentStatus: imprisonmentStatusSchema.nullable(),
  /** Null until custody levels are in NDOC's data. */
  custodyLevel: z.enum(["MINIMUM", "MEDIUM", "CLOSE", "MAXIMUM"]).nullable(),
  /** Null until facilities are in NDOC's data. */
  facilityName: z.string().nullable(),
  /** The agency a safekeeper is held for; null for everyone else. */
  safekeepingAgency: z.string().nullable(),
  /** Whether the resident already serves under SB 413, so pre-SB 413 dates don't apply. */
  isServingUnderSb413: z.boolean(),
  calculationStatus: calculationStatusSchema,
  /** Problems in the sentence data, worded for display. Empty unless CALCULATION_ERROR. */
  calculationErrors: z.array(z.string()),
  /** From OSM. Null without sentence data or when serving under SB 413. */
  preSb413Dates: regimeDatesSchema.nullable(),
  /** When Recidiviz calculated sb413Dates. Null unless calculationStatus is CALCULATED. */
  // TODO(OBT-58277): Also set this when the calculation fails with an error, so
  // the page says when Recidiviz last tried to calculate the dates.
  sb413CalculatedDate: isoDateSchema.nullable(),
  /** Calculated by Recidiviz. Null unless calculationStatus is CALCULATED. */
  sb413Dates: regimeDatesSchema.nullable(),
  sentences: z.array(sentenceSchema),
  /** Each sentence in an aggregate also appears in sentences. */
  aggregates: z.array(aggregateSchema),
});
export type UsNvResidentDetail = z.infer<typeof usNvResidentDetailSchema>;
