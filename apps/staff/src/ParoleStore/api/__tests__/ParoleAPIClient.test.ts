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

import { addDays, startOfToday, subDays } from "date-fns";
import { z } from "zod";

import {
  PAROLE_UNKNOWN_DATE,
  PAROLE_UNKNOWN_TEXT,
  paroleBoardClientProfileRecordSchema,
  paroleBoardClientProfileSchema,
  RawWorkflowsResidentRecord,
  WorkflowsResidentRecord,
  workflowsResidentRecordSchema,
} from "~datatypes";

import { RootStore } from "../../../RootStore";
import { formatDateToISO } from "../../../utils";
import { ParoleStore } from "../../ParoleStore";
import { ParoleAPIClient } from "../ParoleAPIClient";
import { ParoleCaseNotFoundError } from "../ParoleCaseNotFoundError";

function buildUsIdResident(
  raw: Partial<RawWorkflowsResidentRecord> = {},
): WorkflowsResidentRecord {
  return workflowsResidentRecordSchema.parse({
    recordId: "us_id_res999",
    personName: { givenNames: "Test", surname: "Resident" },
    personExternalId: "RES999",
    displayId: "dRES999",
    pseudonymizedId: "anonres999",
    stateCode: "US_ID",
    facilityId: "FACILITY1",
    allEligibleOpportunities: [],
    metadata: { stateCode: "US_ID", crcFacilities: [] },
    ...raw,
  });
}

function buildUsCoResident(
  raw: Partial<RawWorkflowsResidentRecord> = {},
): WorkflowsResidentRecord {
  return workflowsResidentRecordSchema.parse({
    recordId: "us_co_res999",
    personName: { givenNames: "Test", surname: "Resident" },
    personExternalId: "RES999",
    displayId: "dRES999",
    pseudonymizedId: "anonres999",
    stateCode: "US_CO",
    facilityId: "FACILITY1",
    allEligibleOpportunities: [],
    metadata: {
      stateCode: "US_CO",
      incarcerationStartDate: null,
      cohortLabel: "STANDARD",
    },
    ...raw,
  });
}

/**
 * Stubs every Parole Board client profile fetch to return this one profile,
 * belonging to the anonres999 resident the builders above create.
 */
function stubProfile(
  rootStore: RootStore,
  raw: z.input<typeof paroleBoardClientProfileSchema>,
) {
  const profile = paroleBoardClientProfileRecordSchema.parse({
    stateCode: rootStore.tenantStore.currentTenantId,
    pseudonymizedId: "anonres999",
    ...raw,
  });
  vi.spyOn(
    rootStore.firestoreStore,
    "getParoleBoardClientProfile",
  ).mockResolvedValue(profile);
  vi.spyOn(
    rootStore.firestoreStore,
    "getParoleBoardClientProfilesForState",
  ).mockResolvedValue([profile]);
  vi.spyOn(
    rootStore.firestoreStore,
    "getParoleBoardClientProfilesByRecordIds",
  ).mockResolvedValue([profile]);
}

