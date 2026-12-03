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

import { TRPCClientError } from "@trpc/client";
import { runInAction } from "mobx";
import toast from "react-hot-toast";

import { SAR } from "../../api";
import { SARDetailsFixture, StaffInfoFixture } from "../../api/offlineFixtures";
import { ORAS_EMPTY_FORM } from "../../components/OffenderAssessment/utils";
import { SARSection } from "../../components/SARDetails/constants";
import { SentencingStore } from "../../datastores/SentencingStore";
import { createMockSentencingStore } from "../../utils/test";
import {
  SAR_LOCKED_TOAST_ID,
  SARDetailsPresenter,
} from "../SARDetailsPresenter";

vi.mock("react-hot-toast", () => ({ default: vi.fn() }));

const sarId = "default";
let sentencingStore: SentencingStore;
let presenter: SARDetailsPresenter;

beforeEach(() => {
  sentencingStore = createMockSentencingStore();
  presenter = new SARDetailsPresenter(sentencingStore, sarId);

  vi.spyOn(sentencingStore.staffStore, "loadStaffInfo");
  vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue(
    SARDetailsFixture[sarId],
  );
  vi.spyOn(sentencingStore.apiClient, "getStaffInfo").mockResolvedValue(
    StaffInfoFixture,
  );
});

afterEach(() => {
  presenter.dispose();
  vi.restoreAllMocks();
});

async function hydrateWithDeclined(declined: boolean) {
  vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue({
    ...SARDetailsFixture[sarId],
    defendantDeclinedToParticipate: declined,
  });
  await presenter.hydrate();
}

describe("orasData", () => {
  it("returns null before hydration", () => {
    expect(presenter.orasData).toBeNull();
  });

  it("returns ORAS fields from SARData after hydration", async () => {
    vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue({
      ...SARDetailsFixture[sarId],
      assessmentType: "ORAS_CST",
      assessmentScore: 10,
      criminalHistoryLevel: 3,
    });
    await presenter.hydrate();

    expect(presenter.orasData).toMatchObject({
      assessmentType: "ORAS_CST",
      assessmentScore: 10,
      criminalHistoryLevel: 3,
    });
  });
});

