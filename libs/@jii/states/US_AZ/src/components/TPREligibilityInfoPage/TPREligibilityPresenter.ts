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

import { TFunction } from "i18next";
import { makeAutoObservable } from "mobx";

import { State } from "~@jii/paths";
import { UsAzTprEligibilityReason } from "~@jii/schemas";
import { UsAzResidentJiiData } from "~@jii/schemas";
import { dateDistanceTranslation, UsAzTFunction } from "~@jii/translation";

import { UsAzDateField } from "../UsAzSingleResidentContext/SingleResidentContextPresenter";
import { linkToDateSection } from "../utils/utils";

type TprEligibilityReason =
  // these reasons come from the backend and are TES criteria names
  | UsAzTprEligibilityReason

  // calculated here based on other information
  | "SIGNED_RELEASE_PROGRAM_AGREEMENT_FORM"

  // we implicitly assume that anyone with a TPR date in ACIS has met these.
  // they are used as keys for translation copy describing each requirement from policy
  | "NO_PROGRAM_REFUSALS_REMOVALS"
  | "NO_DISQUALIFYING_SEX_OFFENSES"
  | "NO_DISQUALIFYING_DCAC"
  | "NO_ICE_DETAINER";

/**
 * Manages information about the resident for the TPR Eligibility page,
 * and assembles the copy displayed on that page.
 */
export class TPREligibilityPresenter {
  private releaseType: "TPR" | "DTP";
  private releaseDate: Date;

  constructor(
    private readonly metadata: UsAzResidentJiiData,
    private readonly t: UsAzTFunction,
    private readonly commonT: TFunction<"common">,
  ) {
    makeAutoObservable(this);

    const { releaseProgramOpportunityType, acisTprDate, acisDtpDate } =
      metadata;
    const date =
      releaseProgramOpportunityType === "TPR" ? acisTprDate : acisDtpDate;
    if (!releaseProgramOpportunityType || !date) {
      throw new Error("Missing expected release program type or date");
    }

    this.releaseType = releaseProgramOpportunityType;
    this.releaseDate = date;
  }

  /**
   * All displayable criteria for the person's release program type, in display order.
   */
  private get displayCriteria(): TprEligibilityReason[] {
    const tprCriteria: TprEligibilityReason[] = [
      "SIGNED_RELEASE_PROGRAM_AGREEMENT_FORM",
      "US_AZ_ENROLLED_IN_OR_MEETS_MANDATORY_LITERACY_TPR",
      "CUSTODY_LEVEL_IS_MINIMUM_OR_MEDIUM",
      "US_AZ_NO_MAJOR_NONVIOLENT_INCARCERATION_VIOLATION_WITHIN_6_MONTHS_OF_CSBD",
      "NO_PROGRAM_REFUSALS_REMOVALS",
      // TODO: Re-add "US_AZ_NO_UNSATISFACTORY_PROGRAM_RATINGS_WITHIN_3_MONTHS" if we decide to include it
      "US_AZ_NO_ACTIVE_FELONY_DETAINERS",
      "US_AZ_TPR_DATE_AT_LEAST_24_MONTHS_SINCE_LAST_CSED",
      "NO_DISQUALIFYING_SEX_OFFENSES",
      "NO_DISQUALIFYING_DCAC",
      "NO_ICE_DETAINER",
    ];

    const dtpCriteria: TprEligibilityReason[] = [
      "SIGNED_RELEASE_PROGRAM_AGREEMENT_FORM",
      "US_AZ_ENROLLED_IN_OR_MEETS_MANDATORY_LITERACY_DTP",
      "CUSTODY_LEVEL_IS_MINIMUM_OR_MEDIUM",
      "US_AZ_NO_MAJOR_NONVIOLENT_INCARCERATION_VIOLATION_WITHIN_6_MONTHS_OF_CSBD",
      "NO_PROGRAM_REFUSALS_REMOVALS",
      // TODO: Re-add "US_AZ_NO_UNSATISFACTORY_PROGRAM_RATINGS_WITHIN_3_MONTHS" if we decide to include it
      "US_AZ_NO_ACTIVE_FELONY_DETAINERS",
      "US_AZ_TPR_DATE_AT_LEAST_24_MONTHS_SINCE_LAST_CSED",
      "NO_DISQUALIFYING_SEX_OFFENSES",
      "NO_DISQUALIFYING_DCAC",
      "NO_ICE_DETAINER",
    ];

    return this.releaseType === "DTP" ? dtpCriteria : tprCriteria;
  }

  /**
   * A list of the criteria this person has NOT met for their release program type.
   *
   * This list is only meaningful if the date is tentative. If the approval status is
   * "approved" rather than "tentative", we can assume that Time Comp has checked all
   * criteria, so we ignore the other fields and say the person has no unmet criteria.
   */
  private get unmetCriteria(): TprEligibilityReason[] {
    if (this.isApproved) {
      return [];
    }

    const reasons: TprEligibilityReason[] = [
      ...this.metadata.ineligibleReleaseProgramReasons,
    ];

    if (!this.metadata.signedReleaseProgramAgreementForm) {
      reasons.push("SIGNED_RELEASE_PROGRAM_AGREEMENT_FORM");
    }

    return this.displayCriteria.filter((c) => reasons.includes(c));
  }

