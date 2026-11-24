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

import { makeAutoObservable } from "mobx";

import { ResidentFlags } from "~@jii/data";
import { UsAzResidentJiiData } from "~@jii/schemas";
import { dateStringSchema } from "~datatypes";

// Shared constant for all US_AZ date field names that we expect to use
const US_AZ_DATE_KEYS = [
  "tprDate",
  "dtpDate",
  "csbdDate",
  "ercdDate",
  "sedDate",
  "csedDate",
  "addDate",
  "trToAddDate",
] as const;
/**
 * Normalized date ID literals that represent the types of dates found in
 * resident metadata but are not necessarily the same as the metadata
 * field names themselves
 */
export type UsAzDateField = (typeof US_AZ_DATE_KEYS)[number];

/**
 * The minimal date shape the context layer produces: just the normalized date
 * id, its value and its approval status. The home-page view enriches each of
 * these into a full `DateEntry` (see UsAzImportantDatesPresenter).
 */
export interface UsAzDisplayedDate {
  dateKey: UsAzDateField;
  date: Date;
  isTentative: boolean;
}
export type UsAzDisplayedDates = UsAzDisplayedDate[];

export type UsAzTprInfo = { releaseType: "TPR" | "DTP"; date: Date };

/**
 * Maps each normalized date ID to the resident_metadata field that holds
 * the corresponding non-DPR (TIS) date.
 */
const TIS_METADATA_FIELD_BY_DATE_KEY = {
  tprDate: "acisTprDate",
  dtpDate: "acisDtpDate",
  csbdDate: "csbdDateV2",
  ercdDate: "ercdDateV2",
  sedDate: "sedDate",
  csedDate: "csedDate",
  addDate: "addDate",
  trToAddDate: "trToAddDate",
} as const satisfies Record<UsAzDateField, keyof UsAzResidentJiiData>;

function parseDate(value: string | Date | undefined): Date | undefined {
  if (typeof value === "string") {
    return dateStringSchema.parse(value);
  }
  return value;
}

/**
 * Capitalizes the first letter, leaving the remainder unchained.
 * If the input is a literal or union of strings, the return type will be transformed as well
 * (i.e. `(input: "foo" | "bar") => "Foo" | "Bar"`, but `(input: string) => string`)
 */
function capitalize<S extends string>(input: S) {
  return (input.charAt(0).toUpperCase() + input.slice(1)) as Capitalize<S>;
}

export class SingleResidentContextPresenter {
  constructor(
    public metadata: UsAzResidentJiiData,
    private residentFlags: ResidentFlags,
  ) {
    makeAutoObservable(this);
  }

  /**
   * "Qualified" here means they meet the basic eligibility criteria
   * but have not yet completed the required programming
   */
  get isDprQualified(): boolean {
    return Boolean(
      this.metadata.isDprEligible && !this.metadata.hasAnyDprProgramCompleted,
    );
  }

  /**
   * "Active" means the DPR versions of their dates are already in effect
   */
  get isDprActive(): boolean {
    return Boolean(
      this.metadata.isDprEligible && this.metadata.hasAnyDprProgramCompleted,
    );
  }

  /**
   * Whether Time Comp has validated (approved) the resident's Transition
   * Program Release date. When false, the TPR date is still "tentative" and is
   * displayed with tentative styling/copy.
   */
  get isTprApproved(): boolean {
    return this.metadata.tprApprovalStatus === "APPROVED";
  }

  /**
   * Whether Time Comp has validated (approved) the resident's Drug Transition
   * Program date. When false, the DTP date is still "tentative" and is
   * displayed with tentative styling/copy.
   */
  get isDtpApproved(): boolean {
    return this.metadata.dtpApprovalStatus === "APPROVED";
  }

