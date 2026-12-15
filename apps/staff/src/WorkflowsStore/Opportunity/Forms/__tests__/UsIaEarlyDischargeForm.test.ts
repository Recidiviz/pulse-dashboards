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

import { deleteField, Timestamp } from "firebase/firestore";
import { configure } from "mobx";

import { isDemoMode, isTestEnv } from "~client-env-utils";
import {
  StaffRecord,
  SupervisionStaffRecord,
  UsIaEarlyDischargeCharge,
} from "~datatypes";

import { RootStore } from "../../../../RootStore";
import { ActiveFeatureVariantRecord } from "../../../../RootStore/types";
import UserStore from "../../../../RootStore/UserStore";
import { Client } from "../../../Client";
import { UsIaEarlyDischargeOpportunity } from "../../UsIa/UsIaEarlyDischargeOpportunity";
import {
  UsIaEarlyDischargeChargeStatus,
  UsIaEarlyDischargeOfficerDetails,
  UsIaEarlyDischargeOpportunityUpdate,
  UsIaEarlyDischargeStatus,
} from "../../UsIa/UsIaEarlyDischargeOpportunity/types";
import {
  usIaEarlyDischargeRecordFixture,
  usIaEdAndSldEligibleClientRecord,
} from "../../UsIa/UsIaSupervisionLevelDowngradeOpportunity/__fixtures__";
import {
  DeselectedChargeKey,
  deselectedChargeKey,
  UsIaEarlyDischargeDraftData,
  UsIaEarlyDischargeForm,
} from "../UsIaEarlyDischargeForm";

vi.mock("~client-env-utils");

// The officer ID in the staffAttributes of usIaEarlyDischargeRecordFixture
const FIXTURE_OFFICER_ID = "OFFICER-001";
const FIXTURE_SUPERVISOR_ID = "SUPERVISOR-001";

let form: UsIaEarlyDischargeForm;
let rootStore: RootStore;

function createTestUnit(
  externalId = "NOT-AN-OFFICER",
  options: {
    featureVariants?: ActiveFeatureVariantRecord;
    userFullName?: string;
    userFullNameFromAdminPanel?: string;
  } = {},
) {
  rootStore = new RootStore();
  rootStore.workflowsRootStore.opportunityConfigurationStore.mockHydrated();
  rootStore.userStore = {
    activeFeatureVariants: options.featureVariants ?? {
      usIaEarlyDischargeForms: {},
    },
    userAppMetadata: { externalId },
    externalId,
    userFullName: options.userFullName,
    userFullNameFromAdminPanel: options.userFullNameFromAdminPanel ?? "",
    getShouldMaskPII: () => false,
  } as unknown as UserStore;

  const person = new Client(usIaEdAndSldEligibleClientRecord, rootStore);
  const opp = new UsIaEarlyDischargeOpportunity(
    person,
    usIaEarlyDischargeRecordFixture,
  );

  if (!opp.form)
    throw new Error(
      "Form was not created — check usIaEarlyDischargeForms feature variant",
    );
  form = opp.form;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(isTestEnv).mockReturnValue(true);
  vi.mocked(isDemoMode).mockReturnValue(false);
  configure({ safeDescriptors: false });
  createTestUnit();
});

afterEach(() => {
  configure({ safeDescriptors: true });
});

describe("currentUserIsSupervisingOfficer", () => {
  test("returns true in demo mode regardless of officer match", () => {
    vi.mocked(isDemoMode).mockReturnValue(true);
    expect(form.currentUserIsSupervisingOfficer).toBe(true);
  });

  test("returns true when the current user's externalId matches a staff record", () => {
    createTestUnit(FIXTURE_OFFICER_ID);
    expect(form.currentUserIsSupervisingOfficer).toBe(true);
  });

  test("returns false when the current user's externalId does not match any staff record", () => {
    expect(form.currentUserIsSupervisingOfficer).toBe(false);
  });
});

