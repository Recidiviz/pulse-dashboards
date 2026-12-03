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

// Pure ports of derivations that live only as MobX getters on the presenters.
// The PDF template renders from a raw `SAR` with no presenter available (the
// staff "Download Report" button fetches getSAR on click), so these are plain
// functions of `sar`. Everything else the template needs already exists as a
// standalone exported helper and is imported directly at the call site.

import { sortChargesBySeverity } from "~@sentencing/trpc-types";

import type { SAR, SARInsight } from "../../../api";
import type { ActiveFeatureVariants } from "../../../datastores/types";
import {
  calculateAgeAtDate,
  formatClientFullName,
  formatDisplayDate,
  nonBlankText,
  titleCase,
} from "../../../utils/utils";
import { getSentenceLengthBucketLabel } from "../../CaseDetails/components/charts/common/utils";
import {
  NeedsToBeAddressed,
  OTHER_OPTION,
  ProtectiveFactors,
} from "../../constants";
import { mapEnumKeysToDisplay } from "../../KeyConsiderations/utils";
import type { RiskLevelKey } from "../../OffenderAssessment/constants";
import {
  MAX_DOC_HISTORIES_PER_CATEGORY,
  TREATMENT_PROGRAM_CATEGORY_LABELS,
} from "../../OffenderAssessment/PriorTreatmentHistory/constants";
import { TreatmentProgramCategory } from "../../OffenderAssessment/PriorTreatmentHistory/types";
import { getReportDOCTreatmentHistories } from "../../OffenderAssessment/PriorTreatmentHistory/utils";
import {
  getDomainsForAssessmentType,
  ORASDomainRiskLevelField,
  shouldShowRiskProfileSummary,
} from "../../OffenderAssessment/utils";
import { SARSection } from "../../SARDetails/constants";
import {
  getVisibleSARDispositionData,
  shouldShowInSARReport,
} from "../../SARDetails/utils";
import {
  getInsightDescriptionContext,
  type InsightDescriptionContext,
} from "../insightsUtils";

/**
 * Minimal shape of the per-section skip flags the report reads from the raw
 * SAR's JSON `metadata` field. The full type lives un-exported on
 * `SARDetailsPresenter`; the PDF has no presenter, so it reads these flags off
 * `sar.metadata` directly, exactly as `SARDetailsPresenter.isSectionSkipped`.
 */
interface SARMetadataShape {
  sections?: {
    victimImpactStatement?: { skipped?: boolean };
    defendantStatement?: { skipped?: boolean };
    recommendation?: { skipped?: boolean };
    keyConsiderations?: {
      areasOfNeed?: { skipped?: boolean };
      mitigatingFactors?: { skipped?: boolean };
    };
  };
}

type SkippableSection =
  | "victimImpactStatement"
  | "defendantStatement"
  | "recommendation";

const sarSections = (sar: SAR): SARMetadataShape["sections"] =>
  (sar.metadata as SARMetadataShape | null | undefined)?.sections;

/** Whether a top-level section was explicitly skipped; mirrors
 * `presenter.isSectionSkipped`. */
export const sectionSkipped = (sar: SAR, section: SkippableSection): boolean =>
  sarSections(sar)?.[section]?.skipped === true;

/** Whether Areas of Need was skipped; mirrors `presenter.needsSkipped`. */
export const needsSkipped = (sar: SAR): boolean =>
  sarSections(sar)?.keyConsiderations?.areasOfNeed?.skipped === true;

/** Whether Mitigating Factors was skipped; mirrors `presenter.factorsSkipped`. */
export const factorsSkipped = (sar: SAR): boolean =>
  sarSections(sar)?.keyConsiderations?.mitigatingFactors?.skipped === true;

/**
 * Whether Defendant's Version should render: this officer must be assigned
 * the section, and there must be unskipped content to show.
 */
export const shouldShowDefendantStatement = (sar: SAR): boolean =>
  shouldShowInSARReport(SARSection.DEFENDANTS_VERSION, sar) &&
  !!sar.defendantStatement &&
  !sectionSkipped(sar, "defendantStatement");

/**
 * Whether Victim Impact should render: this officer must be assigned the
 * section, and there must be unskipped content to show. Can be true even
 * when the defendant declined (Victim Impact doesn't depend on that).
 */
export const shouldShowVictimImpact = (sar: SAR): boolean =>
  shouldShowInSARReport(SARSection.VICTIM_IMPACT, sar) &&
  !!sar.victimImpactStatement &&
  !sectionSkipped(sar, "victimImpactStatement");

/**
 * Whether the Historical Outcome (insight) block should render: hidden when
 * the defendant declined (the section requires a risk score), when SARBuilder
 * is off, or when this officer isn't assigned the Offender Assessment section
 * this data is derived from. It still renders, as an empty state, when no
 * matching insight exists.
 */
