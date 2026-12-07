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

import { captureMessage } from "@sentry/react";
import { format } from "date-fns";
import { z } from "zod";

import {
  calculateUsMiClassificationLevels,
  ClassificationNote,
  ClassificationNoteData,
  goodBehaviorPastFourMonthsNotes,
  goodBehaviorPastYearNotes,
  prevLevelFiveNotes,
  programCompletionsList,
  US_MI_MAX_TOTAL_SCORE,
  US_MI_MIN_TOTAL_SCORE,
  US_MI_NO_ASSAULTIVE_MISCONDUCT_CAP_NOTE,
  US_MI_NO_ASSAULTIVE_MISCONDUCT_MAX_SCORE,
  usMiAgeNotes,
  UsMiAssessmentQuestionNote,
  usMiDepartureReasons,
  usMiFelonyConvictionsNotes,
  usMiFemaleLevelBreakdowns,
  usMiIncidentNotesSchema,
  UsMiLevelBreakdown,
  usMiLevelChange,
  usMiMaleLevelBreakdowns,
  usMiPastAdSegNotes,
  usMiVfoNotes,
  usMiWaiverReasons,
} from "~datatypes";

import { UsMiInitialClassificationForm } from "../../../../WorkflowsStore/Opportunity/Forms/UsMiInitialClassification2026Form";
import { UsMiReviewClassificationForm } from "../../../../WorkflowsStore/Opportunity/Forms/UsMiReviewClassification2026Form";
import { usMiIntervalTitle } from "./intervalTitle";

export type UsMiClassificationForm =
  | UsMiInitialClassificationForm
  | UsMiReviewClassificationForm;

type Note = ClassificationNote | null | undefined;

type QuestionBase = {
  /** The form's key for the question, such as s3q7. */
  key: string;
  number: number;
  title: string;
  points: number | undefined;
  noteInfo: UsMiAssessmentQuestionNote | undefined;
};

export type UsMiSummaryInterval = {
  title: string;
  count: number | undefined;
  multiplier: number;
  points: number | undefined;
};

export type UsMiSummaryQuestion =
  | (QuestionBase & { type: "SINGLE"; answer: string | undefined; note: Note })
  | (QuestionBase & {
      type: "NUMBER";
      count: number | undefined;
      multiplier: number;
      countDescriptor: string | undefined;
      note: Note;
    })
  | (QuestionBase & {
      type: "MULTIPLE";
      subsections: {
        subtitle: string;
        intervals: UsMiSummaryInterval[];
        note: Note;
        /** Replaces the question's note headings for this period only. */
        noteInfo?: UsMiAssessmentQuestionNote;
      }[];
    });

/** The version of the saved snapshot that summaryFromSnapshot reads. */
export const US_MI_FORM_SCHEMA_VERSION = "US_MI_2026_V1";

// Printed in place of a saved note that no longer matches its kind's schema.
const UNREADABLE_NOTE = "These notes can't be shown.";

/**
 * What the summary banner and printed form show, built from the live form or
 * a saved snapshot. Answers and points are undefined until they're filled in.
 */
export type UsMiClassificationSummary = {
  /** "Initial" or "Review", as printed in the form's title. */
  formTitle: string;
  workUnit: string | undefined;
  /** The current level as the form showed it, such as "Level II" or "Unknown". */
  currentLevel: string | undefined;
  totalScore: number;
  calculatedLevel: string;
  calculatedLevelIndex: number;
  trueLevel: string;
  actualLevel: string;
  levelChange: "INCREASE" | "DECREASE" | undefined;
  departureReason: string | undefined;
  waiverReason: string | undefined;
  /** The point ranges the form was scored against, which differ by gender. */
  levelBreakdowns: UsMiLevelBreakdown[];
  sections: {
    title: string;
    points: number;
    questions: UsMiSummaryQuestion[];
  }[];
};

