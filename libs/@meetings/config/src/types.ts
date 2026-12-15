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

export const MeetingTypeConfigEntrySchema = z
  .object({
    extractionNote: z.string().optional(),
    caseNoteGuidance: z.string().optional(),
  })
  .describe("Prompt customizations for a specific meeting type.");

export const OutputSpecSchema = z
  .object({
    id: z.string().describe("Unique identifier for this output section"),
    label: z.string().describe("Human-readable label"),
    promptGuidance: z
      .string()
      .describe("LLM instructions for producing this output section"),
    subheaders: z
      .array(z.string())
      .optional()
      .describe("Optional subheaders to include in the output"),
  })
  .describe(
    "Additional configuration options to give to the LLMs that are responsible for novel text generation. Do on a per-section basis, i.e 'case_notes', 'action_items'.",
  );

export const AliasesSchema = z
  .object({
    client: z
      .string()
      .optional()
      .describe("What the LLM should refer to 'Clients' as"),
    resident: z
      .string()
      .optional()
      .describe("What the LLM should refer to 'Residents' as"),
    staffMember: z
      .string()
      .optional()
      .describe("What the LLM should refer to 'Staff Members' as"),
    thirdParty: z
      .string()
      .optional()
      .describe("What the LLM should refer to 'Third Parties' as"),
  })
  .describe(
    'Aliases for common terms used during prompting. To change these fields in the UI, use the "Labels" schema',
  );

export const MeetingTypeSchema = z
  .object({
    type: z
      .string()
      .describe("Type of the meeting, e.g. 'Assessment', 'Collateral Contact'"),
    isCategoryRequired: z
      .boolean()
      .optional()
      .describe("Whether a category is required for this meeting type"),
    // Visible used here so that we can very easily test configs as they are written without bouncing
    // back and forth between US_DEMO. Recidiviz users will still see these meeting types.
    visible: z
      .boolean()
      .describe(
        "Whether this meeting type is visible in the frontend to non-recidiviz users.",
      )
      .default(true),
    categories: z
      .array(z.string())
      .optional()
      .describe("Optional list of categories for this meeting type"),
    categoryType: z
      .string()
      .optional()
      .describe(
        "Category type, e.g. 'Relationship' for collateral meeting type, used in some front parts like placeholder, error, etc.",
      ),
    promptConfig: MeetingTypeConfigEntrySchema.optional().describe(
      "Contains config for any prompt changes this config may inject to our prompts",
    ),
  })
  .describe("A single meeting type available to this agency's staff.");

/**
 * Labels/copy for common terms used in UI.
 * Default values for each field should be defined
 * in the base agency config.
 */
export const LabelsSchema = z
  .object({
    supervisionStaff: z.string().optional(),
    facilitiesStaff: z.string().optional(),
    client: z.string().optional(),
    resident: z.string().optional(),
    thirdParty: z.string().optional(),
    supervisionOms: z
      .string()
      .optional()
      .describe(
        'Display name of the OMS that supervision case notes come from, e.g. "Docstars"',
      ),
  })
  .describe(
    "Labels/copy for common terms used in UI. Defaults are set in the base config.",
  );

// The OpenAI models the extraction and drafting steps can call. Verification always runs on the
// Gemini client's default model.
const OpenAIModelSchema = z.enum(["gpt-6-luna"]);

const ModelsSchema = z.object({
  extraction: OpenAIModelSchema.default("gpt-6-luna"),
  drafting: OpenAIModelSchema.default("gpt-6-luna"),
});

export const StepModelsSchema = ModelsSchema.partial()
  .strict()
  .describe(
    "Model for each pipeline step. Steps left unset fall back to the base config, then to the pipeline default.",
  );