describe("currentUserCanSignApproverField", () => {
  describe("in demo mode", () => {
    beforeEach(() => {
      vi.mocked(isDemoMode).mockReturnValue(true);
    });

    test("returns true for cbc form type", () => {
      expect(form.currentUserCanSignApproverField("cbc")).toBe(true);
    });

    test("returns true for parole form type", () => {
      expect(form.currentUserCanSignApproverField("parole")).toBe(true);
    });
  });

  describe("outside demo mode", () => {
    test("returns false when the officer signature field is not yet filled", () => {
      vi.spyOn(form, "formData", "get").mockReturnValue({});
      expect(form.currentUserCanSignApproverField("cbc")).toBe(false);
      expect(form.currentUserCanSignApproverField("parole")).toBe(false);
    });

    test("returns true when the officer has signed and the current user is a different officer", () => {
      createTestUnit("APPROVER-001");
      vi.spyOn(form, "formData", "get").mockReturnValue({
        officerSignatureCbc: "Officer Signature",
        officerSignatureIdCbc: FIXTURE_OFFICER_ID,
        officerSignatureParole: "Officer Signature",
        officerSignatureIdParole: FIXTURE_OFFICER_ID,
      });
      expect(form.currentUserCanSignApproverField("cbc")).toBe(true);
      expect(form.currentUserCanSignApproverField("parole")).toBe(true);
    });

    test("returns false when the current user is the officer who already signed", () => {
      createTestUnit(FIXTURE_OFFICER_ID);
      vi.spyOn(form, "formData", "get").mockReturnValue({
        officerSignatureCbc: "Officer Signature",
        officerSignatureIdCbc: FIXTURE_OFFICER_ID,
        officerSignatureParole: "Officer Signature",
        officerSignatureIdParole: FIXTURE_OFFICER_ID,
      });
      expect(form.currentUserCanSignApproverField("cbc")).toBe(false);
      expect(form.currentUserCanSignApproverField("parole")).toBe(false);
    });
  });
});

describe("staffAttributesFor", () => {
  test("returns the entry for the given officer, and undefined for an ID not in the list", () => {
    expect(form.staffAttributesFor(FIXTURE_OFFICER_ID)?.staffTitle).toBe(
      "Probation Officer",
    );
    expect(form.staffAttributesFor("NOT-AN-OFFICER")).toBeUndefined();
    expect(form.staffAttributesFor(undefined)).toBeUndefined();
  });
});

describe("supervisorName", () => {
  const staffRecord = (
    staffExternalId: string,
    overrides: Partial<SupervisionStaffRecord["output"]> = {},
  ): StaffRecord => ({
    recordType: "supervisionStaff",
    staffExternalId,
    stateCode: "US_IA",
    email: `${staffExternalId.toLowerCase()}@example.com`,
    givenNames: "Robin",
    surname: "Okafor",
    supervisorExternalId: null,
    pseudonymizedId: `p-${staffExternalId}`,
    hasCaseload: true,
    ...overrides,
  });

  beforeEach(() => {
    vi.spyOn(
      rootStore.workflowsStore,
      "availableOfficersWithOrWithoutCaseloads",
      "get",
    ).mockReturnValue([
      staffRecord("NO-EMAIL", {
        email: undefined,
        givenNames: "Casey",
        surname: "Nwosu",
      }),
      staffRecord(FIXTURE_OFFICER_ID, {
        givenNames: "Jordan",
        surname: "Ames",
      }),
      staffRecord(FIXTURE_SUPERVISOR_ID, {
        givenNames: "Pat",
        surname: "Reviewer",
        hasCaseload: false,
      }),
    ]);
  });

  const withSupervisorId = (supervisorExternalId: string | null | undefined) =>
    vi.spyOn(form, "staffAttributesFor").mockReturnValue({
      officerExternalId: FIXTURE_OFFICER_ID,
      staffTitle: "Probation Officer",
      workUnit: "Case Management",
      supervisorExternalId,
      supervisorTitle: "Supervisor II",
    });

  test("names the officer's supervisor", () => {
    expect(form.supervisorName(FIXTURE_OFFICER_ID)).toBe("Pat Reviewer");
  });

  test("is undefined when the officer isn't in staffAttributes", () => {
    expect(form.supervisorName("NOT-AN-OFFICER")).toBeUndefined();
  });

  test.each([null, undefined, ""])(
    "is undefined when the officer's supervisorExternalId is %j",
    (supervisorExternalId) => {
      withSupervisorId(supervisorExternalId);
      expect(form.supervisorName(FIXTURE_OFFICER_ID)).toBeUndefined();
    },
  );

  test("is undefined when no staff record matches the supervisor", () => {
    withSupervisorId("SUPERVISOR-NOT-LISTED");
    expect(form.supervisorName(FIXTURE_OFFICER_ID)).toBeUndefined();
  });
});