describe("saveORASData", () => {
  it("calls updateSARDetails with derived domain risk levels", async () => {
    vi.spyOn(sentencingStore.apiClient, "updateSARDetails").mockResolvedValue(
      undefined as never,
    );
    await presenter.hydrate();

    await presenter.saveORASData({
      ...ORAS_EMPTY_FORM,
      assessmentType: "ORAS_CST",
      assessmentDate: new Date("2025-01-01"),
      assessmentAdministeredBy: "Officer Smith",
      criminalHistoryLevel: 7, // official CST cutoffs: HIGH is 7-8
      substanceAbuseLevel: 2, // official CST cutoffs: LOW is 0-2 (MO-11748)
    });

    expect(presenter.SARData).toBeDefined();
    expect(sentencingStore.apiClient.updateSARDetails).toHaveBeenCalledWith(
      presenter.SARData?.id,
      expect.objectContaining({
        criminalHistoryRiskLevel: "HIGH",
        substanceAbuseRiskLevel: "LOW",
        familySocialSupportRiskLevel: null,
        ORASLastUpdatedAt: expect.any(Date),
      }),
    );
  });

  it("derives SRT Criminal History risk from items plus the age point", async () => {
    vi.spyOn(sentencingStore.apiClient, "updateSARDetails").mockResolvedValue(
      undefined as never,
    );
    await presenter.hydrate();

    // Official SRT cutoffs: MODERATE starts at 4, so 3 items + 1 age point
    // crosses into MODERATE while 3 items alone would be LOW
    await presenter.saveORASData({
      ...ORAS_EMPTY_FORM,
      assessmentType: "ORAS_SRT",
      assessmentDate: new Date("2025-01-01"),
      assessmentAdministeredBy: "Officer Smith",
      criminalHistoryLevel: 3,
      ageLevel: 1,
    });

    expect(sentencingStore.apiClient.updateSARDetails).toHaveBeenCalledWith(
      presenter.SARData?.id,
      expect.objectContaining({
        criminalHistoryLevel: 3,
        ageLevel: 1,
        criminalHistoryRiskLevel: "MODERATE",
      }),
    );
  });

  it("derives SRT Criminal History risk from items alone when the age point is 0", async () => {
    vi.spyOn(sentencingStore.apiClient, "updateSARDetails").mockResolvedValue(
      undefined as never,
    );
    await presenter.hydrate();

    await presenter.saveORASData({
      ...ORAS_EMPTY_FORM,
      assessmentType: "ORAS_SRT",
      assessmentDate: new Date("2025-01-01"),
      assessmentAdministeredBy: "Officer Smith",
      criminalHistoryLevel: 3,
      ageLevel: 0,
    });

    expect(sentencingStore.apiClient.updateSARDetails).toHaveBeenCalledWith(
      presenter.SARData?.id,
      expect.objectContaining({ criminalHistoryRiskLevel: "LOW" }),
    );
  });

  it.each([
    // 20 is Moderate on the ORAS-CST for both men and women.
    ["MALE", 20, "MODERATE"],
    ["FEMALE", 20, "MODERATE"],
    // 24 is High for men but Moderate for women, whose High starts at 29.
    ["MALE", 24, "HIGH"],
    ["FEMALE", 24, "MODERATE"],
    ["MALE", null, null],
  ] as const)(
    "sends a %s client's score of %s as risk level %s",
    async (gender, assessmentScore, assessmentRiskLevel) => {
      const sar = SARDetailsFixture[sarId];
      vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue({
        ...sar,
        client: sar.client && { ...sar.client, gender },
      });
      vi.spyOn(sentencingStore.apiClient, "updateSARDetails").mockResolvedValue(
        undefined as never,
      );
      await presenter.hydrate();

      await presenter.saveORASData({
        ...ORAS_EMPTY_FORM,
        assessmentType: "ORAS_CST",
        assessmentScore,
        assessmentDate: new Date("2025-01-01"),
        assessmentAdministeredBy: "Officer Smith",
      });

      expect(sentencingStore.apiClient.updateSARDetails).toHaveBeenCalledWith(
        presenter.SARData?.id,
        expect.objectContaining({ assessmentRiskLevel }),
      );
      expect(presenter.SARData?.assessmentRiskLevel).toEqual(
        assessmentRiskLevel,
      );
    },
  );

  it("reloads the insight when a new score changes the risk level", async () => {
    vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue({
      ...SARDetailsFixture[sarId],
      mostSevereOffenseName: "Burglary",
      assessmentType: "ORAS_CST",
      assessmentScore: 10,
      assessmentRiskLevel: "LOW",
      assessmentDate: new Date("2025-01-01"),
    });
    vi.spyOn(sentencingStore.apiClient, "getSARInsight").mockResolvedValue(
      null as never,
    );
    vi.spyOn(sentencingStore.apiClient, "updateSARDetails").mockResolvedValue(
      undefined as never,
    );
    await presenter.hydrate();
    expect(sentencingStore.apiClient.getSARInsight).toHaveBeenCalledTimes(1);

    // 20 is Moderate on the ORAS-CST.
    await presenter.saveORASData({
      ...ORAS_EMPTY_FORM,
      assessmentType: "ORAS_CST",
      assessmentScore: 20,
      assessmentDate: new Date("2025-01-01"),
      assessmentAdministeredBy: "Officer Smith",
    });

    // The reload happens after the save, so the server reads the new level.
    expect(
      vi.mocked(sentencingStore.apiClient.updateSARDetails).mock
        .invocationCallOrder[0],
    ).toBeLessThan(
      vi.mocked(sentencingStore.apiClient.getSARInsight).mock
        .invocationCallOrder[1],
    );
    expect(sentencingStore.apiClient.getSARInsight).toHaveBeenLastCalledWith(
      sarId,
    );
  });

  it("doesn't reload the insight when a new score keeps the risk level", async () => {
    vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue({
      ...SARDetailsFixture[sarId],
      mostSevereOffenseName: "Burglary",
      assessmentType: "ORAS_CST",
      assessmentScore: 10,
      assessmentRiskLevel: "LOW",
      assessmentDate: new Date("2025-01-01"),
    });
    vi.spyOn(sentencingStore.apiClient, "getSARInsight").mockResolvedValue(
      null as never,
    );
    vi.spyOn(sentencingStore.apiClient, "updateSARDetails").mockResolvedValue(
      undefined as never,
    );
    await presenter.hydrate();

    // 12 is still Low on the ORAS-CST.
    await presenter.saveORASData({
      ...ORAS_EMPTY_FORM,
      assessmentType: "ORAS_CST",
      assessmentScore: 12,
      assessmentDate: new Date("2025-01-01"),
      assessmentAdministeredBy: "Officer Smith",
    });

    expect(sentencingStore.apiClient.getSARInsight).toHaveBeenCalledTimes(1);
  });

  it("reloads the insight after saving a new most severe offense", async () => {
    // A completed SAR is locked, and a locked SAR's offense can't change.
    vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue({
      ...SARDetailsFixture[sarId],
      completionDate: null,
    });
    vi.spyOn(sentencingStore.apiClient, "getSARInsight").mockResolvedValue(
      null as never,
    );
    vi.spyOn(sentencingStore.apiClient, "updateSARDetails").mockResolvedValue(
      undefined as never,
    );
    await presenter.hydrate();
    expect(sentencingStore.apiClient.getSARInsight).toHaveBeenCalledTimes(1);

    await presenter.updateMostSevereOffenseName("Burglary");

    // The reload happens after the save, so the server reads the new offense.
    expect(sentencingStore.apiClient.getSARInsight).toHaveBeenCalledTimes(2);
    expect(
      vi.mocked(sentencingStore.apiClient.updateSARDetails).mock
        .invocationCallOrder[0],
    ).toBeLessThan(
      vi.mocked(sentencingStore.apiClient.getSARInsight).mock
        .invocationCallOrder[1],
    );
  });

  it("doesn't reload the insight when the most severe offense stays the same", async () => {
    vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue({
      ...SARDetailsFixture[sarId],
      completionDate: null,
      mostSevereOffenseName: "Burglary",
    });
    vi.spyOn(sentencingStore.apiClient, "getSARInsight").mockResolvedValue(
      null as never,
    );
    vi.spyOn(sentencingStore.apiClient, "updateSARDetails").mockResolvedValue(
      undefined as never,
    );
    await presenter.hydrate();

    await presenter.updateMostSevereOffenseName("Burglary");

    expect(sentencingStore.apiClient.getSARInsight).toHaveBeenCalledTimes(1);
  });

  it("updates SARData locally after saving", async () => {
    vi.spyOn(sentencingStore.apiClient, "updateSARDetails").mockResolvedValue(
      undefined as never,
    );
    await presenter.hydrate();

    await presenter.saveORASData({
      ...ORAS_EMPTY_FORM,
      assessmentType: "ORAS_CST",
      assessmentDate: new Date("2025-06-01"),
      assessmentAdministeredBy: "Officer Smith",
    });

    expect(presenter.SARData?.assessmentType).toBe("ORAS_CST");
    expect(presenter.SARData?.assessmentAdministeredBy).toBe("Officer Smith");
    expect(presenter.SARData?.ORASLastUpdatedAt).toBeInstanceOf(Date);
  });
});