/**
 * Returns the note explaining why totalScore differs from the sum of
 * subscores, or undefined when no cap applied. The total is raised to 0, capped
 * at 60, or, for a man's review form with no assaultive misconducts in the
 * past 36 months, capped at the top of Level IV. A total that lands on the top
 * of Level IV below a higher sum can only come from that last cap, so saved
 * snapshots get the right note without storing which cap applied.
 */
export function usMiScoreCapNote(
  subscores: number[],
  totalScore: number,
): string | undefined {
  const uncappedTotal = Number(
    subscores.reduce((sum, score) => sum + score, 0).toFixed(2),
  );
  if (uncappedTotal < US_MI_MIN_TOTAL_SCORE) {
    return `Raised to ${US_MI_MIN_TOTAL_SCORE} (minimum)`;
  }
  if (
    uncappedTotal > totalScore &&
    totalScore === US_MI_NO_ASSAULTIVE_MISCONDUCT_MAX_SCORE
  ) {
    return `${US_MI_NO_ASSAULTIVE_MISCONDUCT_CAP_NOTE.title} ${US_MI_NO_ASSAULTIVE_MISCONDUCT_CAP_NOTE.detail}`;
  }
  if (uncappedTotal > US_MI_MAX_TOTAL_SCORE) {
    return `Capped at ${US_MI_MAX_TOTAL_SCORE} (maximum)`;
  }
  return undefined;
}

function numberOrUndefined(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

function overrideReason(
  reasons: string[],
  selection: unknown,
): string | undefined {
  return typeof selection === "number" && selection > 0
    ? reasons[selection]
    : undefined;
}

/** Returns the levels in levelBreakdowns, lowest first. */
function levelTitles(levelBreakdowns: UsMiLevelBreakdown[]): string[] {
  return levelBreakdowns.map((level) => level.title);
}

/** Returns the summary of a Michigan classification form as it stands now. */
export function summaryFromForm(
  form: UsMiClassificationForm,
): UsMiClassificationSummary {
  const draft = form.formData as Record<string, unknown>;
  const derived = form.derivedData as Record<string, unknown>;
  const { totalScore, subscores } = form.derivedData;

  const levelBreakdowns =
    form.person.gender === "MALE"
      ? usMiMaleLevelBreakdowns
      : usMiFemaleLevelBreakdowns;
  const levels = calculateUsMiClassificationLevels({
    totalScore,
    override1_2Selection: numberOrUndefined(draft["override1_2Selection"]),
    override2_2Selection: numberOrUndefined(draft["override2_2Selection"]),
    currentLevel: form.displayCustodyLevel,
    levelBreakdowns,
  });

  let questionNumber = 0;
  const sections = (form.questionList ?? []).map((section, sectionIndex) => ({
    title: section.title,
    points: subscores[sectionIndex],
    questions: section.questions.map((question): UsMiSummaryQuestion => {
      questionNumber += 1;
      const key = `s${sectionIndex + 1}q${questionNumber}`;
      const base = {
        key,
        number: questionNumber,
        title: question.title,
        points: numberOrUndefined(derived[`${key}Score`]),
        noteInfo: question.note,
      };
      const selection = numberOrUndefined(draft[`${key}Selection`]);
      const note = (derived[`${key}Notes`] as Note) ?? null;

      if (question.type === "SINGLE") {
        return {
          ...base,
          type: "SINGLE",
          answer:
            selection === undefined
              ? undefined
              : question.options[selection]?.text,
          note,
        };
      }
      if (question.type === "NUMBER") {
        return {
          ...base,
          type: "NUMBER",
          count: selection,
          multiplier: question.multiplier,
          countDescriptor: question.countDescriptor,
          note,
        };
      }

      // Interval keys number the rows across all subsections, starting at 1.
      // The first subsection is the current incarceration period and the
      // second is previous periods, matching CurrentNotes and PastNotes.
      let interval = 0;
      return {
        ...base,
        type: "MULTIPLE",
        subsections: question.subsections.map((subsection, index) => ({
          subtitle: subsection.subtitle,
          intervals: subsection.subsubsections.map((row) => {
            interval += 1;
            const intervalKey = `${key}_${interval}`;
            return {
              title: usMiIntervalTitle(
                row,
                form.opportunity.record?.formInformation,
              ),
              count: numberOrUndefined(draft[`${intervalKey}Selection`]),
              multiplier: row.multiplier,
              points: numberOrUndefined(derived[`${intervalKey}Score`]),
            };
          }),
          note:
            (derived[
              `${key}${index === 0 ? "Current" : "Past"}Notes`
            ] as Note) ?? null,
        })),
      };
    }),
  }));

  return {
    formTitle: form.formTitle,
    workUnit: form.person.unitId,
    currentLevel: form.displayCustodyLevel,
    totalScore,
    ...levels,
    departureReason: overrideReason(
      usMiDepartureReasons,
      draft["override1_1Selection"],
    ),
    waiverReason: overrideReason(
      usMiWaiverReasons,
      draft["override2_1Selection"],
    ),
    levelBreakdowns,
    sections,
  };
}

// The schema for each kind of note, which also turns its saved date strings
// back into Dates.
const NOTE_SCHEMAS: {
  [K in keyof ClassificationNoteData]: z.ZodType<
    ClassificationNoteData[K],
    z.ZodTypeDef,
    unknown
  >;
} = {
  age: usMiAgeNotes,
  vfo: usMiVfoNotes,
  releases: prevLevelFiveNotes,
  felony: usMiFelonyConvictionsNotes,
  adSeg: usMiPastAdSegNotes,
  incidents: usMiIncidentNotesSchema,
  goodBehaviorPastYear: goodBehaviorPastYearNotes,
  goodBehaviorFourMonth: goodBehaviorPastFourMonthsNotes,
  programs: programCompletionsList,
};

/**
 * Returns note as plain JSON for saving, with each Date written as its local
 * calendar date (yyyy-MM-dd) so it reads back as the same day anywhere.
 */
export function serializeNote(note: Note): unknown {
  if (!note) return null;
  const toJson = (value: unknown): unknown => {
    if (value instanceof Date) return format(value, "yyyy-MM-dd");
    if (Array.isArray(value)) return value.map(toJson);
    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value).map(([key, entry]) => [key, toJson(entry)]),
      );
    }
    return value;
  };
  return { kind: note.kind, data: toJson(note.data) };
}