describe("supervisorNameForCharge", () => {
  const sent = (externalId: string) => ({
    by: "officer@example.com",
    date: Timestamp.fromDate(new Date(2026, 10, 1)),
    officerDetails: { externalId, name: `Officer ${externalId}` },
  });

  beforeEach(() => {
    vi.spyOn(form, "supervisorName").mockImplementation((officerExternalId) =>
      officerExternalId ? `Supervisor of ${officerExternalId}` : undefined,
    );
    vi.spyOn(form.opportunity, "updates", "get").mockReturnValue({
      charges: {
        "CHARGE-001": {
          iconSubmissionStatus: "SUPERVISOR_REVIEW",
          submittedForApproval: sent("A"),
        },
        "CHARGE-002": {
          iconSubmissionStatus: "SUPERVISOR_REVIEW",
          submittedForApproval: sent("B"),
        },
      },
    });
  });

  test("names the supervisor of the officer who sent that charge", () => {
    expect(form.supervisorNameForCharge("CHARGE-001")).toBe("Supervisor of A");
    expect(form.supervisorNameForCharge("CHARGE-002")).toBe("Supervisor of B");
  });

  test("is undefined for a charge never sent to the supervisor", () => {
    expect(form.supervisorNameForCharge("CHARGE-003")).toBeUndefined();
  });
});

describe("currentOfficerDetails", () => {
  test("uses the login ID and name, and the staffAttributes title when listed", () => {
    createTestUnit(FIXTURE_OFFICER_ID, {
      userFullNameFromAdminPanel: "Jane Doe",
    });
    expect(form.currentOfficerDetails).toEqual({
      externalId: FIXTURE_OFFICER_ID,
      name: "Jane Doe",
      title: "Probation Officer",
    });
  });

  test("leaves out the title when the user isn't listed", () => {
    createTestUnit("NOT-AN-OFFICER", { userFullName: "Some User" });
    expect(form.currentOfficerDetails).toEqual({
      externalId: "NOT-AN-OFFICER",
      name: "Some User",
      title: undefined,
    });
  });

  test("leaves out the ID for a Recidiviz user", () => {
    createTestUnit("RECIDIVIZ", { userFullName: "Recidiviz User" });
    expect(form.currentOfficerDetails).toEqual({
      externalId: undefined,
      name: "Recidiviz User",
      title: undefined,
    });
  });

  test("leaves out the ID when the login has none", () => {
    createTestUnit("NOT-AN-OFFICER", { userFullName: "Some User" });
    Object.assign(rootStore.userStore, { externalId: undefined });
    expect(form.currentOfficerDetails).toEqual({
      externalId: undefined,
      name: "Some User",
      title: undefined,
    });
  });
});

describe("currentApproverDetails", () => {
  test("uses the login ID and name", () => {
    createTestUnit("SUPERVISOR1", { userFullNameFromAdminPanel: "Jo Smith" });
    expect(form.currentApproverDetails).toEqual({
      externalId: "SUPERVISOR1",
      name: "Jo Smith",
    });
  });

  test("takes the title from the staffAttributes entry the approver supervises", () => {
    createTestUnit(FIXTURE_SUPERVISOR_ID);
    expect(form.currentApproverDetails.title).toBe("Supervisor II");
  });

  test("leaves the title out when no entry names the approver as supervisor", () => {
    createTestUnit("SUPERVISOR1");
    expect(form.currentApproverDetails.title).toBeUndefined();
  });
});

describe("prefilledDataTransformer", () => {
  describe("officerFullName", () => {
    test("uses userFullName in demo mode regardless of staff match", () => {
      vi.mocked(isDemoMode).mockReturnValue(true);
      createTestUnit("NOT-AN-OFFICER", { userFullName: "Demo User" });
      expect(form.prefilledDataTransformer().officerFullName).toBe("Demo User");
    });

    test("uses userFullNameFromAdminPanel when staff matches", () => {
      createTestUnit(FIXTURE_OFFICER_ID, {
        userFullNameFromAdminPanel: "Admin Panel Name",
      });
      expect(form.prefilledDataTransformer().officerFullName).toBe(
        "Admin Panel Name",
      );
    });

    test("is undefined when not in demo mode and user does not match a staff record", () => {
      createTestUnit("NOT-AN-OFFICER", { userFullName: "Some User" });
      expect(form.prefilledDataTransformer().officerFullName).toBeUndefined();
    });
  });

  describe("charge dates", () => {
    test("shows each charge's TDD on the same calendar day in a US time zone", () => {
      // the test setup configures UTC by default, which would mask a date-only
      // string being read as UTC midnight
      vi.stubEnv("TZ", "America/Chicago");

      const prefilled = form.prefilledDataTransformer();
      expect(prefilled.tdd0).toBe("Jan 1, 2025");
      expect(prefilled.tdd1).toBe("Mar 1, 2025");
    });
  });
});