describe("isAssigneesDistrictSupervisor", () => {
  const assignee = SARDetailsFixture[sarId].staff;

  it.each([
    [
      "is true for a supervisor of the assignee's district",
      {},
      assignee?.districtId,
      true,
    ],
    [
      "is false for a supervisor of another district",
      {},
      "OTHER-DISTRICT",
      false,
    ],
    ["is false for staff who supervise no district", {}, null, false],
    [
      "is false for the assignee",
      { pseudonymizedId: assignee?.pseudonymizedId },
      assignee?.districtId,
      false,
    ],
  ] as const)(
    "%s",
    async (_, staffOverrides, supervisedDistrictId, expected) => {
      await presenter.hydrate();
      runInAction(() => {
        sentencingStore.staffStore.staffInfo = {
          ...StaffInfoFixture,
          ...staffOverrides,
          supervisedDistrictId: supervisedDistrictId ?? null,
        };
      });

      expect(presenter.isAssigneesDistrictSupervisor).toBe(expected);
    },
  );
});

describe("signing", () => {
  const serverSignedAt = new Date("2026-03-01T15:00:00.000Z");

  beforeEach(() => {
    vi.spyOn(sentencingStore.apiClient, "signSAR").mockResolvedValue({
      signedAt: serverSignedAt,
    });
  });

  async function hydrateWithLockedAt(lockedAt: Date | null) {
    // A fresh copy, since signing mutates SARData in place.
    vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue({
      ...SARDetailsFixture[sarId],
      lockedAt,
    });
    await presenter.hydrate();
  }

  it.each([
    ["signOfficer", "Officer", "officerSignatureData"],
    ["signSupervisor", "Supervisor", "supervisorSignatureData"],
  ] as const)(
    "%s saves the signature on an unlocked report",
    async (method, role, signatureData) => {
      await hydrateWithLockedAt(null);
      expect(presenter.isLocked).toBe(false);

      await presenter[method]("Jane Doe", "Some Title");

      expect(sentencingStore.apiClient.signSAR).toHaveBeenCalledExactlyOnceWith(
        { id: sarId, role, signature: "Jane Doe", title: "Some Title" },
      );
      expect(presenter[signatureData]).toEqual({
        signature: "Jane Doe",
        title: "Some Title",
        lastSignedAt: serverSignedAt,
      });
    },
  );

  it.each([
    ["signOfficer", "officerSignatureData"],
    ["signSupervisor", "supervisorSignatureData"],
  ] as const)(
    "%s does nothing on a locked report",
    async (method, signatureData) => {
      await hydrateWithLockedAt(new Date("2026-02-01"));
      expect(presenter.isLocked).toBe(true);

      await presenter[method]("Jane Doe", "Some Title");

      expect(sentencingStore.apiClient.signSAR).not.toHaveBeenCalled();
      expect(presenter[signatureData].signature).toBeNull();
    },
  );
});

