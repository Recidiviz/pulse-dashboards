// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

/**
 * Specialist Core - AI Agents
 *
 * Implements the three-agent architecture:
 * - Extraction Agent (OpenAI): Extracts action items and status changes
 * - Writer Agent (OpenAI): Drafts case notes and staff feedback
 * - Auditor Agent (Gemini on Vertex AI): Finds verbatim citations for verification
 *
 * Each agent uses the model set for its step in AgencyConfig.models.
 */

import { GoogleGenAI } from "@google/genai";
import dedent from "dedent";
import { wrapOpenAI } from "langsmith/wrappers";
import OpenAI from "openai";
import { z } from "zod";

import { generateConfigKey } from "~@meetings/config";
import type {
  AgencyConfig,
  MeetingTypeConfigEntry,
} from "~@meetings/config/types";
import type { Person } from "~@meetings/prisma/types";
import { completeChatWithZodSchema } from "~@meetings/tasks/llm/clients/openai";
import {
  createVertexGeminiClient,
  generateVertexContentWithZodSchema,
} from "~@meetings/tasks/llm/clients/vertex-gemini";
import type { LlmCallMeta } from "~@meetings/tasks/llm/evaluation-store";
import { PROMPTS } from "~@meetings/tasks/llm/prompts";
import {
  DraftingOutput,
  DraftingOutputSchema,
  ExtractionOutput,
  ExtractionOutputSchema,
  TranscriptInput,
  VerificationEntry,
  VerificationOutput,
  VerificationPayloadSchema,
} from "~@meetings/tasks/llm/schemas";
import { isTracingEnabledForState } from "~@meetings/tasks/llm/tracing";
import { formatMeetingStartForPrompt } from "~@meetings/tasks/llm/utils";
import {
  buildWriterUserVariables,
  createAliasPromptRules,
} from "~@meetings/tasks/llm/writerInputs";
import { createLogger } from "~server-setup-plugin";

function buildMeetingTypeExtractionContext(
  config: MeetingTypeConfigEntry | undefined,
): string {
  if (!config?.extractionNote) {
    return "";
  }
  return `\n- Meeting Type Context: ${config.extractionNote}`;
}

/**
 * Agency-specific supplemental outputs (agency.additionalOutputs) each get
 * their own section in the SYSTEM prompt, separate from the case-note NOTE
 * STRUCTURE, so the writer doesn't have to blend unrelated instructions into
 * one section. Returns "" when the agency has none configured.
 */
function buildAdditionalOutputsSection(agency: AgencyConfig): string {
  if (agency.additionalOutputs.length === 0) {
    return "";
  }
  const sections = agency.additionalOutputs
    .map(
      (output) => dedent`
        #### ${output.label}
        ${output.promptGuidance}`,
    )
    .join("\n\n");
  return dedent`
    ### ADDITIONAL OUTPUTS
    The items below are agency-specific supplemental outputs, on top of the
    fixed outputs above. For each one: follow its instructions, write
    plain prose (no codes, IDs, or structured data), and do not add your own
    section header - one will be added automatically. If its instructions
    say to omit the output under certain conditions, return an empty string
    for it instead of forcing content.

    ${sections}`;
}

/**
 * Extends DraftingOutputSchema with one required string field per
 * agency.additionalOutputs entry, keyed by output id, so each supplemental
 * output gets validated as its own field rather than folded into caseNote
 * by the model itself.
 */
function buildDraftingOutputSchema(
  agency: AgencyConfig,
): z.ZodType<DraftingOutput & Record<string, string>> {
  const schema =
    agency.additionalOutputs.length === 0
      ? DraftingOutputSchema
      : DraftingOutputSchema.extend(
          Object.fromEntries(
            agency.additionalOutputs.map((output) => [
              output.id,
              z
                .string()
                .describe(
                  `Prose content for the "${output.label}" additional output. Empty string if not applicable to this meeting.`,
                ),
            ]),
          ),
        );
  // extend()'s inferred type drops caseNote/staffFeedback here, since
  // Object.fromEntries's index signature makes keyof Augmentation `string`,
  // and Omit<Shape, string> clears every known key (the runtime schema is
  // unaffected - extend() still adds the new fields). The ids are runtime
  // data, so TS can't know them as literal keys - assert the real shape
  // once here instead of at every call site.
  return schema as unknown as z.ZodType<
    DraftingOutput & Record<string, string>
  >;
}

export type AgentCallOptions = {
  onCall?: (call: LlmCallMeta) => void;
  /** Called when an agent that recovers from its own failures (verification) fails. */
  onError?: (error: unknown) => void;
};