describe("formContents", () => {
  test.each([
    [
      { usIaEarlyDischargeForms: {}, usIaEarlyDischargeV2: {} },
      "FormUsIaEarlyDischargeV2",
    ],
    [{ usIaEarlyDischargeForms: {} }, "FormUsIaEarlyDischargeProbation"],
  ])("with variants %o, returns %s", (featureVariants, expected) => {
    createTestUnit(undefined, { featureVariants });
    expect(form.formContents).toBe(expected);
  });
});

describe("allowRevert", () => {
  test("doesn't allow revert with V2 on", () => {
    createTestUnit(undefined, {
      featureVariants: {
        usIaEarlyDischargeForms: {},
        usIaEarlyDischargeV2: {},
      },
    });
    expect(form.allowRevert).toBe(false);
  });

  test("allows revert for V1", () => {
    createTestUnit(undefined, {
      featureVariants: { usIaEarlyDischargeForms: {} },
    });
    expect(form.allowRevert).toBe(true);
  });
});

describe("charge selection", () => {
  test("starts every charge selected", () => {
    expect(form.isChargeSelected("CHARGE-001")).toBe(true);
  });

  test("treats a deselected charge as unselected", () => {
    vi.spyOn(form, "draftData", "get").mockReturnValue({
      "deselected-CHARGE-001": true,
    });
    expect(form.isChargeSelected("CHARGE-001")).toBe(false);
  });

  test("treats a charge with no draft field as selected", () => {
    vi.spyOn(form, "draftData", "get").mockReturnValue({});
    expect(form.isChargeSelected("CHARGE-001")).toBe(true);
  });

  test.each([
    [false, true],
    [true, deleteField()],
  ])(
    "setChargesSelected(%s) saves every deselection field as %s in one update",
    async (selected, fieldValue) => {
      vi.spyOn(form, "updateDraftDataFields").mockResolvedValue(undefined);
      await form.setChargesSelected(["CHARGE-001", "CHARGE-002"], selected);
      expect(form.updateDraftDataFields).toHaveBeenCalledTimes(1);
      expect(form.updateDraftDataFields).toHaveBeenCalledWith({
        "deselected-CHARGE-001": fieldValue,
        "deselected-CHARGE-002": fieldValue,
      });
    },
  );
});