export const ModelExperimentSchema = z
  .object({
    id: z
      .string()
      .regex(/^[a-z0-9-]+$/)
      .describe(
        "Recorded on each run and seeds the assignment hash, so changing it reshuffles staff",
      ),
    treatmentPercent: z
      .number()
      .int()
      .min(0)
      .max(100)
      .describe(
        "Percent of staff whose runs use these models; raising it keeps everyone already in the treatment",
      ),
    models: StepModelsSchema.describe(
      "Models the treatment uses; steps left unset use the configured models",
    ),
  })
  .strict()
  .describe(
    "Moves a percentage of staff onto different models. Set to null in a state config to opt out of the base experiment.",
  );

/**
 * The least severe LLMAJ section grade that sends a meeting to LLMAJ triage.
 * Sections the judge graded this grade or worse are flagged for review, and a
 * meeting with any flagged section gets a triage task instead of a full-review
 * task.
 */
export const LlmajTriageMinGradeSchema = z.enum(["BAD", "PARTIAL"]);

/**
 * Schema for a raw agency YAML file.
 *
 * Use plain fields (`glossary`, `keywords`, etc.) to fully replace the base.
 * Use `additional*` variants to extend the base instead — mergeWithBase
 * applies them on top before validation.
 */
export const AgencyConfigFileSchema = z
  .object({
    // ── Metadata ──────────────────────────────────────────────
    name: z.string(),
    stateCode: z.string(),
    version: z.number().int().positive().default(1),

    // ── Infrastructure ────────────────────────────────────────
    showTranscriptions: z.boolean().optional(),
    showCNI: z.boolean().optional(),
    staffFeedbackEnabled: z.boolean().optional(),
    audioPlaybackEnabled: z.boolean().optional(),
    successPlannerEnabled: z
      .boolean()
      .optional()
      .describe("Whether the 120-Day Check-In is available in this state"),
    mobileAppEnabled: z
      .boolean()
      .optional()
      .describe(
        "Whether non-Recidiviz users in this state may use the native mobile app",
      ),
    omsWritebackEnabled: z
      .boolean()
      .optional()
      .describe(
        "Whether staff in this state can write reviewed case notes to the state's OMS. Turning it off stops all writes for the state",
      ),
    audioTTLDays: z.number().int().min(7).nullable().optional(),
    transcriptTTLDays: z.number().int().min(7).nullable().optional(),
    labelStudioReviewPercent: z
      .number()
      .min(0)
      .max(100)
      .optional()
      .describe(
        "Percent of completed meetings randomly sampled for a Label Studio review task",
      ),
    llmajTriageMinGrade: LlmajTriageMinGradeSchema.optional().describe(
      "The least severe LLMAJ section grade that sends a meeting to LLMAJ triage instead of full review: BAD (the default) or PARTIAL",
    ),
    // TODO(MM-674): Remove this field, it is no longer in use.
    labelStudioAlwaysReviewPartial: z
      .boolean()
      .optional()
      .describe(
        "Whether a grade of PARTIAL from the LLMAJ requires a Label Studio review task for the meeting; a BAD grade always gets an LLMAJ triage task instead",
      ),
    /** Replaces base keywords entirely */
    keywords: z
      .array(z.string())
      .optional()
      .describe("Replaces base keywords entirely"),
    /** Appended to base keywords */
    additionalKeywords: z
      .array(z.string())
      .optional()
      .describe("Appended to base keywords"),
    /** Each state has its own meeting types list */
    meetingTypes: z
      .array(MeetingTypeSchema)
      .optional()
      .describe("Each state has its own meeting types list"),
    /** Labels/copy for common terms used in UI */
    labels: LabelsSchema.optional().describe(
      "Labels/copy for common terms used in UI",
    ),

    // ── LLM ───────────────────────────────────────────────────
    /** Replaces base glossary entirely */
    glossary: z
      .record(z.string())
      .optional()
      .describe("Replaces base glossary entirely"),
    /** Merged on top of base glossary */
    additionalGlossary: z
      .record(z.string())
      .optional()
      .describe("Merged on top of base glossary"),
    aliases: AliasesSchema.optional().describe(
      "Aliases for agency terms (client, resident, etc) during PROMPTING, not in the UI.",
    ),
    /** Replaces base rules entirely */
    rules: z
      .array(z.string())
      .optional()
      .describe("Replaces base rules entirely"),
    /** Appended to base rules */
    additionalRules: z
      .array(z.string())
      .optional()
      .describe("Appended to base rules"),
    /** Replaces base outputs entirely */
    outputs: z
      .array(OutputSpecSchema)
      .optional()
      .describe("Replaces base outputs entirely"),
    /** Appended to base outputs */
    additionalOutputs: z
      .array(OutputSpecSchema)
      .optional()
      .describe(
        "Appended to base outputs in a separate section, appended to the case note",
      ),
    /** Patches specific fields of existing outputs by id, without replacing them */
    outputPatches: z
      .record(OutputSpecSchema.omit({ id: true }).partial())
      .optional()
      .describe(
        "Patches specific fields of existing outputs by id, without replacing them",
      ),
    models: StepModelsSchema.optional().describe(
      "Merged on top of base models per step. These are also the control models of an inherited experiment, so changing them changes its control group",
    ),
    modelExperiment: ModelExperimentSchema.nullable()
      .optional()
      .describe("Replaces the base experiment; null opts out of it"),
  })
  .describe(
    "Use plain fields (`glossary`, `keywords`, etc.) to fully replace the base values. Use `additional*` variants to extend the base instead — mergeWithBase applies them on top before validation",
  );