describe("locked report", () => {
  beforeEach(() => {
    vi.spyOn(sentencingStore.apiClient, "updateSARDetails").mockResolvedValue(
      undefined as never,
    );
  });

  async function hydrateWith(overrides: Partial<SAR>) {
    vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue({
      ...SARDetailsFixture[sarId],
      ...overrides,
    });
    await presenter.hydrate();
  }

  it("is locked by lockedAt even without a completion date", async () => {
    await hydrateWith({
      lockedAt: new Date("2026-10-21"),
      completionDate: null,
    });

    expect(presenter.isLocked).toBe(true);
  });

  it("is not locked by a completion date alone", async () => {
    await hydrateWith({
      lockedAt: null,
      completionDate: new Date("2026-10-21"),
    });

    expect(presenter.isLocked).toBe(false);
  });

  it("doesn't save the report type", async () => {
    await hydrateWith({ lockedAt: new Date("2026-10-21") });

    await presenter.updateReportType("PSR", null);

    expect(sentencingStore.apiClient.updateSARDetails).not.toHaveBeenCalled();
  });

  it("doesn't save ORAS data", async () => {
    await hydrateWith({ lockedAt: new Date("2026-10-21") });

    await presenter.saveORASData({
      ...ORAS_EMPTY_FORM,
      assessmentType: "ORAS_CST",
    });

    expect(sentencingStore.apiClient.updateSARDetails).not.toHaveBeenCalled();
  });
});