describe("selected charges", () => {
  let polk1: UsIaEarlyDischargeCharge;
  let polk2: UsIaEarlyDischargeCharge;
  let linn1: UsIaEarlyDischargeCharge;

  beforeEach(() => {
    const [baseCharge] = form.opportunity.record.formInformation.charges;
    const charge = (chargeExternalId: string, jurisdiction: string) => ({
      ...baseCharge,
      chargeExternalId,
      jurisdiction,
    });
    polk1 = charge("CHARGE-001", "POLK");
    polk2 = charge("CHARGE-002", "POLK");
    linn1 = charge("CHARGE-003", "LINN");

    vi.spyOn(form.opportunity, "chargesByJurisdiction", "get").mockReturnValue(
      new Map([
        ["POLK", [polk1, polk2]],
        ["LINN", [linn1]],
      ]),
    );
  });

  function deselect(...chargeExternalIds: string[]) {
    const draftData: Record<DeselectedChargeKey, boolean> = {};
    chargeExternalIds.forEach((id) => {
      draftData[deselectedChargeKey(id)] = true;
    });
    vi.spyOn(form, "draftData", "get").mockReturnValue(draftData);
  }

  function setDraft(draftData: Partial<UsIaEarlyDischargeDraftData>) {
    vi.spyOn(form, "draftData", "get").mockReturnValue(draftData);
  }

  describe("selectedChargesByJurisdiction", () => {
    test("includes every charge when nothing is deselected", () => {
      expect([...form.selectedChargesByJurisdiction]).toEqual([
        ["POLK", [polk1, polk2]],
        ["LINN", [linn1]],
      ]);
    });

    test("keeps a jurisdiction when only some of its charges are deselected", () => {
      deselect("CHARGE-001");
      expect([...form.selectedChargesByJurisdiction]).toEqual([
        ["POLK", [polk2]],
        ["LINN", [linn1]],
      ]);
    });

    test("drops a jurisdiction when all of its charges are deselected", () => {
      deselect("CHARGE-003");
      expect([...form.selectedChargesByJurisdiction]).toEqual([
        ["POLK", [polk1, polk2]],
      ]);
    });

    test("is empty when every charge is deselected", () => {
      deselect("CHARGE-001", "CHARGE-002", "CHARGE-003");
      expect(form.selectedChargesByJurisdiction.size).toBe(0);
    });

    test("ignores deselections for charges no longer on the record", () => {
      deselect("CHARGE-999");
      expect([...form.selectedChargesByJurisdiction]).toEqual([
        ["POLK", [polk1, polk2]],
        ["LINN", [linn1]],
      ]);
    });

    test("leaves a charge deselected if it leaves the record and returns", () => {
      deselect("CHARGE-003");
      vi.spyOn(
        form.opportunity,
        "chargesByJurisdiction",
        "get",
      ).mockReturnValue(new Map([["POLK", [polk1, polk2]]]));
      expect(form.selectedChargesByJurisdiction.has("LINN")).toBe(false);

      vi.spyOn(
        form.opportunity,
        "chargesByJurisdiction",
        "get",
      ).mockReturnValue(
        new Map([
          ["POLK", [polk1, polk2]],
          ["LINN", [linn1]],
        ]),
      );
      expect(form.selectedChargesByJurisdiction.has("LINN")).toBe(false);
    });
  });

  function withStatuses(statuses: Record<string, UsIaEarlyDischargeStatus>) {
    vi.spyOn(form.opportunity, "chargeStatus").mockImplementation(
      (id) => statuses[id] ?? "ELIGIBLE",
    );
  }

  describe("by submission status", () => {
    test.each(["IN_PROGRESS", "SUCCESS", "FAILURE", "UNKNOWN"] as const)(
      "charges with ICON or an unknown status are never selected (%s)",
      (status) => {
        withStatuses({ "CHARGE-001": status });
        expect(form.isChargeSelected("CHARGE-001")).toBe(false);
        expect([...form.selectedChargesByJurisdiction]).toEqual([
          ["POLK", [polk2]],
          ["LINN", [linn1]],
        ]);
      },
    );

    test("a sent-back charge can be selected and deselected", () => {
      withStatuses({ "CHARGE-001": "REVISIONS_REQUESTED" });
      expect(form.isChargeSelected("CHARGE-001")).toBe(true);
      deselect("CHARGE-001");
      expect(form.isChargeSelected("CHARGE-001")).toBe(false);
    });

    test("a charge in review stays selected even if the draft deselects it", () => {
      withStatuses({ "CHARGE-001": "SUPERVISOR_REVIEW" });
      deselect("CHARGE-001");
      expect(form.isChargeSelected("CHARGE-001")).toBe(true);
    });

    describe("isChargeSelected while a charge is in review", () => {
      beforeEach(() => {
        withStatuses({
          "CHARGE-001": "SUPERVISOR_REVIEW",
          "CHARGE-003": "REVISIONS_REQUESTED",
        });
      });

      test("an eligible charge with no saved deselection is not selected", () => {
        expect(form.isChargeSelected("CHARGE-002")).toBe(false);
      });

      test("a sent-back charge is not selected", () => {
        expect(form.isChargeSelected("CHARGE-003")).toBe(false);
      });

      test("the charge in review is still selected", () => {
        expect(form.isChargeSelected("CHARGE-001")).toBe(true);
      });

      test("once nothing is in review, the eligible charge is selected again", () => {
        withStatuses({ "CHARGE-001": "SUCCESS" });
        expect(form.isChargeSelected("CHARGE-002")).toBe(true);
      });

      test("once nothing is in review, a charge the officer deselected stays deselected", () => {
        deselect("CHARGE-002");
        expect(form.isChargeSelected("CHARGE-002")).toBe(false);

        withStatuses({ "CHARGE-001": "SUCCESS" });
        expect(form.isChargeSelected("CHARGE-002")).toBe(false);
      });

      test("isChargeLocked locks every charge while a charge is in review", () => {
        expect(form.isChargeLocked("CHARGE-001")).toBe(true);
        expect(form.isChargeLocked("CHARGE-002")).toBe(true);
        expect(form.isChargeLocked("CHARGE-003")).toBe(true);
      });
    });

    test("jurisdictionsSentToIcon lists jurisdictions where every charge is ICON or unknown, and never one in review", () => {
      withStatuses({
        "CHARGE-001": "SUCCESS",
        "CHARGE-002": "UNKNOWN",
        "CHARGE-003": "FAILURE",
      });
      expect([...form.jurisdictionsSentToIcon]).toEqual([
        ["POLK", [polk1, polk2]],
        ["LINN", [linn1]],
      ]);

      withStatuses({
        "CHARGE-001": "SUCCESS",
        "CHARGE-002": "SUPERVISOR_REVIEW",
        "CHARGE-003": "IN_PROGRESS",
      });
      expect([...form.jurisdictionsSentToIcon]).toEqual([["LINN", [linn1]]]);

      withStatuses({ "CHARGE-001": "FAILURE" });
      expect([...form.jurisdictionsSentToIcon]).toEqual([]);
    });

    test("jurisdictionsSentToIcon shows only the latest ICON submission's charges", () => {
      withStatuses({
        "CHARGE-001": "FAILURE",
        "CHARGE-002": "SUCCESS",
        "CHARGE-003": "SUCCESS",
      });
      vi.spyOn(
        form.opportunity,
        "latestIconSubmissionChargeIds",
      ).mockImplementation((jurisdiction) =>
        jurisdiction === "POLK" ? ["CHARGE-002"] : ["CHARGE-003"],
      );

      expect([...form.jurisdictionsSentToIcon]).toEqual([
        ["POLK", [polk2]],
        ["LINN", [linn1]],
      ]);
    });

    test("a jurisdiction with its new charges unchecked shows its latest ICON submission read-only", () => {
      withStatuses({ "CHARGE-001": "FAILURE" });
      deselect("CHARGE-002");
      vi.spyOn(
        form.opportunity,
        "latestIconSubmissionChargeIds",
      ).mockReturnValue(["CHARGE-001"]);

      expect(form.jurisdictionsSentToIcon.get("POLK")).toEqual([polk1]);
      expect(form.selectedChargesByJurisdiction.has("POLK")).toBe(false);
    });

    test("a jurisdiction with a checked new charge stays a draft", () => {
      withStatuses({ "CHARGE-001": "FAILURE" });

      expect(form.jurisdictionsSentToIcon.has("POLK")).toBe(false);
      expect(form.selectedChargesByJurisdiction.get("POLK")).toEqual([polk2]);
    });

    test("jurisdictionsSentToIcon shows every charge when one has an unknown status", () => {
      withStatuses({ "CHARGE-001": "SUCCESS", "CHARGE-002": "UNKNOWN" });
      vi.spyOn(
        form.opportunity,
        "latestIconSubmissionChargeIds",
      ).mockReturnValue(["CHARGE-001"]);

      expect(form.jurisdictionsSentToIcon.get("POLK")).toEqual([polk1, polk2]);
    });

    test("a sent-back charge keeps its jurisdiction out of jurisdictionsSentToIcon", () => {
      withStatuses({ "CHARGE-003": "REVISIONS_REQUESTED" });
      expect(form.isChargeLocked("CHARGE-003")).toBe(false);
      expect(form.jurisdictionsSentToIcon.has("LINN")).toBe(false);
    });

    test("hasSendableCharges is false only when no charge is eligible or sent back", () => {
      withStatuses({
        "CHARGE-001": "SUCCESS",
        "CHARGE-002": "SUPERVISOR_REVIEW",
        "CHARGE-003": "IN_PROGRESS",
      });
      expect(form.hasSendableCharges).toBe(false);

      withStatuses({
        "CHARGE-001": "SUCCESS",
        "CHARGE-002": "SUCCESS",
        "CHARGE-003": "REVISIONS_REQUESTED",
      });
      expect(form.hasSendableCharges).toBe(true);
    });

    test("hasJurisdictionBlocks is true with a selection or a submitted jurisdiction, false with neither", () => {
      expect(form.hasJurisdictionBlocks).toBe(true);

      deselect("CHARGE-001", "CHARGE-002", "CHARGE-003");
      expect(form.hasJurisdictionBlocks).toBe(false);

      withStatuses({ "CHARGE-003": "SUCCESS" });
      expect(form.hasJurisdictionBlocks).toBe(true);
    });

    test("selectedChargeCount leaves out charges already sent to ICON", () => {
      withStatuses({ "CHARGE-001": "SUCCESS", "CHARGE-003": "FAILURE" });
      expect(form.selectedChargeCount).toBe(1);
    });
  });

  describe("selectedChargeCount", () => {
    test("counts every charge when nothing is deselected", () => {
      expect(form.selectedChargeCount).toBe(3);
    });

    test("counts only selected charges", () => {
      deselect("CHARGE-001");
      expect(form.selectedChargeCount).toBe(2);
    });
  });

  describe("jurisdictionsMissingNarrative", () => {
    test("lists every selected jurisdiction when no narrative is written", () => {
      expect(form.jurisdictionsMissingNarrative).toEqual(["POLK", "LINN"]);
    });

    test("leaves out a jurisdiction whose narrative is written", () => {
      setDraft({ "narrative-POLK": "Paid restitution in full." });
      expect(form.jurisdictionsMissingNarrative).toEqual(["LINN"]);
    });

    test("counts a narrative of only spaces and line breaks as missing", () => {
      setDraft({
        "narrative-POLK": "  \n ",
        "narrative-LINN": "Paid restitution in full.",
      });
      expect(form.jurisdictionsMissingNarrative).toEqual(["POLK"]);
    });

    test("ignores a jurisdiction whose charges are all deselected", () => {
      setDraft({
        "deselected-CHARGE-003": true,
        "narrative-POLK": "Paid restitution in full.",
      });
      expect(form.jurisdictionsMissingNarrative).toEqual([]);
    });
  });

  describe("jurisdictionsInReviewMissingNarrative", () => {
    test("lists only jurisdictions in supervisor review with no narrative", () => {
      withStatuses({ "CHARGE-001": "SUPERVISOR_REVIEW" });
      expect(form.jurisdictionsInReviewMissingNarrative).toEqual(["POLK"]);
    });

    test("leaves out a jurisdiction in review whose narrative is written", () => {
      withStatuses({
        "CHARGE-001": "SUPERVISOR_REVIEW",
        "CHARGE-003": "SUPERVISOR_REVIEW",
      });
      setDraft({ "narrative-POLK": "Paid restitution in full." });
      expect(form.jurisdictionsInReviewMissingNarrative).toEqual(["LINN"]);
    });

    test("counts a narrative of only spaces and line breaks as missing", () => {
      withStatuses({ "CHARGE-001": "SUPERVISOR_REVIEW" });
      setDraft({ "narrative-POLK": "  \n " });
      expect(form.jurisdictionsInReviewMissingNarrative).toEqual(["POLK"]);
    });
  });
});