/**
 * Base YAML omits name/stateCode — leave them out when validating
 */
export const BaseConfigFileSchema = AgencyConfigFileSchema.omit({
  name: true,
  stateCode: true,
}).describe(
  "Fields to be configured by the base file. Omits name and stateCode.",
);

/**
 * The result of merging the base config with an agency YAML
 */
export const AgencyConfigSchema = z.object({
  // ── Metadata ──────────────────────────────────────────────
  name: z.string(),
  stateCode: z.string(),
  version: z.number().int().positive().default(1),
  baseVersion: z.number().int().positive().default(1),

  // ── Infrastructure ────────────────────────────────────────
  showTranscriptions: z.boolean().default(true),
  showCNI: z.boolean().default(false),
  staffFeedbackEnabled: z.boolean().default(false),
  audioPlaybackEnabled: z.boolean().default(false),
  successPlannerEnabled: z.boolean().default(false),
  mobileAppEnabled: z.boolean().default(true),
  omsWritebackEnabled: z.boolean().default(false),
  audioTTLDays: z.number().int().min(7).default(30).nullable(),
  transcriptTTLDays: z.number().int().min(7).default(30).nullable(),
  labelStudioReviewPercent: z.number().min(0).max(100).default(100),
  llmajTriageMinGrade: LlmajTriageMinGradeSchema.default("BAD"),
  labelStudioAlwaysReviewPartial: z.boolean().default(false),
  keywords: z.array(z.string()).default([]),
  meetingTypes: z.array(MeetingTypeSchema).default([]),
  labels: LabelsSchema,

  // ── LLM ───────────────────────────────────────────────────
  glossary: z.record(z.string()).default({}),
  rules: z.array(z.string()).default([]),
  outputs: z.array(OutputSpecSchema).default([]),
  additionalOutputs: z.array(OutputSpecSchema).default([]),
  aliases: AliasesSchema.optional(),
  models: ModelsSchema.default({}),
  modelExperiment: ModelExperimentSchema.nullable().default(null),
});

export type AgencyConfigFile = z.infer<typeof AgencyConfigFileSchema>;
export type AgencyConfig = z.infer<typeof AgencyConfigSchema>;
export type OutputSpec = z.infer<typeof OutputSpecSchema>;
export type LlmajTriageMinGrade = z.infer<typeof LlmajTriageMinGradeSchema>;
export type MeetingTypeConfigEntry = z.infer<
  typeof MeetingTypeConfigEntrySchema
>;