export const shouldShowHistoricalOutcome = (
  sar: SAR,
  activeFeatureVariants: ActiveFeatureVariants,
): boolean =>
  !sar.defendantDeclinedToParticipate &&
  !!activeFeatureVariants["SARBuilder"] &&
  shouldShowInSARReport(SARSection.OFFENDER_ASSESSMENT, sar);

/** The SAR's charges, most severe first; the order the report lists them in. */
export const sortedCharges = (sar: SAR): SAR["charges"] =>
  sortChargesBySeverity(sar.charges);

/** Returns the Historical Outcome description context, falling back to the
 * SAR's most severe charge when there's no insight. */
export const insightDescriptionContext = (
  sar: SAR,
  insight: SARInsight | null,
): InsightDescriptionContext | null =>
  getInsightDescriptionContext(insight, {
    gender: sar.client?.gender,
    riskLevel: sar.assessmentRiskLevel,
    offense: sortedCharges(sar)[0]?.offense,
  });

/**
 * Returns the client's DOC number, the part of the SAR's external ID before
 * the first "-". For example, an external ID of "1234567-20240115-2" gives
 * "1234567". The rest of the ID is the DOC cycle start date and the report's
 * index within that cycle.
 */
export const docNumber = (externalId?: string | null): string | null =>
  externalId?.split("-")[0] || null;

/** Whether the Risk Profile Summary card and the ORAS paragraph above it
 * render. Unlike the web view, the PDF also needs an assessment type to put in
 * the card's title, as the legacy report did. */
export const shouldShowRiskProfile = (
  sar: SAR,
  activeFeatureVariants: ActiveFeatureVariants,
): boolean =>
  !!sar.assessmentType &&
  shouldShowRiskProfileSummary(sar, activeFeatureVariants);

/** Reads a domain's risk-level field off the raw SAR, narrowed to a key. */
const riskLevelOf = (
  sar: SAR,
  field: ORASDomainRiskLevelField | undefined,
): RiskLevelKey | null => {
  if (!field) return null;
  const value = sar[field];
  return value === "LOW" || value === "MODERATE" || value === "HIGH"
    ? value
    : null;
};

/** Client's age as of the ORAS assessment date; mirrors
 * `OffenderAssessmentPresenter.ageAtAssessment`. */
export const ageAtAssessment = (sar: SAR): number | null => {
  const birthDate = sar.client?.birthDate;
  if (!birthDate || !sar.assessmentDate) return null;
  return calculateAgeAtDate(birthDate, sar.assessmentDate);
};

/**
 * Groups the assessment's ORAS domains by their risk level for the Risk Profile
 * Summary three-column chip table. Mirrors `presenter.riskProfileCardData`.
 */
export const riskProfileGroups = (sar: SAR): Record<RiskLevelKey, string[]> => {
  const grouped: Record<RiskLevelKey, string[]> = {
    HIGH: [],
    MODERATE: [],
    LOW: [],
  };
  for (const domain of getDomainsForAssessmentType(sar.assessmentType)) {
    const level = riskLevelOf(sar, domain.riskLevelField);
    if (level) grouped[level].push(domain.title);
  }
  return grouped;
};

/** Display labels for Areas of Need; mirrors `presenter.needsDisplayItems`
 * (returns [] when the section was skipped). */
export const needsDisplayItems = (sar: SAR): string[] => {
  if (needsSkipped(sar)) return [];
  const items = mapEnumKeysToDisplay(
    NeedsToBeAddressed,
    sar.needsToBeAddressed,
  ).filter((item) => item !== OTHER_OPTION);
  if (sar.otherNeedToBeAddressed) items.push(sar.otherNeedToBeAddressed);
  return items;
};

/** Display labels for Mitigating Factors; mirrors `presenter.factorsDisplayItems`
 * (returns [] when the section was skipped). */
export const factorsDisplayItems = (sar: SAR): string[] => {
  if (factorsSkipped(sar)) return [];
  const items = mapEnumKeysToDisplay(
    ProtectiveFactors,
    sar.mitigatingFactors,
  ).filter((item) => item !== OTHER_OPTION);
  if (sar.otherMitigatingFactor) items.push(sar.otherMitigatingFactor);
  return items;
};

/** Title-cased, comma-joined race string; mirrors
 * `presenter.formattedRaceOrEthnicity` (strips underscores before casing, so
 * "AMERICAN_INDIAN" → "American Indian"). */