describe("defendant declined to participate", () => {
  describe("SARSections", () => {
    it("includes all sections when defendant has not declined", async () => {
      await hydrateWithDeclined(false);

      expect(presenter.SARSections).toContain(SARSection.KEY_CONSIDERATIONS);
      expect(presenter.SARSections).toContain(SARSection.DEFENDANTS_VERSION);
      expect(presenter.SARSections).toContain(SARSection.RECOMMENDATION);
    });

    it("excludes Key Considerations, Defendant's Version, and Recommendation when declined", async () => {
      await hydrateWithDeclined(true);

      expect(presenter.SARSections).not.toContain(
        SARSection.KEY_CONSIDERATIONS,
      );
      expect(presenter.SARSections).not.toContain(
        SARSection.DEFENDANTS_VERSION,
      );
      expect(presenter.SARSections).not.toContain(SARSection.RECOMMENDATION);
    });

    it("still includes Case Information, Victim Impact, Offender Assessment, Prior Treatment History, and Summary when declined", async () => {
      await hydrateWithDeclined(true);

      expect(presenter.SARSections).toContain(SARSection.CASE_INFORMATION);
      expect(presenter.SARSections).toContain(SARSection.VICTIM_IMPACT);
      expect(presenter.SARSections).toContain(SARSection.OFFENDER_ASSESSMENT);
      expect(presenter.SARSections).toContain(
        SARSection.PRIOR_TREATMENT_HISTORY,
      );
      expect(presenter.SARSections).toContain(SARSection.SUMMARY);
    });
  });

  describe("Recommendation visibility", () => {
    it("hides Recommendation on the Summary page but keeps it in the report when declined", async () => {
      await hydrateWithDeclined(true);

      expect(presenter.shouldShowInSummary(SARSection.RECOMMENDATION)).toBe(
        false,
      );
      expect(presenter.shouldShowInReport(SARSection.RECOMMENDATION)).toBe(
        true,
      );
    });

    it("shows Recommendation on the Summary page and in the report when not declined", async () => {
      await hydrateWithDeclined(false);

      expect(presenter.shouldShowInSummary(SARSection.RECOMMENDATION)).toBe(
        true,
      );
      expect(presenter.shouldShowInReport(SARSection.RECOMMENDATION)).toBe(
        true,
      );
    });
  });

  describe("hasOrasAssessment", () => {
    it("returns false when declined even if assessmentDate is set", async () => {
      vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue({
        ...SARDetailsFixture[sarId],
        defendantDeclinedToParticipate: true,
        assessmentDate: new Date("2025-01-01"),
      });
      await presenter.hydrate();

      expect(presenter.hasOrasAssessment).toBe(false);
    });

    it("returns true when not declined and assessmentDate is set", async () => {
      vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue({
        ...SARDetailsFixture[sarId],
        defendantDeclinedToParticipate: false,
        assessmentDate: new Date("2025-01-01"),
      });
      await presenter.hydrate();

      expect(presenter.hasOrasAssessment).toBe(true);
    });
  });

  describe("sectionStatuses", () => {
    it("marks Key Considerations, Defendant's Version, and Recommendation as complete when declined", async () => {
      await hydrateWithDeclined(true);

      expect(presenter.sectionStatuses[SARSection.KEY_CONSIDERATIONS]).toBe(
        "complete",
      );
      expect(presenter.sectionStatuses[SARSection.DEFENDANTS_VERSION]).toBe(
        "complete",
      );
      expect(presenter.sectionStatuses[SARSection.RECOMMENDATION]).toBe(
        "complete",
      );
    });

    it("marks Prior Treatment History as complete when declined (regardless of summary content)", async () => {
      vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue({
        ...SARDetailsFixture[sarId],
        defendantDeclinedToParticipate: true,
        priorTreatmentHistorySummary: null,
      });
      await presenter.hydrate();

      expect(
        presenter.sectionStatuses[SARSection.PRIOR_TREATMENT_HISTORY],
      ).toBe("complete");
    });

    it("Prior Treatment History status reflects content when not declined", async () => {
      vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue({
        ...SARDetailsFixture[sarId],
        defendantDeclinedToParticipate: false,
        priorTreatmentHistorySummary: null,
      });
      await presenter.hydrate();

      expect(
        presenter.sectionStatuses[SARSection.PRIOR_TREATMENT_HISTORY],
      ).toBe("empty");
    });
  });

  describe("overallProgress", () => {
    it("excludes declined sections from the total field count", async () => {
      await hydrateWithDeclined(false);
      const progressNotDeclined = presenter.overallProgress;

      runInAction(() => {
        if (presenter.SARData) {
          presenter.SARData.defendantDeclinedToParticipate = true;
        }
      });
      const progressDeclined = presenter.overallProgress;

      // Declining removes Key Considerations, Defendant's Version, Recommendation,
      // and Prior Treatment History from the total, so the denominator shrinks —
      // the same amount of completed fields results in a higher percentage.
      expect(progressDeclined).toBeGreaterThanOrEqual(progressNotDeclined);
    });
  });

  describe("employmentHistories", () => {
    const manualRecord = {
      id: "emp-1",
      createdAt: new Date("2025-01-01"),
      employerName: "Acme Corp",
      startDate: null,
      endDate: null,
      verifiedByReportAuthor: null,
      importedFromDOC: false,
    };
    const importedRecord = {
      id: "emp-2",
      createdAt: new Date("2025-01-01"),
      employerName: "DOC Employer",
      startDate: null,
      endDate: null,
      verifiedByReportAuthor: null,
      importedFromDOC: true,
    };

    beforeEach(() => {
      vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue({
        ...SARDetailsFixture[sarId],
        employmentHistories: [manualRecord, importedRecord],
      });
    });

    it("filters out importedFromDOC records when variant is off", async () => {
      await presenter.hydrate();
      expect(presenter.employmentHistories).toEqual([manualRecord]);
    });

    it("returns all records including importedFromDOC when variant is on", async () => {
      // Mutate the mock userStore before any computed access so MobX evaluates
      // the non-observable activeFeatureVariants with the updated value.
      sentencingStore.rootStore.userStore.activeFeatureVariants = {
        SARImportEmploymentRecords: {},
      };
      await presenter.hydrate();
      expect(presenter.employmentHistories).toEqual([
        manualRecord,
        importedRecord,
      ]);
    });

    it("sorts manual and imported records by start date, most recent first", async () => {
      const olderImportedRecord = {
        ...importedRecord,
        id: "emp-3",
        startDate: new Date("2018-01-01"),
      };
      const recentManualRecord = {
        ...manualRecord,
        id: "emp-4",
        startDate: new Date("2024-01-01"),
      };
      sentencingStore.rootStore.userStore.activeFeatureVariants = {
        SARImportEmploymentRecords: {},
      };
      vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue({
        ...SARDetailsFixture[sarId],
        employmentHistories: [
          olderImportedRecord,
          manualRecord,
          recentManualRecord,
        ],
      });

      await presenter.hydrate();

      expect(presenter.employmentHistories.map((h) => h.id)).toEqual([
        "emp-4", // 2024, manual
        "emp-3", // 2018, imported
        "emp-1", // no start date, manual
      ]);
    });
  });
});