describe("sentSubmission", () => {
  const NOV_1 = new Date(2026, 10, 1);
  const NOV_3 = new Date(2026, 10, 3);
  const OFFICER_A = { externalId: "A", name: "Officer A", title: "PO" };
  const OFFICER_B = { externalId: "B", name: "Officer B", title: "PO II" };

  const shown = (...ids: string[]) =>
    ids.map(
      (chargeExternalId) => ({ chargeExternalId }) as UsIaEarlyDischargeCharge,
    );
  const sent = (
    date: Date,
    officerDetails: UsIaEarlyDischargeOfficerDetails,
  ) => ({
    by: "officer@example.com",
    date: Timestamp.fromDate(date),
    officerDetails,
  });
  function withCharges(
    charges: UsIaEarlyDischargeOpportunityUpdate["charges"],
  ) {
    vi.spyOn(form.opportunity, "updates", "get").mockReturnValue({ charges });
  }

  test("returns the latest submission for charges all past sending", () => {
    withCharges({
      C1: {
        iconSubmissionStatus: "SUPERVISOR_REVIEW",
        submittedForApproval: sent(NOV_3, OFFICER_B),
      },
      C2: {
        iconSubmissionStatus: "SUCCESS",
        submittedForApproval: sent(NOV_1, OFFICER_A),
      },
      C3: {
        iconSubmissionStatus: "FAILURE",
        submittedForApproval: sent(NOV_1, OFFICER_A),
      },
      C4: {
        iconSubmissionStatus: "IN_PROGRESS",
        submittedForApproval: sent(NOV_1, OFFICER_A),
      },
    });

    expect(form.sentSubmission(shown("C1", "C2", "C3", "C4"))).toEqual({
      date: NOV_3,
      officerDetails: OFFICER_B,
    });
  });

  test("returns undefined when any charge has no submission", () => {
    withCharges({
      C1: {
        iconSubmissionStatus: "SUCCESS",
        submittedForApproval: sent(NOV_1, OFFICER_A),
      },
      C2: { iconSubmissionStatus: "SUCCESS" },
    });

    expect(form.sentSubmission(shown("C1", "C2"))).toBeUndefined();
  });

  test("returns undefined when any shown charge is Eligible or Revisions requested", () => {
    withCharges({
      C1: {
        iconSubmissionStatus: "SUPERVISOR_REVIEW",
        submittedForApproval: sent(NOV_3, OFFICER_B),
      },
      C2: {
        iconSubmissionStatus: "REVISIONS_REQUESTED",
        submittedForApproval: sent(NOV_1, OFFICER_A),
      },
    });

    expect(form.sentSubmission(shown("C1", "C2"))).toBeUndefined();
    expect(form.sentSubmission(shown("C1", "NEW"))).toBeUndefined();
  });

  test("counts an Unknown charge as sent", () => {
    withCharges({
      C1: {
        iconSubmissionStatus:
          "ON_HOLD" as unknown as UsIaEarlyDischargeChargeStatus,
        submittedForApproval: sent(NOV_1, OFFICER_A),
      },
    });

    expect(form.sentSubmission(shown("C1"))).toEqual({
      date: NOV_1,
      officerDetails: OFFICER_A,
    });
  });
});