  /**
   * This is a mapping of normalized date identifiers to the values that are currently in
   * effect for the resident. The metadata contains multiple alternative sets of date fields
   * that may apply to the resident under different conditions, but only one value is actually
   * effective (others may be used for projection or illustration), and this property
   * encapsulates the logic that determines the effective value for each date type.
   */
  get activeDates(): Record<UsAzDateField, Date | undefined> {
    return Object.fromEntries(
      US_AZ_DATE_KEYS.map((key) => {
        let dateValue: Date | undefined;
        // SED is unaffected by DPR status
        if (key === "sedDate") {
          dateValue = parseDate(this.metadata.sedDate);
          // DPR-active residents read from the standalone ingested DPR date fields.
        } else if (this.isDprActive) {
          dateValue = parseDate(this.metadata[`dpr${capitalize(key)}`]);
        } else {
          // Non-DPR case: read from the standalone ingested fields.
          dateValue = parseDate(
            this.metadata[TIS_METADATA_FIELD_BY_DATE_KEY[key]],
          );
        }
        return [key, dateValue];
      }),
      // TS can't infer the keys correctly, but we have generated this object by mapping the list of constants
    ) as Record<UsAzDateField, Date | undefined>;
  }

  /**
   * Dates filtered down to only those that should be displayed for this person on the
   * home page and the personalized section of the date description page.
   *
   * The order of results is not meaningful/guaranteed.
   */
  get displayedDates(): UsAzDisplayedDates {
    // Check if DTP exists to determine whether to exclude TPR
    const hasDtpDate = !!this.activeDates.dtpDate;

    // Filter out undefined dates and prioritize acisDtpDates over acisTprDates
    return Object.entries(this.activeDates).flatMap((entry) => {
      // reasserting the type that was lost by Object.entries
      const [field, date] = entry as [UsAzDateField, Date | undefined];
      if (!date) return [];
      if (field === "tprDate" && hasDtpDate) return [];
      if (["tprDate", "dtpDate"].includes(field) && this.tprIsDenied) return [];

      // mark approval status for applicable dates
      let isTentative = false;
      if (field === "tprDate") {
        isTentative = !this.isTprApproved;
      } else if (field === "dtpDate") {
        isTentative = !this.isDtpApproved;
      }

      return [{ dateKey: field, date, isTentative }];
    });
  }

  /**
   * Return "TPR" or "DTP" depending on which transition program release type
   * applies to this person, or undefined if this person doesn't have an applicable
   * release type.
   */
  get tprReleaseType(): "TPR" | "DTP" | undefined {
    // In certain rare cases, we may be missing releaseProgramOpportunityType.
    // We use the presence of a DTP or TPR date to infer which release program the
    // person should see.
    if (this.metadata.releaseProgramOpportunityType) {
      return this.metadata.releaseProgramOpportunityType;
    } else if (this.activeDates.dtpDate) {
      return "DTP";
    } else if (this.activeDates.tprDate) {
      return "TPR";
    }
    return;
  }

  /**
   * Return true if the person has a transition program release (STP or DTP) date
   * but the status of that date is DENIED.
   */
  get tprIsDenied(): boolean {
    const hasTprReleaseType = !!this.tprReleaseType;
    const isDtp = this.tprReleaseType === "DTP";
    const activeDatesField = isDtp ? "dtpDate" : "tprDate";
    const approvalStatusField = isDtp
      ? "dtpApprovalStatus"
      : "tprApprovalStatus";

    return (
      hasTprReleaseType &&
      !!this.activeDates[activeDatesField] &&
      this.metadata[approvalStatusField] === "DENIED"
    );
  }

  /**
   * Return the current resident's TPR release type and date if they are
   * eligible for TPR and should see the TPR eligibility page.
   * Otherwise, return undefined.
   */
  get tprInfo(): UsAzTprInfo | undefined {
    const { tprReleaseType, displayedDates, tprIsDenied } = this;

    const releaseProgramDateKey =
      tprReleaseType === "TPR" ? "tprDate" : "dtpDate";

    const date = displayedDates.find(
      ({ dateKey }) => dateKey === releaseProgramDateKey,
    )?.date;

    if (
      !this.residentFlags.usAzTprEligibility ||
      !tprReleaseType ||
      !date ||
      tprIsDenied
    ) {
      return;
    }

    return {
      releaseType: tprReleaseType,
      date,
    };
  }
}