  /**
   * A list of the criteria this person HAS met for their release program type.
   * `unmetCriteria` and `metCriteria` never overlap and always union to `displayCriteria`.
   *
   * Note: Criteria around disqualifying offenses are always met. Only people who have
   * a tentative/approved date in ACIS can view their TPR eligibility, and we
   * assume the existence of a date means their offenses have been already checked.
   */
  private get metCriteria(): TprEligibilityReason[] {
    return this.displayCriteria.filter((c) => !this.unmetCriteria.includes(c));
  }

  private get copySubstitutions() {
    return {
      releaseDate: this.releaseDate,
      distanceFromToday: this.distanceFromToday,
      numMetCriteria: this.metCriteria.length,
      lastUpdatedDate: this.metadata.lastUpdatedDate,
      classificationLink: `../../${State.Resident.$.UsAzClassificationPoints.buildRelativePath({})}`,
    };
  }

  private get unmetCriteriaMarkdown(): string {
    const criteriaCopy = this.t(($) => $.tprEligibility.unmetCriteria, {
      returnObjects: true,
      ...this.copySubstitutions,
    });

    return this.unmetCriteria
      .map((id) => {
        const copy = criteriaCopy[id];

        const description =
          // @ts-expect-error - not all IDs have a description, but we have a fallback
          copy.description ??
          this.t(($) => $.tprEligibility.genericUnmetCriteriaDescription);

        return `- **${copy.label}**
    - ${description}`;
      })
      .join("\n");
  }

  private get metCriteriaMarkdown(): string {
    const copy = this.t(($) => $.tprEligibility.metCriteria, {
      returnObjects: true,
      ...this.copySubstitutions,
    });
    return this.metCriteria.map((id) => `- ${copy[id].label}`).join("\n");
  }

  // TODO: de-duplicate this approval status logic, which is similar to logic from AZ
  // SingleResidentContext but cleaner now that state-specific data contains release type
  private get isApproved(): boolean {
    const approvalStatus =
      this.releaseType === "DTP"
        ? this.metadata.dtpApprovalStatus
        : this.metadata.tprApprovalStatus;

    return approvalStatus === "APPROVED";
  }

  private get distanceFromToday(): string | undefined {
    return dateDistanceTranslation(this.releaseDate, this.commonT);
  }

  /**
   * The name of the program this person qualifies for:
   * "Standard Transition Program" or "Drug Transition Program"
   */
  private get programName() {
    return this.t(($) => $.tprEligibility.page.programName[this.releaseType]);
  }

  /**
   * The abbreviated name of the program this person qualifies for:
   * "STP" or "DTP"
   */
  private get programAbbreviated() {
    return this.t(
      ($) => $.tprEligibility.page.programAbbreviated[this.releaseType],
    );
  }

  /**
   * The page title of the TPR Eligibility page
   */
  get heading() {
    return this.programName;
  }

  /**
   * Text for the link back to the homepage
   */
  get backLink() {
    return this.t(($) => $.tprEligibility.page.backLink);
  }
  /**
   * Text and link for the button linking to the Important Dates FAQ
   */
  get learnMoreProps(): { to: string; children: string } {
    const dateKey: UsAzDateField =
      this.releaseType === "DTP" ? "dtpDate" : "tprDate";

    return {
      to: `../../${linkToDateSection(dateKey)}`,
      children: this.t(
        ($) => $.tprEligibility.page.learnMoreLink[this.releaseType],
        {
          releaseType: this.programAbbreviated,
        },
      ),
    };
  }

  /**
   * The body of the TPR Eligibility page as a Markdown string
   */
  get body(): string {
    // Approved date: we assume all criteria are met
    if (this.isApproved) {
      const copy = this.t(($) => $.tprEligibility.page.approved, {
        returnObjects: true,
        ...this.copySubstitutions,
      });

      return [
        copy.preface[this.releaseType],
        copy.preface.nextStep,
        copy.metCriteriaHeader,
        this.metCriteriaMarkdown,
        copy.postscript,
      ].join("\n\n");
    }

    // Tentative date: all criteria may be met, or some criteria may be unmet
    const copy = this.t(($) => $.tprEligibility.page.tentative, {
      returnObjects: true,
      ...this.copySubstitutions,
    });

    // Tentative and all criteria have been met
    if (this.unmetCriteria.length === 0) {
      return [
        copy.whereYouStand[this.releaseType].heading,
        copy.whereYouStand[this.releaseType].allCriteriaMet,

        copy.metCriteriaHeader,
        this.metCriteriaMarkdown,

        copy.whatHappensNext,
        copy.postscript,
      ].join("\n\n");
    }

    // Tentative and some criteria are still unmet
    return [
      copy.whereYouStand[this.releaseType].heading,
      copy.whereYouStand[this.releaseType].someCriteriaUnmet,
      copy.whatHappensNext,

      copy.unmetCriteriaHeader,
      this.unmetCriteriaMarkdown,

      copy.metCriteriaHeader,
      this.metCriteriaMarkdown,

      copy.postscript,
    ].join("\n\n");
  }
}