describe("initialSection", () => {
  async function hydrateWith(overrides: Partial<SAR>) {
    vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue({
      ...SARDetailsFixture[sarId],
      completionDate: null,
      ...overrides,
    });
    await presenter.hydrate();
  }

  it("opens a complete report on Summary", async () => {
    await hydrateWith({ status: "Complete" });

    expect(presenter.initialSection).toBe(SARSection.SUMMARY);
  });

  it("opens an archived complete report on Case Information", async () => {
    await hydrateWith({
      status: "Complete",
      completionDate: new Date("2026-01-15"),
    });

    expect(presenter.initialSection).toBe(SARSection.CASE_INFORMATION);
  });

  it("opens an in-progress report on Case Information", async () => {
    await hydrateWith({ status: "InProgress" });

    expect(presenter.initialSection).toBe(SARSection.CASE_INFORMATION);
  });

  it("opens an in-progress Victim Impact only report on Victim Impact", async () => {
    await hydrateWith({
      status: "InProgress",
      reportType: "PSR",
      isVictimImpactOnly: true,
    });

    expect(presenter.initialSection).toBe(SARSection.VICTIM_IMPACT);
  });

  it("opens a complete Victim Impact only report on Summary", async () => {
    await hydrateWith({
      status: "Complete",
      reportType: "PSR",
      isVictimImpactOnly: true,
    });

    expect(presenter.initialSection).toBe(SARSection.SUMMARY);
  });
});

