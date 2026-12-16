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

import {
  TRUSTEE_ANNEX_SUB_QUESTION,
  TRUSTEE_CRITERIA,
  TRUSTEE_FORM_VERSION,
  trusteeCriterionExportColumn,
  trusteeFormVersionStamp,
} from "../trusteeCriteria";
import { trusteeExportColumns } from "../trusteeExportColumns";
import { TrusteeFormSchema } from "../utils";

/** Every criterion answered True, which is the eligible-with-no-caveats case. */
const allCriteriaMet: Partial<TrusteeFormSchema> = {
  trusteeFormVersion: TRUSTEE_FORM_VERSION.criteria,
  trusteeHas10YearsOrLessRemaining: "true",
  trusteeNotConvictedOfFirstDegreeMurder: "true",
  trusteeNotServingForSexualOffense: "true",
  trusteeNotConvictedOfViolentOffenseOr12MonthsInCustody: "true",
  trusteeNotOnClinicalAlertStatus: "true",
  trusteeNotOnLevelOfCare3Or4Or5: "true",
  trusteeNoViolentFelonyConvictionPast5YearsIncarceration: "true",
  trusteeNoEscapeFromMediumCloseMaxPast10Years: "true",
  trusteeNoEscapeFromLowTrusteePast5Years: "true",
  trusteeNoAssaultiveDisciplinaryWithSeriousInjuryLast5Years: "true",
  trusteeNoDetainersOrWarrants: "true",
  trusteeNoPendingFelonyCharges: "true",
  trusteeNoPendingImmigrationActions: "true",
  trusteeNoAssaultiveDisciplinaryWithSeriousInjuryMoreThan5YearsAgo: "true",
  trusteeNotScoredHighForViolence: "true",
};

describe("trusteeExportColumns on a criteria-checklist draft", () => {
  it("writes one column per criterion, named after the criterion", () => {
    const columns = trusteeExportColumns(allCriteriaMet);

    expect(columns["Trustee_Has10YearsOrLessRemaining"]).toBe("T");
    expect(columns["Trustee_NoDetainersOrWarrants"]).toBe("T");
    expect(columns["Trustee_NotScoredHighForViolence"]).toBe("T");
  });

  it("reports every criterion and the Annex sub-question", () => {
    const columns = trusteeExportColumns(allCriteriaMet);

    const expectedColumns = [
      ...TRUSTEE_CRITERIA.map(({ key }) => trusteeCriterionExportColumn(key)),
      trusteeCriterionExportColumn(TRUSTEE_ANNEX_SUB_QUESTION.key),
    ];

    // Every criterion reaches a column. Without this, a criterion added to
    // TRUSTEE_CRITERIA silently never leaves the form.
    expect(Object.keys(columns)).toEqual(
      expect.arrayContaining(expectedColumns),
    );
  });

  it("names every column within Postgres's 63 byte limit", () => {
    const columns = trusteeExportColumns(allCriteriaMet);

    expect(Object.keys(columns).filter((column) => column.length > 63)).toEqual(
      [],
    );
    expect(
      columns["Trustee_NoAssaultiveDisciplinaryWithSeriousInjuryOver5YearsAgo"],
    ).toBe("T");
  });

  it("reports False as F and leaves an unanswered criterion out", () => {
    const columns = trusteeExportColumns({
      ...allCriteriaMet,
      trusteeNoDetainersOrWarrants: "false",
      trusteeNoPendingFelonyCharges: undefined,
    });

    expect(columns["Trustee_NoDetainersOrWarrants"]).toBe("F");
    expect(columns["Trustee_NoPendingFelonyCharges"]).toBeUndefined();
  });

  it("reports an eligible resident as eligible and complete", () => {
    const columns = trusteeExportColumns(allCriteriaMet);

    expect(columns["TrusteeOutcome"]).toBe("ELIGIBLE");
    expect(columns["TrusteeEligible"]).toBe("T");
    expect(columns["TrusteeChecklistComplete"]).toBe("Y");
  });

  it("still reports eligible when a conditional criterion needs AC approval", () => {
    // Criterion 15 is in the group that adds an approver rather than barring.
    const columns = trusteeExportColumns({
      ...allCriteriaMet,
      trusteeNotScoredHighForViolence: "false",
    });

    expect(columns["TrusteeOutcome"]).toBe("ELIGIBLE_REQUIRES_AC_APPROVAL");
    expect(columns["TrusteeEligible"]).toBe("T");
  });

  it("reports a failed hard criterion as not eligible", () => {
    const columns = trusteeExportColumns({
      ...allCriteriaMet,
      trusteeNoDetainersOrWarrants: "false",
    });

    expect(columns["TrusteeOutcome"]).toBe("NOT_ELIGIBLE");
    expect(columns["TrusteeEligible"]).toBe("F");
  });

  it("reports an unfinished checklist as incomplete and not eligible", () => {
    const columns = trusteeExportColumns({
      ...allCriteriaMet,
      trusteeNoPendingImmigrationActions: undefined,
    });

    expect(columns["TrusteeOutcome"]).toBe("INCOMPLETE");
    expect(columns["TrusteeEligible"]).toBe("F");
    expect(columns["TrusteeChecklistComplete"]).toBe("N");
  });

  it("writes a decision per approver", () => {
    const columns = trusteeExportColumns({
      ...allCriteriaMet,
      trusteeWardenTrusteeApproved: "true",
      trusteeWardenAnnexApproved: "false",
      trusteeACApproved: "true",
    });

    expect(columns["Warden_TrusteeApproved"]).toBe("true");
    expect(columns["Warden_AnnexApproved"]).toBe("false");
    expect(columns["ContractMonitor_TrusteeApproved"]).toBeUndefined();
    expect(columns["AC_TrusteeApproved"]).toBe("true");
  });

  it("writes the denial notes on one line and ignores legacy denial reasons", () => {
    const columns = trusteeExportColumns({
      ...allCriteriaMet,
      trusteeDenialNotes: "Pending charge in Knox County.\nRecheck in March.",
      trusteeDenialReasons: "Typed on the twelve-question form",
    });

    expect(columns["TrusteeDenialNotes"]).toBe(
      "Pending charge in Knox County.; Recheck in March.",
    );
    expect(columns["TrusteeDenialReasons"]).toBeUndefined();
  });

  it("writes none of the twelve-question columns", () => {
    const columns = trusteeExportColumns(allCriteriaMet);

    // A row carries one shape or the other. Writing both would leave the two
    // disagreeing the moment a criterion's wording diverges from its question.
    expect(
      Object.keys(columns).filter((c) => c.startsWith("Trustee_Question")),
    ).toEqual([]);
    expect(columns["TrusteeApprovedOrDenied"]).toBeUndefined();
    expect(columns["Warden_TrusteeSignaturesAcquired"]).toBeUndefined();
  });
});