export const formattedRace = (sar: SAR): string => {
  const races = sar.client?.raceOrEthnicity;
  if (!races || races.length === 0) return "Unknown";
  return races
    .map((race) =>
      race
        .trim()
        .replace(/_/g, " ")
        .toLowerCase()
        .split(" ")
        .map((word) => titleCase(word))
        .join(" "),
    )
    .join(", ");
};

/** Formatted client name — delegates to the shared formatClientFullName,
 * also used by presenter.formattedClientName, so there's only one place to
 * update this logic. */
export const formattedClientName = (sar: SAR): string =>
  formatClientFullName(sar.client?.fullName);

export interface DocTreatmentGroup {
  /** Count + label, e.g. "3 Cognitive Programs". */
  title: string;
  entries: Array<{ date: string; name: string }>;
  /** Entries dropped by the per-category cap; render as "and N more" when > 0. */
  overflowCount: number;
}

/**
 * DOC incarceration-program histories the report shows (see
 * `getReportDOCTreatmentHistories`), grouped by category with a count+label
 * title and capped per category. Mirrors
 * `PriorTreatmentHistoryPresenter.DOCTreatmentHistoriesByCategory`.
 */
export const docTreatmentGroups = (sar: SAR): DocTreatmentGroup[] => {
  const histories = getReportDOCTreatmentHistories(
    sar.client?.DOCTreatmentHistories ?? [],
    sar.dueDate,
    sar.lockedAt,
  );

  const grouped = new Map<TreatmentProgramCategory, typeof histories>();
  for (const h of histories) {
    if (!h.programCategory) continue;
    const existing = grouped.get(h.programCategory) ?? [];
    grouped.set(h.programCategory, [...existing, h]);
  }

  return [...grouped.entries()].map(([category, rows]) => {
    const labels = TREATMENT_PROGRAM_CATEGORY_LABELS[category];
    const title = `${rows.length} ${rows.length === 1 ? labels.singular : labels.plural}`;
    const visible = rows.slice(0, MAX_DOC_HISTORIES_PER_CATEGORY);
    return {
      title,
      entries: visible.map((h) => ({
        date: formatDisplayDate(h.completedOn),
        name: h.programName ?? "—",
      })),
      overflowCount: rows.length - visible.length,
    };
  });
};

/** Splits a recommendation free-text field into lines, keeping blank lines
 * between paragraphs so the author's spacing survives but dropping blank lines
 * at the start and end. Blank lines become a non-breaking space because
 * react-pdf gives an empty Text no height. Returns [] for whitespace-only
 * text. */
export const splitParagraphs = (text?: string | null): string[] => {
  const trimmed = nonBlankText(text)?.replace(/^\s*\r?\n|\r?\n\s*$/g, "");
  if (!trimmed) return [];
  return trimmed.split(/\r?\n/).map((line) => line || "\u00a0");
};

// --- Historical Outcome (insight) derivations ----------------------------

export interface SentenceDistributionRow {
  label: string;
  // Share of cases as a decimal, e.g. 0.38.
  pct: number;
  recommendationType: string | null;
}

/**
 * Donut and legend rows from insight disposition data, sorted, with
 * dispositions that have no share left out.
 */
export const sentenceDistributionRows = (
  insight: NonNullable<SARInsight>,
): SentenceDistributionRow[] =>
  getVisibleSARDispositionData(insight.dispositionData).map((d) => ({
    label: getSentenceLengthBucketLabel(
      d.recommendationType,
      d.sentenceLengthBucketStart,
      d.sentenceLengthBucketEnd,
    ),
    pct: d.percentage,
    recommendationType: d.recommendationType,
  }));

// --- Signature derivations ------------------------------------------------

export interface SignatureData {
  signature: string | null;
  title: string | null;
  lastSignedAt: Date | null;
}

/**
 * True when a signature is fully in place. Mirrors the DOM report's
 * `isSignatureComplete` (ReportSignature.tsx); re-implemented here so the
 * react-pdf import graph stays free of that styled-components module.
 */
export const isSignatureComplete = (
  data: SignatureData,
): data is { signature: string; title: string; lastSignedAt: Date } =>
  !!data.signature && !!data.title && !!data.lastSignedAt;

/** Officer signature projection; mirrors `presenter.signatures.officerSignatureData`. */
export const officerSignatureData = (sar: SAR): SignatureData => ({
  signature: sar.officerSignature ?? null,
  title: sar.officerTitle ?? null,
  lastSignedAt: sar.officerLastSignedAt ?? null,
});

/** Supervisor signature projection; mirrors `presenter.signatures.supervisorSignatureData`. */
export const supervisorSignatureData = (sar: SAR): SignatureData => ({
  signature: sar.supervisorSignature ?? null,
  title: sar.supervisorTitle ?? null,
  lastSignedAt: sar.supervisorLastSignedAt ?? null,
});