describe("saving a report that locked after the page loaded", () => {
  const lockDate = new Date("2026-11-18");

  function trpcError(code: string) {
    return TRPCClientError.from({
      error: { code: -32000, message: "Rejected", data: { code } },
    });
  }

  const lockedError = () => trpcError("CONFLICT");

  beforeEach(async () => {
    vi.mocked(toast).mockClear();
    vi.mocked(sentencingStore.apiClient.getSARDetails)
      .mockResolvedValueOnce({
        ...SARDetailsFixture[sarId],
        completionDate: null,
        lockedAt: null,
      })
      .mockResolvedValue({
        ...SARDetailsFixture[sarId],
        completionDate: lockDate,
        lockedAt: lockDate,
      });
    await presenter.hydrate();
    expect(presenter.isLocked).toBe(false);
  });

  it("reloads the report, locks it, and tells the user", async () => {
    vi.spyOn(sentencingStore.apiClient, "updateSARDetails").mockRejectedValue(
      lockedError(),
    );

    await presenter.updateDefendantStatement("Unsaved text");

    expect(sentencingStore.apiClient.getSARDetails).toHaveBeenCalledTimes(2);
    expect(presenter.isLocked).toBe(true);
    expect(presenter.SARData?.defendantStatement).toBeNull();
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ id: SAR_LOCKED_TOAST_ID }),
    );
  });

  it("reloads a report that locked while a signature was saving", async () => {
    vi.spyOn(sentencingStore.apiClient, "signSAR").mockRejectedValue(
      lockedError(),
    );

    await expect(
      presenter.signOfficer("Jane Doe", "Some Title"),
    ).resolves.toBeUndefined();

    expect(sentencingStore.apiClient.getSARDetails).toHaveBeenCalledTimes(2);
    expect(presenter.isLocked).toBe(true);
    expect(presenter.officerSignatureData.signature).toBeNull();
    expect(toast).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ id: SAR_LOCKED_TOAST_ID }),
    );
  });

  it("stops sending saves once the reloaded report is locked", async () => {
    vi.spyOn(sentencingStore.apiClient, "updateSARDetails").mockRejectedValue(
      lockedError(),
    );

    await presenter.updateDefendantStatement("First edit");
    await presenter.updateDefendantStatement("Second edit");

    expect(sentencingStore.apiClient.updateSARDetails).toHaveBeenCalledTimes(1);
  });

  it("gives every save rejected in a burst the same toast id", async () => {
    vi.spyOn(sentencingStore.apiClient, "updateSARDetails").mockRejectedValue(
      lockedError(),
    );

    await Promise.all([
      presenter.updateDefendantStatement("First edit"),
      presenter.updateVictimImpactStatement("Second edit"),
    ]);

    expect(toast).toHaveBeenCalledTimes(2);
    for (const [, options] of vi.mocked(toast).mock.calls) {
      expect(options).toMatchObject({ id: SAR_LOCKED_TOAST_ID });
    }
  });

  it("rethrows any other error so the caller rolls back", async () => {
    vi.spyOn(sentencingStore.apiClient, "signSAR").mockRejectedValue(
      trpcError("INTERNAL_SERVER_ERROR"),
    );

    await expect(
      presenter.signOfficer("Jane Doe", "Some Title"),
    ).rejects.toBeInstanceOf(TRPCClientError);

    expect(presenter.officerSignatureData.signature).toBeNull();
    expect(sentencingStore.apiClient.getSARDetails).toHaveBeenCalledTimes(1);
    expect(toast).not.toHaveBeenCalled();
  });

  // Each entry names the APIClient method a history edit calls and runs that
  // edit through its presenter
  const historyEdits: [
    Exclude<keyof SentencingStore["apiClient"], "sentencingStore">,
    () => Promise<unknown>,
  ][] = [
    [
      "createEmploymentHistory",
      () =>
        presenter.offenderAssessment.createEmploymentHistory({
          employerName: "Synthetic Employer",
        } as Parameters<
          typeof presenter.offenderAssessment.createEmploymentHistory
        >[0]),
    ],
    [
      "updateEmploymentHistory",
      () => presenter.offenderAssessment.updateEmploymentHistory("history", {}),
    ],
    [
      "deleteEmploymentHistory",
      () => presenter.offenderAssessment.deleteEmploymentHistory("history"),
    ],
    [
      "createDrugHistory",
      () =>
        presenter.offenderAssessment.createDrugHistory(
          {} as Parameters<
            typeof presenter.offenderAssessment.createDrugHistory
          >[0],
        ),
    ],
    [
      "updateDrugHistory",
      () => presenter.offenderAssessment.updateDrugHistory("history", {}),
    ],
    [
      "deleteDrugHistory",
      () => presenter.offenderAssessment.deleteDrugHistory("history"),
    ],
    [
      "createPriorTreatmentHistory",
      () =>
        presenter.priorTreatmentHistory.createPriorTreatmentHistory(
          {} as Parameters<
            typeof presenter.priorTreatmentHistory.createPriorTreatmentHistory
          >[0],
        ),
    ],
    [
      "updatePriorTreatmentHistory",
      () =>
        presenter.priorTreatmentHistory.updatePriorTreatmentHistory(
          "history",
          {},
        ),
    ],
    [
      "deletePriorTreatmentHistory",
      () =>
        presenter.priorTreatmentHistory.deletePriorTreatmentHistory("history"),
    ],
  ];

  it.each(historyEdits)(
    "reloads the report and tells the user when %s is rejected",
    async (method, edit) => {
      vi.spyOn(sentencingStore.apiClient, method).mockRejectedValue(
        lockedError(),
      );
      const reloaded = {
        ...SARDetailsFixture[sarId],
        completionDate: lockDate,
        lockedAt: lockDate,
      };

      await edit();

      expect(sentencingStore.apiClient.getSARDetails).toHaveBeenCalledTimes(2);
      expect(presenter.isLocked).toBe(true);
      expect(presenter.SARData?.employmentHistories).toEqual(
        reloaded.employmentHistories,
      );
      expect(presenter.SARData?.drugHistories).toEqual(reloaded.drugHistories);
      expect(presenter.SARData?.priorTreatmentHistories).toEqual(
        reloaded.priorTreatmentHistories,
      );
      expect(toast).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ id: SAR_LOCKED_TOAST_ID }),
      );
    },
  );

  it("reports that a delete rejected by the lock deleted nothing", async () => {
    vi.spyOn(
      sentencingStore.apiClient,
      "deleteEmploymentHistory",
    ).mockRejectedValue(lockedError());

    await expect(
      presenter.offenderAssessment.deleteEmploymentHistory("history"),
    ).resolves.toBe(false);
  });

  it("rethrows any other history error so the modal shows it", async () => {
    vi.spyOn(
      sentencingStore.apiClient,
      "deleteEmploymentHistory",
    ).mockRejectedValue(trpcError("INTERNAL_SERVER_ERROR"));

    await expect(
      presenter.offenderAssessment.deleteEmploymentHistory("history"),
    ).rejects.toBeInstanceOf(TRPCClientError);

    expect(sentencingStore.apiClient.getSARDetails).toHaveBeenCalledTimes(1);
    expect(toast).not.toHaveBeenCalled();
  });

  it("rethrows a PRECONDITION_FAILED error that isn't the lock", async () => {
    vi.spyOn(sentencingStore.apiClient, "updateSARDetails").mockRejectedValue(
      trpcError("PRECONDITION_FAILED"),
    );

    await expect(
      presenter.updateDefendantStatement("Unsaved text"),
    ).rejects.toBeInstanceOf(TRPCClientError);

    expect(presenter.isLocked).toBe(false);
    expect(sentencingStore.apiClient.getSARDetails).toHaveBeenCalledTimes(1);
    expect(toast).not.toHaveBeenCalled();
  });
});