/** Returns a saved note parsed back into its kind's shape, or null. */
export function reviveNote(saved: unknown): ClassificationNote | null {
  if (!saved || typeof saved !== "object") return null;
  const { kind, data } = saved as { kind?: unknown; data?: unknown };
  if (typeof kind !== "string" || !Object.hasOwn(NOTE_SCHEMAS, kind)) {
    return null;
  }
  const noteKind = kind as keyof ClassificationNoteData;
  const parsed = NOTE_SCHEMAS[noteKind].safeParse(data);
  return parsed.success
    ? ({ kind: noteKind, data: parsed.data } as ClassificationNote)
    : null;
}

/**
 * Returns a saved note, plus headings that say it's unreadable when it no
 * longer parses, so it never prints as "not found".
 */
function savedNote(
  saved: unknown,
  noteInfo: UsMiAssessmentQuestionNote | undefined,
): { note: ClassificationNote | null; noteInfo?: UsMiAssessmentQuestionNote } {
  const note = reviveNote(saved);
  if (note || saved === null || saved === undefined) return { note };
  const kind =
    typeof saved === "object" && "kind" in saved ? String(saved.kind) : "";
  captureMessage("A saved classification note could not be read", {
    extra: { kind },
  });
  return {
    note: null,
    ...(noteInfo && { noteInfo: { ...noteInfo, notfound: UNREADABLE_NOTE } }),
  };
}

const savedNoteInfo = z.object({
  header: z.string(),
  secondary: z.string().optional(),
  notfound: z.string(),
});

const savedQuestionBase = {
  id: z.string(),
  section: z.string(),
  prompt: z.string(),
  points: z.number(),
  noteInfo: savedNoteInfo.optional(),
};