describe("ParoleAPIClient", () => {
  let rootStore: RootStore;
  let client: ParoleAPIClient;

  beforeEach(() => {
    rootStore = new RootStore();
    rootStore.tenantStore.currentTenantId = "US_ID";
    client = new ParoleAPIClient(new ParoleStore(rootStore));
    vi.spyOn(
      rootStore.firestoreStore,
      "getParoleBoardClientProfile",
    ).mockResolvedValue(undefined);
    vi.spyOn(
      rootStore.firestoreStore,
      "getParoleBoardClientProfilesForState",
    ).mockResolvedValue([]);
    vi.spyOn(
      rootStore.firestoreStore,
      "getParoleBoardClientProfilesByRecordIds",
    ).mockResolvedValue([]);
  });

  describe("hearings", () => {
    it("throws for an unsupported tenant", async () => {
      rootStore.tenantStore.currentTenantId = "US_TN";

      await expect(client.hearings()).rejects.toThrow(
        /ParoleAPIClient\.hearings has no real data source for tenant \[US_TN\]/,
      );
    });

    it("scopes the US_CO query server-side to its docket window", async () => {
      rootStore.tenantStore.currentTenantId = "US_CO";
      const spy = vi
        .spyOn(rootStore.firestoreStore, "getResidentsForState")
        .mockResolvedValue([]);

      await client.hearings();

      // US_CO's docketConfig: windowDaysBefore 31, windowDaysAfter 14.
      expect(spy).toHaveBeenCalledWith("US_CO", {
        field: "metadata.docketHearingDate",
        startDateInclusive: formatDateToISO(subDays(startOfToday(), 31)),
        endDateInclusive: formatDateToISO(addDays(startOfToday(), 14)),
      });
    });

    it("scopes the US_ID query server-side to its docket window", async () => {
      rootStore.tenantStore.currentTenantId = "US_ID";
      const spy = vi
        .spyOn(rootStore.firestoreStore, "getResidentsForState")
        .mockResolvedValue([]);

      await client.hearings();

      // US_ID's docketConfig: windowDaysBefore 0, windowDaysAfter 120.
      expect(spy).toHaveBeenCalledWith("US_ID", {
        field: "metadata.docketHearingDate",
        startDateInclusive: formatDateToISO(startOfToday()),
        endDateInclusive: formatDateToISO(addDays(startOfToday(), 120)),
      });
    });

    it("fetches US_CO profiles only for the residents in its docket window", async () => {
      rootStore.tenantStore.currentTenantId = "US_CO";
      vi.spyOn(
        rootStore.firestoreStore,
        "getResidentsForState",
      ).mockResolvedValue([buildUsCoResident()]);

      await client.hearings();

      expect(
        rootStore.firestoreStore.getParoleBoardClientProfilesByRecordIds,
      ).toHaveBeenCalledWith(["us_co_res999"], "US_CO");
      expect(
        rootStore.firestoreStore.getParoleBoardClientProfilesForState,
      ).not.toHaveBeenCalled();
    });

    it("fetches US_ID profiles only for the residents in its docket window", async () => {
      vi.spyOn(
        rootStore.firestoreStore,
        "getResidentsForState",
      ).mockResolvedValue([buildUsIdResident()]);

      await client.hearings();

      expect(
        rootStore.firestoreStore.getParoleBoardClientProfilesByRecordIds,
      ).toHaveBeenCalledWith(["us_id_res999"], "US_ID");
      expect(
        rootStore.firestoreStore.getParoleBoardClientProfilesForState,
      ).not.toHaveBeenCalled();
    });

    it("does not apply another resident's profile", async () => {
      vi.spyOn(
        rootStore.firestoreStore,
        "getResidentsForState",
      ).mockResolvedValue([
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
            docketHearingDate: "2026-06-01",
          },
        }),
      ]);
      vi.spyOn(
        rootStore.firestoreStore,
        "getParoleBoardClientProfilesByRecordIds",
      ).mockResolvedValue([
        paroleBoardClientProfileRecordSchema.parse({
          stateCode: "US_ID",
          pseudonymizedId: "anonres111",
          demographics: {},
          paroleHearings: [
            {
              hearingStatus: "SCHEDULED",
              hearingDate: "2026-06-01",
              hearingType: "Someone else's",
            },
          ],
        }),
      ]);

      const [hearing] = await client.hearings();

      expect(hearing.hearingType).toBe("Not yet available");
    });

    it("fails when the profile read is denied, rather than showing a docket without profiles", async () => {
      vi.spyOn(
        rootStore.firestoreStore,
        "getResidentsForState",
      ).mockResolvedValue([buildUsIdResident()]);
      vi.spyOn(
        rootStore.firestoreStore,
        "getParoleBoardClientProfilesByRecordIds",
      ).mockRejectedValue(new Error("Missing or insufficient permissions."));

      await expect(client.hearings()).rejects.toThrow(
        "Missing or insufficient permissions.",
      );
    });

    it("excludes a US_CO resident with no docketHearingDate", async () => {
      rootStore.tenantStore.currentTenantId = "US_CO";
      vi.spyOn(
        rootStore.firestoreStore,
        "getResidentsForState",
      ).mockResolvedValue([buildUsCoResident()]);

      await expect(client.hearings()).resolves.toEqual([]);
    });

    it("builds a US_CO docket row from parole_hearings", async () => {
      rootStore.tenantStore.currentTenantId = "US_CO";
      vi.spyOn(
        rootStore.firestoreStore,
        "getResidentsForState",
      ).mockResolvedValue([
        buildUsCoResident({
          metadata: {
            stateCode: "US_CO",
            incarcerationStartDate: null,
            cohortLabel: "STANDARD",
            docketHearingDate: "2026-11-02",
          },
        }),
      ]);
      stubProfile(rootStore, {
        demographics: {},
        paroleHearings: [
          {
            hearingStatus: "SCHEDULED",
            hearingDate: "2026-11-02",
            hearingType: "Parole Consideration",
          },
        ],
      });

      await expect(client.hearings()).resolves.toEqual([
        {
          pseudonymizedId: "anonres999",
          recordId: "us_co_res999",
          displayId: "dRES999",
          individualName: "Test Resident",
          hearingDate: "2026-11-02",
          // Read from the record, not the hardcoded US_ID assumption.
          hearingType: "Parole Consideration",
          facility: "FACILITY1",
        },
      ]);
    });

    it("takes hearingType from the soonest SCHEDULED hearing and ignores PREVIOUS ones", async () => {
      vi.spyOn(
        rootStore.firestoreStore,
        "getResidentsForState",
      ).mockResolvedValue([
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
            docketHearingDate: "2026-06-01",
          },
        }),
      ]);
      stubProfile(rootStore, {
        demographics: {},
        paroleHearings: [
          {
            hearingStatus: "SCHEDULED",
            hearingDate: "2027-01-15",
            hearingType: "Later",
          },
          {
            hearingStatus: "PREVIOUS",
            hearingDate: "2020-01-01",
            hearingType: "Past",
          },
          {
            hearingStatus: "SCHEDULED",
            hearingDate: "2026-06-01",
            hearingType: "Soonest",
          },
        ],
      });

      const [hearing] = await client.hearings();

      expect(hearing.hearingDate).toBe("2026-06-01");
      expect(hearing.hearingType).toBe("Soonest");
    });

    it("reads hearingDate from docketHearingDate, not the flat US_ID hearing dates", async () => {
      vi.spyOn(
        rootStore.firestoreStore,
        "getResidentsForState",
      ).mockResolvedValue([
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
            nextParoleHearingDate: "2026-05-01",
            initialParoleHearingDate: "2020-01-01",
            docketHearingDate: "2026-09-09",
          },
        }),
      ]);
      stubProfile(rootStore, {
        demographics: {},
        paroleHearings: [
          {
            hearingStatus: "SCHEDULED",
            hearingDate: "2026-09-09",
            hearingType: "From the struct",
          },
        ],
      });

      const [hearing] = await client.hearings();

      expect(hearing.hearingDate).toBe("2026-09-09");
      expect(hearing.hearingType).toBe("From the struct");
    });

    it("maps a resident with a hearing date to a ParoleHearing", async () => {
      vi.spyOn(
        rootStore.firestoreStore,
        "getResidentsForState",
      ).mockResolvedValue([
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
            docketHearingDate: "2026-05-01",
          },
        }),
      ]);

      await expect(client.hearings()).resolves.toEqual([
        {
          pseudonymizedId: "anonres999",
          recordId: "us_id_res999",
          displayId: "dRES999",
          individualName: "Resident, Test",
          hearingDate: "2026-05-01",
          // No scheduled hearing, so the date is a hearing due date.
          hearingDateIsPlaceholder: true,
          hearingType: "Not yet available",
          facility: "FACILITY1",
        },
      ]);
    });

    it("excludes residents with no hearing date at all", async () => {
      vi.spyOn(
        rootStore.firestoreStore,
        "getResidentsForState",
      ).mockResolvedValue([
        buildUsIdResident({
          metadata: { stateCode: "US_ID", crcFacilities: [] },
        }),
      ]);

      await expect(client.hearings()).resolves.toEqual([]);
    });

    it("falls back to a placeholder when the resident has no facilityId", async () => {
      vi.spyOn(
        rootStore.firestoreStore,
        "getResidentsForState",
      ).mockResolvedValue([
        buildUsIdResident({
          facilityId: null,
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
            docketHearingDate: "2026-05-01",
          },
        }),
      ]);

      const [hearing] = await client.hearings();

      expect(hearing.facility).toBe("Not yet available");
    });

    it("shows a US_ID name as Last, First Middle on both the docket and the case profile", async () => {
      const resident = buildUsIdResident({
        personName: {
          givenNames: "Test",
          middleNames: "Quinn",
          surname: "Resident",
        },
        metadata: {
          stateCode: "US_ID",
          crcFacilities: [],
          docketHearingDate: "2026-05-01",
        },
      });
      vi.spyOn(
        rootStore.firestoreStore,
        "getResidentsForState",
      ).mockResolvedValue([resident]);
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        resident,
      );

      const [hearing] = await client.hearings();
      const caseDetail = await client.caseDetail("anonres999");

      expect(hearing.individualName).toBe("Resident, Test Quinn");
      expect(caseDetail.name).toBe("Resident, Test Quinn");
    });
  });

  describe("caseDetail", () => {
    it("throws for an unsupported tenant", async () => {
      rootStore.tenantStore.currentTenantId = "US_TN";

      await expect(client.caseDetail("RES999")).rejects.toThrow(
        /ParoleAPIClient\.caseDetail has no real data source for tenant \[US_TN\]/,
      );
    });

    it("throws ParoleCaseNotFoundError, without the id, when no resident is found", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        undefined,
      );

      const error = await client.caseDetail("UNKNOWN_ID").catch((e) => e);

      expect(error).toBeInstanceOf(ParoleCaseNotFoundError);
      expect(error.message).not.toContain("UNKNOWN_ID");
    });

    it("fails when the profile read is denied", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident(),
      );
      vi.spyOn(
        rootStore.firestoreStore,
        "getParoleBoardClientProfile",
      ).mockRejectedValue(new Error("Missing or insufficient permissions."));

      await expect(client.caseDetail("anonres999")).rejects.toThrow(
        "Missing or insufficient permissions.",
      );
    });

    it("maps every field the resident record has real data for", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          gender: "MALE",
          custodyLevel: "MINIMUM",
          admissionDate: "2019-08-12",
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
            docketHearingDate: "2026-05-01",
            paroleEligibilityDate: "2026-01-01",
          },
        }),
      );

      const result = await client.caseDetail("RES999");

      expect(result).toMatchObject({
        pseudonymizedId: "anonres999",
        displayId: "dRES999",
        name: "Resident, Test",
        gender: "MALE",
        currentFacility: "FACILITY1",
        custodyLevel: "MINIMUM",
        hearingDate: "2026-05-01",
        sentenceStartDate: "2019-08-12",
        paroleEligibilityDate: "2026-01-01",
      });
    });

    it("sources dob from the parole_board_client_profile struct", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: { residentDob: "1986-07-27" },
      });

      const result = await client.caseDetail("RES999");

      expect(result.dob).toBe("1986-07-27");
    });

    it("sources dob from the same struct for US_CO", async () => {
      rootStore.tenantStore.currentTenantId = "US_CO";
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsCoResident({
          metadata: {
            stateCode: "US_CO",
            incarcerationStartDate: null,
            cohortLabel: "STANDARD",
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: { residentDob: "1974-02-05" },
      });

      const result = await client.caseDetail("RES999");

      expect(result.dob).toBe("1974-02-05");
    });

    it("falls back to UNKNOWN_DATE for dob when the struct has no residentDob", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, { demographics: {} });

      const result = await client.caseDetail("RES999");

      expect(result.dob).toBe("9999-12-01");
    });

    it("falls back to explicit placeholders for fields with no real data source", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          gender: undefined,
          custodyLevel: undefined,
          admissionDate: undefined,
          metadata: { stateCode: "US_ID", crcFacilities: [] },
        }),
      );

      const result = await client.caseDetail("RES999");

      expect(result).toEqual({
        pseudonymizedId: "anonres999",
        displayId: "dRES999",
        recordId: "us_id_res999",
        name: "Resident, Test",
        dob: "9999-12-01",
        gender: "Not yet available",
        currentFacility: "FACILITY1",
        custodyLevel: "Not yet available",
        caseManagerName: "Not yet available",
        hearingDate: undefined,
        hearingType: "Not yet available",
        sentenceStartDate: "9999-12-01",
        paroleEligibilityDate: "9999-12-01",
        mandatoryReleaseDate: "9999-12-01",
        parolePlan: { onFile: false, documents: [] },
        attachments: [],
        conductHistory: [],
        communitySupervisionPlan: [],
        docPrograms: [],
        edovoPrograms: [],
        caseNotes: [],
        hearingHistory: [],
        alerts: [],
        offenseHistory: {
          offenses: [
            {
              county: "Not yet available",
              docket: "Not yet available",
              conviction: "Not yet available",
              classFelony: "Not yet available",
              sentence: "Not yet available",
              dateOfOffense: "9999-12-01",
              convictionDate: "9999-12-01",
            },
          ],
          priorOffenses: [],
          priorConvictions: [],
          victimInvolved: false,
          victimAttendingHearing: false,
        },
        riskAssessments: [],
        riskAndNeedsFactors: [],
      });
    });

    it("falls back to [UNKNOWN_OFFENSE] when there are no current sentences", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        sentences: [{ isPrior: true, sentenceDocket: "CR-2010-001" }],
      });

      const result = await client.caseDetail("RES999");

      expect(result.offenseHistory.offenses).toEqual([
        {
          county: "Not yet available",
          docket: "Not yet available",
          conviction: "Not yet available",
          classFelony: "Not yet available",
          sentence: "Not yet available",
          dateOfOffense: "9999-12-01",
          convictionDate: "9999-12-01",
        },
      ]);
    });

    it("maps prior sentences into offenseHistory.priorOffenses, in order", async () => {
      rootStore.tenantStore.currentTenantId = "US_CO";
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsCoResident(),
      );
      stubProfile(rootStore, {
        demographics: {},
        sentences: [
          { isPrior: false, sentenceDocket: "2020CR000101" },
          {
            isPrior: true,
            sentenceConvictionCounty: "Denver",
            sentenceDocket: "2014CR000871",
            sentenceFelonyClass: "Felony Class 5",
            sentenceChargeName: "Menacing",
            sentenceOffenseDate: "2014-02-11",
            sentenceConvictionDate: "2014-08-20",
            sentenceLength: "3y 0m 0d",
            sentenceSummary: "Threatened a neighbor with a knife.",
          },
          { isPrior: true, sentenceDocket: "2009CR004410" },
        ],
      });

      const { offenseHistory } = await client.caseDetail("RES999");

      expect(offenseHistory.offenses.map((offense) => offense.docket)).toEqual([
        "2020CR000101",
      ]);
      expect(offenseHistory.priorOffenses).toEqual([
        expect.objectContaining({
          county: "Denver",
          docket: "2014CR000871",
          classFelony: "Felony Class 5",
          conviction: "Menacing",
          dateOfOffense: "2014-02-11",
          convictionDate: "2014-08-20",
          sentence: "3y 0m 0d",
          offenseNarrative: "Threatened a neighbor with a knife.",
        }),
        expect.objectContaining({
          docket: "2009CR004410",
          offenseNarrative: undefined,
        }),
      ]);
    });

    it("reads current sentences from activeSentences when the profile has no sentences", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        activeSentences: [{ sentenceDocket: "CR-2020-001" }],
      });

      const { offenseHistory } = await client.caseDetail("RES999");

      expect(offenseHistory.offenses.map((offense) => offense.docket)).toEqual([
        "CR-2020-001",
      ]);
      expect(offenseHistory.priorOffenses).toEqual([]);
    });

    it("maps sentences into offenseHistory.offenses", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        sentences: [
          {
            sentenceConvictionCounty: "Ada",
            sentenceDocket: "CR-2020-001",
            sentenceFelonyClass: "Felony Class 1",
            sentenceChargeName: "Burglary",
            sentenceStatute: "18-1401",
            sentenceOffenseDate: "2019-05-01",
            sentenceConvictionDate: "2019-11-01",
            sentenceLength: "5y 0m 0d",
            sentenceSummary: "Entered a closed business at night.",
            sentenceStartDate: "2019-11-01",
            sentenceParoleEligibilityDate: "2026-01-01",
            sentenceFullTermReleaseDate: "2029-01-01",
          },
          {
            sentenceDocket: "CR-2021-002",
            sentenceChargeName: "Grand Theft",
          },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(result.offenseHistory.offenses).toEqual([
        {
          county: "Ada",
          docket: "CR-2020-001",
          conviction: "Burglary",
          statute: "18-1401",
          classFelony: "Felony Class 1",
          sentence: "5y 0m 0d",
          dateOfOffense: "2019-05-01",
          convictionDate: "2019-11-01",
          offenseNarrative: "Entered a closed business at night.",
          sentenceStartDate: "2019-11-01",
          paroleEligibilityDate: "2026-01-01",
          fullTermDate: "2029-01-01",
        },
        {
          county: "Not yet available",
          docket: "CR-2021-002",
          conviction: "Grand Theft",
          statute: undefined,
          classFelony: "Not yet available",
          sentence: "Not yet available",
          dateOfOffense: "9999-12-01",
          convictionDate: "9999-12-01",
          offenseNarrative: undefined,
          sentenceStartDate: undefined,
          paroleEligibilityDate: undefined,
          fullTermDate: undefined,
        },
      ]);
    });

    it("treats a sentence's year-9999 fullTermDate/paroleEligibilityDate as absent", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        sentences: [
          {
            sentenceDocket: "CR-2020-001",
            sentenceParoleEligibilityDate: "9999-01-25",
            sentenceFullTermReleaseDate: "9999-01-25",
          },
        ],
      });

      const [offense] = (await client.caseDetail("RES999")).offenseHistory
        .offenses;

      expect(offense.paroleEligibilityDate).toBeUndefined();
      expect(offense.fullTermDate).toBeUndefined();
    });

    it("carries each sentence's out-of-state and determinate flags onto its offense", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        sentences: [
          {
            sentenceDocket: "CR-2020-001",
            sentenceIsOutOfState: true,
            sentenceIsDeterminate: true,
          },
          {
            sentenceDocket: "CR-2021-002",
            sentenceIsOutOfState: false,
            sentenceIsDeterminate: false,
          },
          // US_CO sends both flags as null.
          {
            sentenceDocket: "CR-2022-003",
            sentenceIsOutOfState: null,
            sentenceIsDeterminate: null,
          },
        ],
      });

      const offenses = (await client.caseDetail("RES999")).offenseHistory
        .offenses;

      expect(
        offenses.map(({ isOutOfState, isDeterminate }) => ({
          isOutOfState,
          isDeterminate,
        })),
      ).toEqual([
        { isOutOfState: true, isDeterminate: true },
        { isOutOfState: false, isDeterminate: false },
        { isOutOfState: undefined, isDeterminate: undefined },
      ]);
    });

    it("identifies each offense by its original sentence ID and carries its sentencing date", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        sentences: [
          // Atlas corrected this sentence, which gave it a new ID.
          {
            sentenceDocket: "CR-2020-001",
            sentenceExternalId: "300002",
            originalSentenceExternalId: "300001",
            sentenceImposedDate: "2020-03-04",
          },
          // An interstate compact sentence, which has no sentencing date.
          {
            sentenceDocket: "CR-2021-002",
            sentenceExternalId: "300010",
            originalSentenceExternalId: "300010",
            sentenceImposedDate: null,
          },
          // US_CO sends no original ID.
          {
            sentenceDocket: "CR-2022-003",
            originalSentenceExternalId: null,
          },
        ],
      });

      const offenses = (await client.caseDetail("RES999")).offenseHistory
        .offenses;

      expect(
        offenses.map(({ id, sentencingDate }) => ({ id, sentencingDate })),
      ).toEqual([
        { id: "300001", sentencingDate: "2020-03-04" },
        { id: "300010", sentencingDate: undefined },
        { id: undefined, sentencingDate: undefined },
      ]);
    });

    it("maps US_CO's mrdTent/pedTent/incarcerationStartDate", async () => {
      rootStore.tenantStore.currentTenantId = "US_CO";
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsCoResident({
          metadata: {
            stateCode: "US_CO",
            incarcerationStartDate: "2019-08-12",
            mrdTent: "2033-01-03",
            pedTent: "2027-01-03",
            cohortLabel: "STANDARD",
          },
        }),
      );

      const result = await client.caseDetail("RES999");

      expect(result).toMatchObject({
        sentenceStartDate: "2019-08-12",
        paroleEligibilityDate: "2027-01-03",
        mandatoryReleaseDate: "2033-01-03",
        // No docketHearingDate on this mock resident, so this stays unset --
        // see the "sources hearingDate from docketHearingDate" test below
        // for a US_CO resident that has one.
        hearingDate: undefined,
      });
    });

    it("sources hearingDate from docketHearingDate for both tenants", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
            docketHearingDate: "2026-11-02",
          },
        }),
      );

      const idResult = await client.caseDetail("RES999");
      expect(idResult.hearingDate).toBe("2026-11-02");

      rootStore.tenantStore.currentTenantId = "US_CO";
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsCoResident({
          metadata: {
            stateCode: "US_CO",
            incarcerationStartDate: null,
            cohortLabel: "STANDARD",
            docketHearingDate: "2026-11-02",
          },
        }),
      );

      const coResult = await client.caseDetail("RES999");
      expect(coResult.hearingDate).toBe("2026-11-02");
    });

    it("carries a US_CO placeholder hearing date's flag to the docket row and the case", async () => {
      rootStore.tenantStore.currentTenantId = "US_CO";
      const resident = buildUsCoResident({
        metadata: {
          stateCode: "US_CO",
          incarcerationStartDate: null,
          cohortLabel: "STANDARD",
          docketHearingDate: "2026-11-01",
        },
      });
      stubProfile(rootStore, {
        demographics: {},
        paroleHearings: [
          {
            hearingStatus: "SCHEDULED",
            hearingDate: "2026-11-01",
            hearingDateIsPlaceholder: true,
          },
        ],
      });
      vi.spyOn(
        rootStore.firestoreStore,
        "getResidentsForState",
      ).mockResolvedValue([resident]);
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        resident,
      );

      const [hearing] = await client.hearings();
      const caseDetail = await client.caseDetail("RES999");

      expect(hearing.hearingDateIsPlaceholder).toBe(true);
      expect(caseDetail.hearingDateIsPlaceholder).toBe(true);
    });

    it("marks a US_ID hearing due date as a placeholder, on the docket row and the case", async () => {
      const resident = buildUsIdResident({
        metadata: {
          stateCode: "US_ID",
          crcFacilities: [],
          docketHearingDate: "2026-11-01",
        },
      });
      // No scheduled hearing, so the docket date is a hearing due date.
      stubProfile(rootStore, { demographics: {} });
      vi.spyOn(
        rootStore.firestoreStore,
        "getResidentsForState",
      ).mockResolvedValue([resident]);
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        resident,
      );

      const [hearing] = await client.hearings();
      const caseDetail = await client.caseDetail("RES999");

      expect(hearing.hearingDateIsPlaceholder).toBe(true);
      expect(caseDetail.hearingDateIsPlaceholder).toBe(true);
    });

    it("doesn't mark a booked US_ID hearing as a placeholder", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
            docketHearingDate: "2026-11-02",
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        paroleHearings: [
          { hearingStatus: "SCHEDULED", hearingDate: "2026-11-02" },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(result.hearingDateIsPlaceholder).toBeFalsy();
    });

    it("sources hearingType from the same scheduled hearing as hearingDate", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
            docketHearingDate: "2026-11-02",
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        paroleHearings: [
          {
            hearingStatus: "PREVIOUS",
            hearingDate: "2024-01-01",
            hearingType: "Past",
          },
          {
            hearingStatus: "SCHEDULED",
            hearingDate: "2026-11-02",
            hearingType: "Parole Consideration",
          },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(result.hearingType).toBe("Parole Consideration");
      expect(result.hearingDate).toBe("2026-11-02");
    });

    it("falls back to a placeholder hearingType when the scheduled hearing has none", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        paroleHearings: [
          { hearingStatus: "SCHEDULED", hearingDate: "2026-11-02" },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(result.hearingType).toBe("Not yet available");
    });

    it("prefers demographics.facility over the resident record's facilityId", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          facilityId: "RAW_CODE_1",
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: { facility: "Idaho State Correctional Center" },
      });

      const result = await client.caseDetail("RES999");

      expect(result.currentFacility).toBe("Idaho State Correctional Center");
    });

    it("falls back to facilityId when demographics carries no facility", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          facilityId: "RAW_CODE_1",
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, { demographics: {} });

      const result = await client.caseDetail("RES999");

      expect(result.currentFacility).toBe("RAW_CODE_1");
    });

    it("sources caseManagerName from demographics.caseManager", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: { caseManager: "ANGELA PORTELA" },
      });

      const result = await client.caseDetail("RES999");

      expect(result.caseManagerName).toBe("ANGELA PORTELA");
    });

    it("prefers a sentence's parole eligibility/mandatory release dates over the flat fields, treating a placeholder-year sentence date as absent", async () => {
      rootStore.tenantStore.currentTenantId = "US_CO";
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsCoResident({
          metadata: {
            stateCode: "US_CO",
            incarcerationStartDate: null,
            mrdTent: "2033-01-03",
            pedTent: "2027-01-03",
            cohortLabel: "STANDARD",
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        sentences: [
          {
            sentenceParoleEligibilityDate: "2026-06-01",
            // A placeholder year, so it falls back to mrdTent.
            sentenceMandatoryReleaseDate: "2999-01-20",
          },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(result.paroleEligibilityDate).toBe("2026-06-01");
      expect(result.mandatoryReleaseDate).toBe("2033-01-03");
    });

    it.each([
      ["LIFE_WITHOUT_PAROLE", "WITHOUT_PAROLE"],
      ["LIFE_WITH_PAROLE", "WITH_PAROLE"],
      ["INDETERMINATE_LIFE_WITH_PAROLE", "WITH_PAROLE"],
      ["INTERSTATE_COMPACT", undefined],
    ] as const)(
      "shows no PED/MRD for a US_CO %s resident, even when the profile has dates",
      async (cohortLabel, lifeSentence) => {
        rootStore.tenantStore.currentTenantId = "US_CO";
        vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
          buildUsCoResident({
            metadata: {
              stateCode: "US_CO",
              incarcerationStartDate: null,
              pedTent: "2027-01-03",
              cohortLabel,
            },
          }),
        );
        stubProfile(rootStore, {
          demographics: {},
          sentences: [
            {
              sentenceParoleEligibilityDate: "2026-06-01",
              sentenceMandatoryReleaseDate: "2999-01-20",
            },
          ],
        });

        const result = await client.caseDetail("RES999");

        expect(result.paroleEligibilityDate).toBe(PAROLE_UNKNOWN_DATE);
        expect(result.mandatoryReleaseDate).toBe(PAROLE_UNKNOWN_DATE);
        expect(result.lifeSentence).toBe(lifeSentence);
      },
    );

    it("falls back to placeholders for a US_CO resident missing those dates", async () => {
      rootStore.tenantStore.currentTenantId = "US_CO";
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsCoResident(),
      );

      const result = await client.caseDetail("RES999");

      expect(result).toMatchObject({
        sentenceStartDate: "9999-12-01",
        paroleEligibilityDate: "9999-12-01",
        mandatoryReleaseDate: "9999-12-01",
        hearingDate: undefined,
      });
    });

    it("maps criminalHistory into priorConvictions, dropping an entry missing either field", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        criminalHistory: [
          { historyCharge: "Burglary", historyDate: "2015-01-01" },
          { historyCharge: "Trespassing" },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(result.offenseHistory.priorConvictions).toEqual([
        { charge: "Burglary", date: "2015-01-01" },
      ]);
    });

    it("maps violations into conductHistory", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        violations: [
          {
            violationCategory: "Class IIa",
            violationDate: "2026-08-13",
            violationType: "THREATS",
            violationDescription: "Threatened another resident",
            violationSanction: "SEGREGATN",
            violationFacility: "Facility A",
          },
          {
            violationCategory: "Class C",
            violationDate: "2026-09-02",
            violationType: "TOBACCO",
            violationDescription: "Found with tobacco",
            violationSanction: "LOST PRIVILEGES",
            violationFacility: "Facility A",
            violationIsPending: true,
          },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(result.conductHistory).toEqual([
        {
          date: "2026-08-13",
          facility: "Facility A",
          violation: "THREATS",
          description: "Threatened another resident",
          severity: "Class IIa",
          disposition: "SEGREGATN",
          isPending: false,
        },
        {
          date: "2026-09-02",
          facility: "Facility A",
          violation: "TOBACCO",
          description: "Found with tobacco",
          severity: "Class C",
          disposition: "LOST PRIVILEGES",
          isPending: true,
        },
      ]);
    });

    it("maps programs into docPrograms, translating US_ID and US_CO's different status values", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        programs: [
          {
            // Already the normalized enum value for US_ID -- passes through untranslated.
            programName: "Anger Management",
            programStatus: "IN_PROGRESS",
            programCategory: "Treatment",
            programNeed: "Antisocial Thinking",
          },
          {
            // US_CO's own free-form status, translated by this client.
            programName: "Offender Led Program",
            programStatus: "Transferred to another Facility",
          },
          {
            // Unrecognized status -- dropped rather than guessed.
            programName: "Mystery Program",
            programStatus: "Some New Status",
          },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(result.docPrograms).toEqual([
        {
          name: "Anger Management",
          completionDate: null,
          type: "Treatment",
          criminogenicNeed: "Antisocial Thinking",
          status: "IN_PROGRESS",
        },
        {
          name: "Offender Led Program",
          completionDate: null,
          type: "Not yet available",
          criminogenicNeed: "Not yet available",
          status: "IN_PROGRESS",
        },
      ]);
    });

    it("derives enrollmentType from the required and requested flags, with a requirement winning over a request", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        programs: [
          {
            programName: "Required Only",
            programStatus: "IN_PROGRESS",
            programIsRequiredForRelease: true,
            programIsRequestedByResident: false,
          },
          {
            programName: "Requested Only",
            programStatus: "IN_PROGRESS",
            programIsRequiredForRelease: false,
            programIsRequestedByResident: true,
          },
          {
            programName: "Required And Requested",
            programStatus: "IN_PROGRESS",
            programIsRequiredForRelease: true,
            programIsRequestedByResident: true,
          },
          {
            programName: "Neither Flag True",
            programStatus: "IN_PROGRESS",
            programIsRequiredForRelease: false,
            programIsRequestedByResident: false,
          },
          {
            programName: "Flags Unset",
            programStatus: "IN_PROGRESS",
            programIsRequiredForRelease: null,
            programIsRequestedByResident: null,
          },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(
        result.docPrograms.map(({ name, enrollmentType }) => [
          name,
          enrollmentType,
        ]),
      ).toEqual([
        ["Required Only", "ASSIGNED"],
        ["Requested Only", "VOLUNTARY"],
        ["Required And Requested", "ASSIGNED"],
        ["Neither Flag True", undefined],
        ["Flags Unset", undefined],
      ]);
    });

    it("carries each program's enrollment ID and raw status", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        programs: [
          {
            programName: "Anger Management",
            programStatus: "DISCHARGED_UNSUCCESSFUL",
            programExternalId: "500101",
            programStatusRawText: "REMOVED: DISCIPLINARY",
          },
          {
            programName: "Welding",
            programStatus: "PENDING",
            programExternalId: "500102",
            programStatusRawText: "WAITLISTED",
          },
          // US_CO sends neither.
          {
            programName: "Offender Led Program",
            programStatus: "Transferred to another Facility",
            programExternalId: null,
            programStatusRawText: null,
          },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(
        result.docPrograms.map(({ name, externalId, statusRawText }) => ({
          name,
          externalId,
          statusRawText,
        })),
      ).toEqual([
        {
          name: "Anger Management",
          externalId: "500101",
          statusRawText: "REMOVED: DISCIPLINARY",
        },
        {
          name: "Welding",
          externalId: "500102",
          statusRawText: "WAITLISTED",
        },
        {
          name: "Offender Led Program",
          externalId: undefined,
          statusRawText: undefined,
        },
      ]);
    });

    it("carries whether each program is required before release, and leaves it unset when the profile doesn't say", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        programs: [
          {
            programName: "Anger Management",
            programStatus: "IN_PROGRESS",
            programIsRequiredForRelease: true,
          },
          {
            programName: "Welding",
            programStatus: "PENDING",
            programIsRequiredForRelease: false,
          },
          {
            programName: "GED Preparation",
            programStatus: "PENDING",
            programIsRequiredForRelease: null,
          },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(
        result.docPrograms.map(({ name, requiredForRelease }) => ({
          name,
          requiredForRelease,
        })),
      ).toEqual([
        { name: "Anger Management", requiredForRelease: true },
        { name: "Welding", requiredForRelease: false },
        { name: "GED Preparation", requiredForRelease: undefined },
      ]);
    });

    it("maps edovoPrograms, dropping a WITHDRAWN entry since PAROLE_EDOVO_STATUS has no bucket for it", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        edovoPrograms: [
          {
            edovoProgramName: "Financial Literacy",
            edovoProgramStatus: "COMPLETED",
            edovoProgramResult: "PASSED",
            edovoProgramStartDate: "2024-02-09",
            edovoProgramCompletionDate: "2024-03-09",
            edovoProgramDuration: 28,
          },
          {
            edovoProgramName: "Mindfulness",
            edovoProgramStatus: "WITHDRAWN",
          },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(result.edovoPrograms).toEqual([
        {
          title: "Financial Literacy",
          completionDate: "2024-03-09",
          status: "completed",
          result: "passed",
          startDate: "2024-02-09",
          durationDays: 28,
        },
      ]);
    });

    it("maps riskAssessments, translating US_CO's raw tool labels and dropping an unscored entry", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        riskAssessments: [
          {
            // Already the normalized enum value for US_ID.
            assessmentType: "LSIR",
            assessmentDate: "2026-05-01",
            assessmentScore: 30,
            assessmentMaxScore: 54,
          },
          {
            // US_CO's raw label, translated by this client.
            assessmentType: "RT Scoring Tool",
            assessmentDate: "2026-05-08",
            assessmentScore: 7,
            assessmentMaxScore: 27,
          },
          {
            // No score -- dropped rather than shown with one missing.
            assessmentType: "LSIR",
            assessmentDate: "2020-01-01",
          },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(result.riskAssessments).toEqual([
        {
          tool: "LSIR",
          level: undefined,
          score: 30,
          maxScore: 54,
          date: "2026-05-01",
        },
        {
          tool: "RT",
          level: undefined,
          score: 7,
          maxScore: 27,
          date: "2026-05-08",
        },
      ]);
    });

    it("keeps an assessment scored 0, which is a real result", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        riskAssessments: [
          {
            assessmentType: "LSIR",
            assessmentDate: "2026-05-01",
            assessmentScore: 0,
            assessmentMaxScore: 54,
          },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(result.riskAssessments).toEqual([
        {
          tool: "LSIR",
          level: undefined,
          score: 0,
          maxScore: 54,
          date: "2026-05-01",
        },
      ]);
    });

    it("keeps an assessment with no max score", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        riskAssessments: [
          {
            assessmentType: "LSIR",
            assessmentDate: "2026-05-01",
            assessmentLevel: "HIGH",
            assessmentScore: 30,
          },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(result.riskAssessments).toEqual([
        {
          tool: "LSIR",
          level: "HIGH",
          score: 30,
          maxScore: undefined,
          date: "2026-05-01",
        },
      ]);
    });

    it("maps an assessment's categories into subcategories, in order", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        riskAssessments: [
          {
            assessmentType: "LSIR",
            assessmentDate: "2026-05-01",
            assessmentScore: 30,
            assessmentMaxScore: 54,
            assessmentCategories: [
              {
                assessmentCategoryName: "Criminal History",
                assessmentCategoryScore: 8,
                assessmentCategoryMaxScore: 10,
              },
              {
                assessmentCategoryName: "Education/Employment",
                assessmentCategoryScore: 3,
                assessmentCategoryMaxScore: 10,
              },
              // Missing its score, so it is dropped.
              {
                assessmentCategoryName: "Financial",
                assessmentCategoryScore: null,
                assessmentCategoryMaxScore: 2,
              },
            ],
          },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(result.riskAssessments).toEqual([
        {
          tool: "LSIR",
          score: 30,
          maxScore: 54,
          date: "2026-05-01",
          subcategories: [
            { name: "Criminal History", score: 8, maxScore: 10 },
            { name: "Education/Employment", score: 3, maxScore: 10 },
          ],
        },
      ]);
    });

    it("omits subcategories (rather than an empty array) when the assessment has no categories", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        riskAssessments: [
          {
            assessmentType: "LSIR",
            assessmentDate: "2026-05-01",
            assessmentScore: 30,
            assessmentMaxScore: 54,
          },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(result.riskAssessments).toEqual([
        { tool: "LSIR", score: 30, maxScore: 54, date: "2026-05-01" },
      ]);
      expect(result.riskAssessments[0]).not.toHaveProperty("subcategories");
    });

    it("never builds subcategories for CARAS, since its wire shape has no place for value/coefficient", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        riskAssessments: [
          {
            assessmentType: "CARAS",
            assessmentDate: "2026-05-01",
            assessmentScore: 40,
            assessmentMaxScore: 100,
            assessmentCategories: [
              {
                assessmentCategoryName: "Criminal History",
                assessmentCategoryScore: 8,
                assessmentCategoryMaxScore: 10,
              },
            ],
          },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(result.riskAssessments).toEqual([
        { tool: "CARAS", score: 40, maxScore: 100, date: "2026-05-01" },
      ]);
    });

    it("maps latestRiskNeedSummary into riskAndNeedsFactors, showing each raw scale label as-is", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        latestRiskNeedSummary: {
          assessmentLatestMedical: '{"code":"0","scale":"Low"}',
          // A compound label, shown as-is rather than translated.
          assessmentLatestMentalHealth:
            '{"code":"3","scale":"Low to moderate"}',
        },
      });

      const result = await client.caseDetail("RES999");

      expect(result.riskAndNeedsFactors).toEqual([
        { factor: "Medical", score: "0", scale: "Low" },
        { factor: "Mental Health", score: "3", scale: "Low to moderate" },
      ]);
    });

    it("drops a latestRiskNeedSummary domain with no code or a JSON null, and shows a placeholder for a missing scale", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        latestRiskNeedSummary: {
          assessmentLatestMedical: '{"code":"M1","scale":null}',
          assessmentLatestDental: '{"code":null,"scale":null}',
          assessmentLatestId: "null",
        },
      });

      const result = await client.caseDetail("RES999");

      expect(result.riskAndNeedsFactors).toEqual([
        { factor: "Medical", score: "M1", scale: PAROLE_UNKNOWN_TEXT },
      ]);
    });

    it("maps the disciplinary summary's facility notes and the STG affiliations", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        disciplinarySummary: {
          disciplinaryFacilityNotes: "03/14/2025: First note",
        },
        securityThreatGroup: { stg: "Group A; Group B" },
      });

      const result = await client.caseDetail("RES999");

      expect(result.disciplinaryFacilityNotes).toBe("03/14/2025: First note");
      expect(result.stg).toBe("Group A; Group B");
    });

    it("maps case notes, splitting contact types, dropping one with no date or body and filling a missing type", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        caseNotes: [
          {
            noteDate: "2026-05-01",
            noteType: "Facility Notes",
            noteContactModes: " Face to Face ,Phone,, ",
            noteBody: "First note",
          },
          { noteDate: null, noteType: "Facility Notes", noteBody: "x" },
          { noteDate: "2026-04-01", noteType: null, noteBody: "Third" },
          { noteDate: "2026-03-01", noteType: "Other", noteBody: null },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(result.caseNotes).toEqual([
        {
          id: "0",
          type: "Facility Notes",
          contactTypes: ["Face to Face", "Phone"],
          contactTypeCodes: [],
          date: "2026-05-01",
          body: "First note",
        },
        {
          id: "2",
          type: PAROLE_UNKNOWN_TEXT,
          contactTypes: [],
          contactTypeCodes: [],
          date: "2026-04-01",
          body: "Third",
        },
      ]);
    });

    it("carries each note's Atlas ID and its contact-type codes, dropping repeated and blank codes", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        caseNotes: [
          {
            noteDate: "2026-05-01",
            noteType: "Facility Notes",
            noteContactModes: "Positive, Work History",
            noteBody: "Started a kitchen job this week.",
            noteExternalId: "700102",
            noteContactModeCodes: ["POS", "WRKHST", "POS", " "],
          },
          // US_CO sends neither.
          {
            noteDate: "2026-04-01",
            noteType: "Case Update",
            noteBody: "Reviewed the case plan.",
            noteExternalId: null,
            noteContactModeCodes: null,
          },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(
        result.caseNotes?.map(({ id, externalId, contactTypeCodes }) => ({
          id,
          externalId,
          contactTypeCodes,
        })),
      ).toEqual([
        { id: "0", externalId: "700102", contactTypeCodes: ["POS", "WRKHST"] },
        { id: "1", externalId: undefined, contactTypeCodes: [] },
      ]);
    });

    it("maps hearing history to previous hearings with a date, newest first, filling a missing type", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        paroleHearings: [
          {
            hearingStatus: "PREVIOUS",
            hearingDate: "2018-01-15",
            hearingType: "Regular Hearing",
            hearingSubtype: "Initial",
            hearingDecision: "Parole granted",
            hearingExternalId: "930101",
          },
          {
            hearingStatus: "SCHEDULED",
            hearingDate: "2099-01-01",
            hearingType: "Regular Hearing",
            hearingExternalId: "930102",
          },
          {
            hearingStatus: "PREVIOUS",
            hearingDate: null,
            hearingType: "Regular Hearing",
          },
          {
            hearingStatus: "PREVIOUS",
            hearingDate: "2019-11-20",
            hearingType: null,
            hearingDecision: null,
          },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(result.hearingHistory).toEqual([
        {
          hearingDate: "2018-01-15",
          hearingType: "Regular Hearing",
          hearingSubtype: "Initial",
          hearingDecision: "Parole granted",
          externalId: "930101",
        },
        {
          hearingDate: "2019-11-20",
          hearingType: PAROLE_UNKNOWN_TEXT,
          hearingDecision: undefined,
          externalId: undefined,
        },
      ]);
    });

    it("maps active alerts in the backend's order, dropping one with no description", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        activeAlerts: [
          { alertType: "Security", alertDescription: "Keep Separate" },
          { alertType: "Security", alertDescription: null },
          { alertType: null, alertDescription: "Victim Registered" },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(result.alerts).toEqual([
        { type: "Security", description: "Keep Separate" },
        { type: undefined, description: "Victim Registered" },
      ]);
    });

    it("maps parolePlan.onFile and its document when a plan is on file", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        parolePlan: {
          parolePlanIsOnFile: true,
          parolePlanLastUpdatedDate: "2026-06-01",
          parolePlanUrl: "https://example.com/plan.pdf",
          parolePlanDate: "2026-06-01",
        },
      });

      const result = await client.caseDetail("RES999");

      expect(result.parolePlan).toEqual({
        onFile: true,
        lastUpdated: "2026-06-01",
        documents: [
          { url: "https://example.com/plan.pdf", uploadDate: "2026-06-01" },
        ],
      });
    });

    it("drops the communitySupervisionPlan entry when parolePlanRecommended isn't a recognized status", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        parolePlan: {
          parolePlanIsOnFile: true,
          parolePlanSponsorName: "Jane Doe",
        },
      });

      const result = await client.caseDetail("RES999");

      expect(result.communitySupervisionPlan).toEqual([]);
    });

    it("maps the communitySupervisionPlan sponsor when parolePlanRecommended is recognized", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        parolePlan: {
          parolePlanIsOnFile: true,
          parolePlanSponsorName: "Jane Doe",
          parolePlanSponsorRelationship: "Sister",
          parolePlanAddress: "123 Main St",
          parolePlanRecommended: "Pending",
          parolePlanType: "SXO PPI Plan",
        },
      });

      const result = await client.caseDetail("RES999");

      expect(result.communitySupervisionPlan).toEqual([
        {
          typeOfPlan: "SXO PPI Plan",
          name: "Jane Doe",
          relationship: "Sister",
          address: "123 Main St",
          recommended: "Pending",
        },
      ]);
    });

    it("falls back to the placeholder typeOfPlan when parolePlanType is absent", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        parolePlan: {
          parolePlanIsOnFile: true,
          parolePlanSponsorName: "Jane Doe",
          parolePlanRecommended: "Pending",
        },
      });

      const result = await client.caseDetail("RES999");

      expect(result.communitySupervisionPlan[0].typeOfPlan).toBe(
        "Not yet available",
      );
    });

    it("maps attachments, falling back to Other for an unrecognized type and dropping one with no url", async () => {
      vi.spyOn(rootStore.firestoreStore, "getResident").mockResolvedValue(
        buildUsIdResident({
          metadata: {
            stateCode: "US_ID",
            crcFacilities: [],
          },
        }),
      );
      stubProfile(rootStore, {
        demographics: {},
        attachments: [
          {
            attachmentName: "Victim Statement",
            attachmentType: "VICTIM_STATEMENT",
            attachmentUrl: "https://example.com/statement.pdf",
            attachmentUploadDate: "2024-11-16",
          },
          {
            attachmentName: "PSI Report",
            attachmentType: "PSI",
            attachmentUrl: "https://example.com/psi.pdf",
            attachmentUploadDate: "2024-11-17",
          },
          { attachmentName: "No URL" },
        ],
      });

      const result = await client.caseDetail("RES999");

      expect(result.attachments).toEqual([
        {
          name: "Victim Statement",
          type: "Victim Impact Letter",
          url: "https://example.com/statement.pdf",
          uploadDate: "2024-11-16",
        },
        {
          name: "PSI Report",
          type: "Other",
          url: "https://example.com/psi.pdf",
          uploadDate: "2024-11-17",
        },
      ]);
    });
  });

  describe("facilities", () => {
    it("returns the tenant's incarceration facilities sorted by name", async () => {
      rootStore.tenantStore.currentTenantId = "US_CO";
      const spy = vi
        .spyOn(rootStore.firestoreStore, "getIncarcerationFacilities")
        .mockResolvedValue([
          {
            stateCode: "US_CO",
            system: "INCARCERATION",
            idType: "facilityId",
            locationId: "SCF",
            name: "Sterling Correctional Facility",
          },
          {
            stateCode: "US_CO",
            system: "INCARCERATION",
            idType: "facilityId",
            locationId: "CCCF",
            name: "Crowley County Correctional Facility",
          },
        ]);

      const result = await client.facilities();

      expect(spy).toHaveBeenCalledWith("US_CO");
      expect(result).toEqual([
        { facilityId: "CCCF", name: "Crowley County Correctional Facility" },
        { facilityId: "SCF", name: "Sterling Correctional Facility" },
      ]);
    });

    it("throws for an unsupported tenant", async () => {
      rootStore.tenantStore.currentTenantId = "US_TN";

      await expect(client.facilities()).rejects.toThrow(
        /ParoleAPIClient\.facilities has no real data source for tenant \[US_TN\]/,
      );
    });
  });

  describe("residentsInFacilities", () => {
    beforeEach(() => {
      rootStore.tenantStore.currentTenantId = "US_CO";
    });

    it("builds one row per resident from the resident record alone", async () => {
      const residentsSpy = vi
        .spyOn(rootStore.firestoreStore, "getResidentsForFacilities")
        .mockResolvedValue([
          buildUsCoResident({
            facilityId: "SCF",
            metadata: {
              stateCode: "US_CO",
              incarcerationStartDate: null,
              cohortLabel: "STANDARD",
              docketHearingDate: "2026-11-01",
            },
          }),
        ]);

      const result = await client.residentsInFacilities(["SCF"]);

      expect(residentsSpy).toHaveBeenCalledWith(["SCF"], "US_CO");
      expect(result).toEqual([
        {
          pseudonymizedId: "anonres999",
          displayId: "dRES999",
          individualName: "Test Resident",
          facilityId: "SCF",
          hearingDate: "2026-11-01",
        },
      ]);
      expect(
        rootStore.firestoreStore.getParoleBoardClientProfilesByRecordIds,
      ).not.toHaveBeenCalled();
      expect(
        rootStore.firestoreStore.getParoleBoardClientProfilesForState,
      ).not.toHaveBeenCalled();
    });

    it("leaves the hearing date unset for a resident with none", async () => {
      vi.spyOn(
        rootStore.firestoreStore,
        "getResidentsForFacilities",
      ).mockResolvedValue([buildUsCoResident({ facilityId: "SCF" })]);

      const [row] = await client.residentsInFacilities(["SCF"]);

      expect(row.hearingDate).toBeUndefined();
    });
  });
});
