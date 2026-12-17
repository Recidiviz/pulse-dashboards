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

import { startOfToday } from "date-fns";
import { TFunction } from "i18next";
import { makeAutoObservable } from "mobx";

import { State } from "~@jii/paths";
import { UsAzTprEligibilityReason } from "~@jii/schemas";
import { UsAzResidentJiiData } from "~@jii/schemas";
import { dateDistanceTranslation, UsAzTFunction } from "~@jii/translation";

import { UsAzDateField } from "../UsAzSingleResidentContext/SingleResidentContextPresenter";
import { linkToDateSection } from "../utils/utils";

type TprEligibilityReason =
  // these reasons come from the backend and are TES criteria names,
  // exceot for SIGNED_RELEASE_PROGRAM_AGREEMENT_FORM, which is computed separately
  // but arrives in the same array
  | UsAzTprEligibilityReason

  // we implicitly assume that anyone with a TPR date in ACIS has met these.
  // they are used as keys for translation copy describing each requirement from policy
  | "NO_PROGRAM_REFUSALS_REMOVALS"
  | "NO_DISQUALIFYING_SEX_OFFENSES"
  | "NO_DISQUALIFYING_DCAC"
  | "NO_ICE_DETAINER"
  | "NO_RESTITUTION_OWED";

/**
 * Manages information about the resident for the TPR Eligibility page,
 * and assembles the copy displayed on that page.
 */
export class TPREligibilityPresenter {
  constructor(
    private readonly metadata: UsAzResidentJiiData,
    private readonly t: UsAzTFunction,
    private readonly commonT: TFunction<"common">,
    private readonly releaseDate: Date,
    private readonly releaseType: "TPR" | "DTP",
  ) {
    makeAutoObservable(this);
  }

  private get ineligibleReasons(): TprEligibilityReason[] {
    /* TODO(OBT-57884): remove this backward-compatibility logic once the data fix is in prod */
    if ("ineligibleReleaseProgramReasons" in this.metadata) {
      return this.metadata.ineligibleReleaseProgramReasons;
    }

    if (this.releaseType === "TPR") {
      return this.metadata.tprIneligibleReasons;
    }
    return this.metadata.dtpIneligibleReasons;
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
      "US_AZ_NO_ACTIVE_FELONY_DETAINERS",
      "US_AZ_TPR_DATE_AT_LEAST_24_MONTHS_SINCE_LAST_CSED",
      "NO_DISQUALIFYING_SEX_OFFENSES",
      "NO_DISQUALIFYING_DCAC",
      "NO_ICE_DETAINER",
      "NO_RESTITUTION_OWED",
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

    const reasons: TprEligibilityReason[] = [...this.ineligibleReasons];

    // TODO(JII2-228): Remove this backward-compatibility logic once the data fix is in prod
    if (this.metadata.signedReleaseProgramAgreementForm === false) {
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

  private get isPast(): boolean {
    return this.releaseDate < startOfToday();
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
      const prefaceCopy = this.isPast ? copy.prefacePast : copy.prefaceUpcoming;

      return [
        prefaceCopy[this.releaseType],
        prefaceCopy.nextStep,
        copy.metCriteriaHeader,
        this.metCriteriaMarkdown,
        copy.postscript,
      ].join("\n\n");
    }

    // Tentative date: We have four different versions of the page, depending on:
    // (1) are all criteria met, or some criteria unmet?
    // (2) is the Tentative date in the past or not?
    const copy = this.t(($) => $.tprEligibility.page.tentative, {
      returnObjects: true,
      ...this.copySubstitutions,
    });

    const dateDescription = this.isPast
      ? copy.pastDate[this.releaseType]
      : copy.upcomingDate.whatHappensNext;

    const homePlanInfo = this.isPast
      ? copy.pastDate.homePlan
      : copy.upcomingDate.homePlan;

    // Tentative and all criteria have been met
    if (this.unmetCriteria.length === 0) {
      if (this.isPast) {
        return [
          copy.whereYouStand[this.releaseType].heading,
          dateDescription,

          copy.metCriteriaHeader,
          this.metCriteriaMarkdown,

          homePlanInfo,
          copy.postscript,
        ].join("\n\n");
      }

      return [
        copy.whereYouStand[this.releaseType].heading,
        copy.whereYouStand[this.releaseType].upcomingAndAllCriteriaMet,

        copy.metCriteriaHeader,
        this.metCriteriaMarkdown,

        dateDescription,
        homePlanInfo,

        copy.postscript,
      ].join("\n\n");
    }

    // Tentative and some criteria are still unmet

    const intro = this.isPast
      ? copy.whereYouStand[this.releaseType].pastAndSomeCriteriaUnmet
      : copy.whereYouStand[this.releaseType].upcomingAndSomeCriteriaUnmet;

    return [
      copy.whereYouStand[this.releaseType].heading,
      intro,
      dateDescription,

      copy.unmetCriteriaHeader,
      this.unmetCriteriaMarkdown,

      copy.metCriteriaHeader,
      this.metCriteriaMarkdown,

      homePlanInfo,
      copy.postscript,
    ].join("\n\n");
  }
}