export class SpecialistCore {
  private openai: OpenAI;
  private gemini: GoogleGenAI;
  private tracingEnabled: boolean;

  /**
   * Returns a SpecialistCore for meetings in stateCode, which traces its LLM
   * calls in LangSmith only when LangSmith is configured and the state allows
   * it.
   */
  static factory(stateCode: string): SpecialistCore {
    const openaiKey = process.env["OPENAI_API_KEY"];

    if (!openaiKey) {
      throw new Error(
        "Missing API key. Set the OPENAI_API_KEY environment variable.",
      );
    }

    // LangSmith environment variables (optional):
    // - LANGSMITH_API_KEY or LANGCHAIN_API_KEY: API key for LangSmith (either name enables tracing)
    // - LANGCHAIN_PROJECT: Project name (e.g., "Meetings Module (development)")
    // - LANGCHAIN_TRACING_V2: Set to "true" to enable tracing
    const langsmithEnabled =
      Boolean(
        process.env["LANGSMITH_API_KEY"] ?? process.env["LANGCHAIN_API_KEY"],
      ) && isTracingEnabledForState(stateCode);

    const baseOpenAI = new OpenAI({
      apiKey: openaiKey,
      baseURL: "https://us.api.openai.com/v1",
      // Explicit retry/timeout config (rather than relying on SDK defaults)
      // so rate-limit/network errors get a predictable backoff before
      // surfacing to the orchestrator's own retry loop.
      maxRetries: 3,
      timeout: 120_000,
    });

    return new SpecialistCore({
      openai: langsmithEnabled ? wrapOpenAI(baseOpenAI) : baseOpenAI,
      gemini: createVertexGeminiClient(),
      tracingEnabled: langsmithEnabled,
    });
  }

  constructor({
    openai,
    gemini,
    tracingEnabled = true,
  }: {
    openai: OpenAI;
    gemini: GoogleGenAI;
    /** Whether the Gemini calls are traced in LangSmith. Defaults to true. */
    tracingEnabled?: boolean;
  }) {
    if (openai.baseURL != "https://us.api.openai.com/v1") {
      throw new Error("Must use US-based OpenAI client");
    }
    this.openai = openai;
    this.gemini = gemini;
    this.tracingEnabled = tracingEnabled;
  }

  /**
   * STEP 1: Extraction Agent
   * Compares transcript vs. history and extracts "The Diff" (Actions/Updates)
   */
  async runExtraction(
    transcript: TranscriptInput,
    person: Person,
    agency: AgencyConfig,
    { onCall }: AgentCallOptions = {},
  ): Promise<ExtractionOutput> {
    const agentLogger = createLogger("meetings.llm.agents.extraction", {
      person_id: person.pseudonymizedId,
      state_code: person.stateCode,
    });

    agentLogger.info("Starting extraction agent", {
      transcript_length: transcript.rawText.length,
      transcript_duration_seconds: transcript.durationSeconds,
    });

    const meetingTypeConfig = agency?.meetingTypes?.find(
      (mt) => mt.type === transcript.meetingType,
    )?.promptConfig;

    const agencySpecificRules =
      agency.rules.map((r) => `- ${r}`).join("\n") +
      buildMeetingTypeExtractionContext(meetingTypeConfig);

    const extractionAliasBullets = createAliasPromptRules(agency, person);
    let aliasRules = "";
    if (extractionAliasBullets !== null) {
      aliasRules =
        dedent`#### ALIASES\n Below are aliases that have been defined for this agency. Use them in place of their default terms when they come up in action item content. Do not alter the assignee field, just the content of the item itself.` +
        extractionAliasBullets;
    }

    const userMessage = PROMPTS.EXTRACTION.USER({
      agencySpecificRules,
      meetingStart: formatMeetingStartForPrompt(
        new Date(transcript.startTime),
        person.stateCode,
        transcript.timeZone,
      ),
      transcript: transcript.rawText,
    });

    try {
      const extractionSystemPrompt = PROMPTS.EXTRACTION.SYSTEM({
        aliasRules,
      });
      const extracted = await completeChatWithZodSchema({
        client: this.openai,
        schema: ExtractionOutputSchema,
        messages: [
          {
            role: "system",
            content: extractionSystemPrompt,
          },
          { role: "user", content: userMessage },
        ],
        model: agency.models.extraction,
        onCall,
        caller: "extraction",
      });

      agentLogger.info("Extraction agent completed", {
        action_items_count: extracted.actionItems.length,
        entities_count: extracted.entities.length,
      });

      return extracted;
    } catch (e) {
      agentLogger.error("Extraction agent failed", {
        err: e instanceof Error ? e : String(e),
      });
      throw e;
    }
  }