describe("approval", () => {
  const NOV_1 = new Date(2026, 10, 1);
  const NOV_3 = new Date(2026, 10, 3);
  const SUPERVISOR_A = {
    externalId: "A",
    name: "Jo Smith",
    title: "Supervisor",
  };
  const SUPERVISOR_B = { externalId: "B", name: "Sam Lee", title: "Manager" };

  const shown = (...ids: string[]) =>
    ids.map(
      (chargeExternalId) => ({ chargeExternalId }) as UsIaEarlyDischargeCharge,
    );
  const approved = (
    date: Date,
    supervisorDetails: UsIaEarlyDischargeOfficerDetails,
  ) => ({
    by: "supervisor@example.com",
    date: Timestamp.fromDate(date),
    supervisorDetails,
  });
  function withCharges(
    charges: UsIaEarlyDischargeOpportunityUpdate["charges"],
  ) {
    vi.spyOn(form.opportunity, "updates", "get").mockReturnValue({ charges });
  }

  test("returns the latest approval if every charge has been approved", () => {
    withCharges({
      C1: {
        iconSubmissionStatus: "SUCCESS",
        approved: approved(NOV_1, SUPERVISOR_A),
      },
      C2: {
        iconSubmissionStatus: "FAILURE",
        approved: approved(NOV_3, SUPERVISOR_B),
      },
      C3: {
        iconSubmissionStatus: "IN_PROGRESS",
        approved: approved(NOV_1, SUPERVISOR_A),
      },
    });

    expect(form.approval(shown("C1", "C2", "C3"))).toEqual({
      date: NOV_3,
      supervisorDetails: SUPERVISOR_B,
    });
  });

  test("returns undefined while any charge is in review, eligible or sent back", () => {
    withCharges({
      C1: {
        iconSubmissionStatus: "SUCCESS",
        approved: approved(NOV_1, SUPERVISOR_A),
      },
      C2: {
        iconSubmissionStatus: "SUPERVISOR_REVIEW",
        approved: approved(NOV_3, SUPERVISOR_B),
      },
      C3: { iconSubmissionStatus: "REVISIONS_REQUESTED" },
    });

    expect(form.approval(shown("C1", "C2"))).toBeUndefined();
    expect(form.approval(shown("C1", "C3"))).toBeUndefined();
    expect(form.approval(shown("C1", "NEW"))).toBeUndefined();
  });

  test("returns undefined when any charge has no approval", () => {
    withCharges({
      C1: {
        iconSubmissionStatus: "SUCCESS",
        approved: approved(NOV_1, SUPERVISOR_A),
      },
      C2: {
        iconSubmissionStatus:
          "ON_HOLD" as unknown as UsIaEarlyDischargeChargeStatus,
      },
    });

    expect(form.approval(shown("C1", "C2"))).toBeUndefined();
  });

  test("counts an Unknown charge as having left review", () => {
    withCharges({
      C1: {
        iconSubmissionStatus:
          "ON_HOLD" as unknown as UsIaEarlyDischargeChargeStatus,
        approved: approved(NOV_1, SUPERVISOR_A),
      },
    });

    expect(form.approval(shown("C1"))).toEqual({
      date: NOV_1,
      supervisorDetails: SUPERVISOR_A,
    });
  });
});