describe("insightDataAsOf", () => {
  it("is the response's dataAsOf even when there's no insight", async () => {
    const dataAsOf = new Date("2026-10-13T15:00:00.000Z");
    vi.spyOn(sentencingStore.apiClient, "getSARInsight").mockResolvedValue({
      insight: undefined,
      dataAsOf,
    });

    await presenter.hydrate();

    await vi.waitFor(() => expect(presenter.insightDataAsOf).toEqual(dataAsOf));
    expect(presenter.insight).toBeUndefined();
  });

  it("is cleared when reloading the insight fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(sentencingStore.apiClient, "getSARInsight").mockResolvedValue({
      insight: undefined,
      dataAsOf: new Date("2026-10-13T15:00:00.000Z"),
    });
    await presenter.hydrate();
    await vi.waitFor(() => expect(presenter.insightDataAsOf).toBeDefined());

    vi.mocked(sentencingStore.apiClient.getSARInsight).mockRejectedValue(
      new Error("request failed"),
    );
    await presenter.loadInsight();

    expect(presenter.insightDataAsOf).toBeUndefined();
  });
});

describe("insightDataDateText", () => {
  const dataAsOf = new Date("2026-10-13T15:00:00.000Z");

  beforeEach(() => {
    vi.spyOn(sentencingStore.apiClient, "getSARInsight").mockResolvedValue({
      insight: undefined,
      dataAsOf,
    });
  });

  it("shows the date when there's an ORAS assessment", async () => {
    vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue({
      ...SARDetailsFixture[sarId],
      assessmentType: "ORAS_CST",
      assessmentDate: new Date("2025-01-01"),
    });
    await presenter.hydrate();

    await vi.waitFor(() =>
      expect(presenter.insightDataDateText).toBe(
        "Insights reflect data from 10/13/2026",
      ),
    );
  });

  it("is undefined without an ORAS assessment, even with a date", async () => {
    vi.spyOn(sentencingStore.apiClient, "getSARDetails").mockResolvedValue({
      ...SARDetailsFixture[sarId],
      assessmentType: null,
      assessmentDate: null,
    });
    await presenter.hydrate();

    await vi.waitFor(() => expect(presenter.insightDataAsOf).toEqual(dataAsOf));
    expect(presenter.insightDataDateText).toBeUndefined();
  });
});