const savedSnapshot = z.object({
  formTitle: z.string(),
  workUnit: z.string().optional(),
  levelBreakdowns: z
    .array(z.object({ title: z.string(), range: z.string() }))
    .min(1),
  questions: z.array(
    z.discriminatedUnion("type", [
      z.object({
        ...savedQuestionBase,
        type: z.literal("SINGLE"),
        answer: z.string(),
        note: z.unknown().optional(),
      }),
      z.object({
        ...savedQuestionBase,
        type: z.literal("NUMBER"),
        count: z.number(),
        multiplier: z.number(),
        countDescriptor: z.string().optional(),
        note: z.unknown().optional(),
      }),
      z.object({
        ...savedQuestionBase,
        type: z.literal("MULTIPLE"),
        subsections: z.array(
          z.object({
            subtitle: z.string(),
            intervals: z.array(
              z.object({
                title: z.string(),
                count: z.number(),
                multiplier: z.number(),
                points: z.number(),
              }),
            ),
            note: z.unknown().optional(),
          }),
        ),
      }),
    ]),
  ),
  sectionScores: z.array(z.object({ section: z.string(), points: z.number() })),
  currentLevel: z.string().optional(),
  departureReason: z.string().optional(),
  trueSecurityLevel: z.string(),
  waiverReason: z.string().optional(),
  actualPlacementLevel: z.string(),
});

/**
 * Returns the summary of a saved Michigan classification, or undefined when
 * formData was saved before the snapshot held everything the form shows.
 */
export function summaryFromSnapshot(saved: {
  formSchemaVersion: string;
  calculatedLevel: string;
  totalScore: number | null;
  formData: unknown;
}): UsMiClassificationSummary | undefined {
  if (saved.formSchemaVersion !== US_MI_FORM_SCHEMA_VERSION) return undefined;
  const parsed = savedSnapshot.safeParse(saved.formData);
  if (!parsed.success || saved.totalScore === null) return undefined;
  const snapshot = parsed.data;

  const titles = levelTitles(snapshot.levelBreakdowns);
  const { currentLevel } = snapshot;

  const sections = snapshot.sectionScores.map(({ section, points }) => ({
    title: section,
    points,
    questions: [] as UsMiSummaryQuestion[],
  }));
  snapshot.questions.forEach((question, index) => {
    const base = {
      key: question.id,
      number: index + 1,
      title: question.prompt,
      points: question.points,
      noteInfo: question.noteInfo,
    };
    let summaryQuestion: UsMiSummaryQuestion;
    if (question.type === "MULTIPLE") {
      summaryQuestion = {
        ...base,
        type: "MULTIPLE",
        subsections: question.subsections.map((subsection) => ({
          ...subsection,
          ...savedNote(subsection.note, question.noteInfo),
        })),
      };
    } else if (question.type === "NUMBER") {
      summaryQuestion = {
        ...base,
        type: "NUMBER",
        count: question.count,
        multiplier: question.multiplier,
        countDescriptor: question.countDescriptor,
        ...savedNote(question.note, question.noteInfo),
      };
    } else {
      summaryQuestion = {
        ...base,
        type: "SINGLE",
        answer: question.answer,
        ...savedNote(question.note, question.noteInfo),
      };
    }
    sections
      .find((section) => section.title === question.section)
      ?.questions.push(summaryQuestion);
  });

  return {
    formTitle: snapshot.formTitle,
    workUnit: snapshot.workUnit,
    currentLevel,
    totalScore: saved.totalScore,
    calculatedLevel: saved.calculatedLevel,
    calculatedLevelIndex: Math.max(titles.indexOf(saved.calculatedLevel), 0),
    trueLevel: snapshot.trueSecurityLevel,
    actualLevel: snapshot.actualPlacementLevel,
    levelChange: usMiLevelChange(
      currentLevel,
      snapshot.actualPlacementLevel,
      titles,
    ),
    departureReason: snapshot.departureReason,
    waiverReason: snapshot.waiverReason,
    levelBreakdowns: snapshot.levelBreakdowns,
    sections,
  };
}