  /**
   * STEP 2: Writer Agent
   * Synthesizes case notes and coaching staff feedback using
   * extracted facts and the transcript.
   */
  async runDrafting(
    transcript: TranscriptInput,
    facts: ExtractionOutput,
    agency: AgencyConfig,
    person: Person,
    { onCall }: AgentCallOptions = {},
  ): Promise<DraftingOutput> {
    const agentLogger = createLogger("meetings.llm.agents.drafting", {
      person_id: person.pseudonymizedId,
      state_code: person.stateCode,
    });

    agentLogger.info("Starting drafting agent", {
      outputs_count: agency.outputs.length,
      action_items_count: facts.actionItems.length,
      config_version: generateConfigKey(agency),
    });

    const userMessage = PROMPTS.WRITER.USER(
      buildWriterUserVariables(transcript, facts, agency, person),
    );

    const additionalOutputsSection = buildAdditionalOutputsSection(agency);

    try {
      const result = await completeChatWithZodSchema({
        client: this.openai,
        schema: buildDraftingOutputSchema(agency),
        messages: [
          {
            role: "system",
            content: PROMPTS.WRITER.SYSTEM({ additionalOutputsSection }),
          },
          { role: "user", content: userMessage },
        ],
        model: agency.models.drafting,
        onCall,
        caller: "drafting",
      });
      // Additional outputs aren't stored separately, so fold each one onto
      // caseNote so it shows up wherever caseNote already renders.
      let caseNote = result.caseNote;
      for (const output of agency.additionalOutputs) {
        const content = result[output.id].trim();
        if (content) {
          caseNote += `\n\n${output.label.toUpperCase()}:\n${content}`;
        }
      }

      agentLogger.info("Drafting agent completed", {
        case_note_length: caseNote.length,
        additional_outputs_count: agency.additionalOutputs.length,
        what_you_did_well_count: result.staffFeedback.whatYouDidWell.length,
        growth_opportunities_count:
          result.staffFeedback.growthOpportunities.length,
      });

      return { caseNote, staffFeedback: result.staffFeedback };
    } catch (e) {
      agentLogger.error("Drafting agent failed", {
        err: e instanceof Error ? e : String(e),
      });
      throw e;
    }
  }

  /**
   * STEP 3: Verification Agent
   * Uses Gemini to find citations for extracted items
   */
  async runVerification(
    transcript: TranscriptInput,
    facts: ExtractionOutput,
    person: Person,
    { onCall, onError }: AgentCallOptions = {},
  ): Promise<VerificationOutput> {
    const agentLogger = createLogger("meetings.llm.agents.verification", {
      person_id: person.pseudonymizedId,
      state_code: person.stateCode,
    });

    agentLogger.info("Starting verification agent", {
      claims_to_verify: facts.actionItems.length,
    });

    if (facts.actionItems.length === 0) {
      agentLogger.info("Verification agent skipped - no claims to verify");
      return facts;
    }

    // Prepare claims
    const claimsList: string[] = [];
    facts.actionItems.forEach((item, i) => {
      claimsList.push(`ID: ACT_${i} | Task: ${item.task}`);
    });

    const claimsStr = claimsList.join("\n");
    const userMessage = PROMPTS.AUDITOR.USER({
      claims: claimsStr,
      transcript: transcript.rawText,
    });

    try {
      const evidence = await generateVertexContentWithZodSchema({
        client: this.gemini,
        systemInstruction: PROMPTS.AUDITOR.SYSTEM(),
        parts: userMessage,
        schema: VerificationPayloadSchema,
        tracingEnabled: this.tracingEnabled,
        onCall,
        caller: "verification",
      });

      // Re-attach evidence
      const auditMap = new Map<string, VerificationEntry>(
        evidence.verifications.map((v: VerificationEntry) => [v.claimId, v]),
      );

      facts.actionItems.forEach((item, i) => {
        const key = `ACT_${i}`;
        const audit = auditMap.get(key);
        if (audit) {
          item.evidenceQuotes = audit.evidenceQuotes;
        }
      });

      agentLogger.info("Verification agent completed", {
        verifications_count: evidence.verifications.length,
      });

      return facts;
    } catch (e) {
      agentLogger.warning(
        "Verification agent failed - returning unverified facts",
        {
          error: e instanceof Error ? e.message : String(e),
          error_stack: e instanceof Error ? e.stack : undefined,
        },
      );
      onError?.(e);
      return facts;
    }
  }
}