describe("trusteeExportColumns on a twelve-question draft", () => {
  const legacyDraft: Partial<TrusteeFormSchema> = {
    trusteeHas10YearsOrLessRemaining: "true",
    trusteeNotConvictedOfViolentOffenseOr12MonthsInCustody: "true",
    trusteeNotServingForSexualOffense: "true",
    trusteeNoFelonyDetainers: "true",
    trusteeNoPendingFelonyCharges: "true",
    trusteeNoPendingImmigrationActions: "true",
    trusteeNoAssaultiveDisciplinaryWithSeriousInjury: "true",
    trusteeNoViolentFelonyConvictionPast5YearsIncarceration: "true",
    trusteeNoEscapeFromMediumCloseMaxPast10Years: "true",
    trusteeNoEscapeFromLowTrusteePast5Years: "true",
    trusteeNotScoredHighForViolence: "true",
    trusteeWardenHasApproved: "true",
  };

  it("is what a draft with no version marker gets", () => {
    const columns = trusteeExportColumns(legacyDraft);

    expect(columns["Trustee_Question1"]).toBe("T");
    expect(columns["Trustee_Question12"]).toBe("T");
    expect(columns["TrusteeEligible"]).toBe("T");
    expect(columns["TrusteeChecklistComplete"]).toBe("Y");
  });

  it("writes the signatures and approval as the form stored them", () => {
    const columns = trusteeExportColumns({
      ...legacyDraft,
      trusteeCustodyApproved: "true",
      trusteeWardenSignature: true,
      trusteeWardenSignatureDate: "10/19/2026",
      trusteeCMSignature: false,
      trusteeACSignatureDate: "11/31/2026",
    });

    expect(columns["TrusteeApprovedOrDenied"]).toBe("true");
    expect(columns["Warden_TrusteeSignaturesAcquired"]).toBe("true");
    expect(columns["Warden_TrusteeSignaturesAcquiredDate"]).toBe("2026-10-19");
    expect(columns["ContractMonitor_TrusteeSignaturesAcquired"]).toBe("false");
    expect(columns["AC_TrusteeSignaturesAcquired"]).toBeUndefined();
    expect(columns["AC_TrusteeSignaturesAcquiredDate"]).toBeUndefined();
  });

  it("leaves Trustee_Question13 unwritten, since there is no thirteenth question", () => {
    const columns = trusteeExportColumns(legacyDraft);

    expect(columns["Trustee_Question13"]).toBeUndefined();
  });

  it("writes none of the criteria columns", () => {
    const columns = trusteeExportColumns(legacyDraft);

    expect(columns["Trustee_NoDetainersOrWarrants"]).toBeUndefined();
    expect(columns["TrusteeOutcome"]).toBeUndefined();
    expect(columns["Warden_TrusteeApproved"]).toBeUndefined();
  });

  it("reports not eligible when a question is unanswered", () => {
    const columns = trusteeExportColumns({
      ...legacyDraft,
      trusteeWardenHasApproved: undefined,
    });

    expect(columns["TrusteeEligible"]).toBe("F");
    expect(columns["TrusteeChecklistComplete"]).toBe("N");
  });

  it("is not reached by criteria answers alone, without the version marker", () => {
    // The export sees the rework prefills server-side whether or not the user
    // saw the new form, so only the marker may select the criteria columns.
    const columns = trusteeExportColumns({
      ...legacyDraft,
      trusteeNoDetainersOrWarrants: "true",
      trusteeNotOnClinicalAlertStatus: "true",
    });

    expect(columns["Trustee_NoDetainersOrWarrants"]).toBeUndefined();
    expect(columns["Trustee_Question1"]).toBe("T");
  });
});

describe("trusteeFormVersionStamp", () => {
  it("stamps the criteria checklist when the rework is on", () => {
    expect(trusteeFormVersionStamp(true)).toEqual({ trusteeFormVersion: "2" });
  });

  it("stamps the twelve-question checklist when the rework is off", () => {
    // So a draft last edited without the rework exports its legacy answers,
    // even if someone with the rework edited it earlier.
    expect(trusteeFormVersionStamp(false)).toEqual({ trusteeFormVersion: "1" });
  });
});
