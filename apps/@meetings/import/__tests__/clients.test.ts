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

import { faker } from "@faker-js/faker";
import { describe, expect, test } from "vitest";

import { CLIENTS_FILE_NAME } from "~@meetings/import/constants";
import { getImportHandler } from "~@meetings/import/handler";
import { testPrismaClient } from "~@meetings/import/test/setup";
import {
  TEST_CLIENTS_FILE_NAME,
  TEST_STATE_CODE,
} from "~@meetings/import/test/setup/constants";
import { fakeClient, fakeStaff } from "~@meetings/import/test/setup/seed";
import { StateCode } from "~@meetings/prisma/client";
import { dataProviderSingleton } from "~data-import-plugin/testkit";

let importHandler: ReturnType<typeof getImportHandler>;

describe("import client data", () => {
  beforeAll(async () => {
    importHandler = getImportHandler();
  });

  test("should upsert existing clients and insert new ones", async () => {
    const newStaff = await testPrismaClient.staff.create({
      data: {
        staffId: 2,
        stableStaffExternalId: "staff-ext-2",
        pseudonymizedId: "staff-pid-2",
        givenNames: faker.person.firstName(),
        middleNames: faker.person.firstName(),
        surname: faker.person.lastName(),
        email: faker.internet.email(),
        stateCode: StateCode.US_NE,
      },
    });

    dataProviderSingleton.setData(TEST_CLIENTS_FILE_NAME, [
      // Existing client with a new person id but existing external id + type
      {
        state_code: StateCode.US_NE,
        // person_id is a string in the import file
        person_id: "100",
        stable_person_external_id: fakeClient.stablePersonExternalId,
        stable_person_external_id_type: fakeClient.stablePersonExternalIdType,
        display_person_external_id: fakeClient.displayPersonExternalId,
        pseudonymized_id: fakeClient.pseudonymizedId,
        person_name: JSON.stringify({
          given_names: "New Name",
          middle_names: fakeClient.middleNames,
          surname: fakeClient.surname,
          name_suffix: fakeClient.suffix,
        }),
        officer_emails: [newStaff.email],
        supervision_type: "PAROLE",
      },
      // new client
      {
        state_code: StateCode.US_NE,
        // person_id is a string in the import file
        person_id: "2",
        stable_person_external_id: "client-ext-2",
        stable_person_external_id_type: fakeClient.stablePersonExternalIdType,
        display_person_external_id: "new-client-display-ext-id",
        pseudonymized_id: "new-client-pid",
        person_name: JSON.stringify({
          given_names: faker.person.firstName(),
          middle_names: faker.person.firstName(),
          surname: faker.person.lastName(),
          name_suffix: faker.person.suffix(),
        }),
        officer_emails: [fakeStaff.email, newStaff.email],
        supervision_type: "GENERAL",
      },
      // client with no staff
      {
        state_code: StateCode.US_NE,
        person_id: "3",
        stable_person_external_id: "client-ext-3",
        stable_person_external_id_type: fakeClient.stablePersonExternalIdType,
        display_person_external_id: "new-client-display-ext-id-3",
        pseudonymized_id: "new-client-pid-3",
        person_name: JSON.stringify({
          given_names: faker.person.firstName(),
          middle_names: faker.person.firstName(),
          surname: faker.person.lastName(),
          name_suffix: faker.person.suffix(),
        }),
        officer_emails: [],
        supervision_type: "GENERAL",
      },
    ]);

    await importHandler.import(TEST_STATE_CODE, [CLIENTS_FILE_NAME]);

    // Check that the new client was created
    const dbClients = await testPrismaClient.client.findMany({
      orderBy: { personId: "asc" },
    });

    // There should only be three clients in the database - the two new ones and the updated existing one
    expect(dbClients).toHaveLength(3);

    expect(dbClients).toEqual([
      expect.objectContaining({
        personId: BigInt(2),
        stablePersonExternalId: "client-ext-2",
        stablePersonExternalIdType: "client-ext-type-1",
        pseudonymizedId: "new-client-pid",
        displayPersonExternalId: "new-client-display-ext-id",
        staffEmails: [fakeStaff.email, newStaff.email],
        isActive: true,
        supervisionType: "GENERAL",
      }),
      expect.objectContaining({
        personId: BigInt(3),
        stablePersonExternalId: "client-ext-3",
        stablePersonExternalIdType: "client-ext-type-1",
        pseudonymizedId: "new-client-pid-3",
        displayPersonExternalId: "new-client-display-ext-id-3",
        staffEmails: [],
        isActive: true,
        supervisionType: "GENERAL",
      }),
      expect.objectContaining({
        personId: BigInt(100),
        stablePersonExternalId: fakeClient.stablePersonExternalId,
        stablePersonExternalIdType: fakeClient.stablePersonExternalIdType,
        pseudonymizedId: fakeClient.pseudonymizedId,
        displayPersonExternalId: fakeClient.displayPersonExternalId,
        givenNames: "New Name",
        staffEmails: [newStaff.email],
        isActive: true,
      }),
    ]);
  });

  test("should correctly import more than BATCH_SIZE clients", async () => {
    const existingClientData = {
      state_code: StateCode.US_NE,
      person_id: fakeClient.personId.toString(),
      stable_person_external_id: fakeClient.stablePersonExternalId,
      stable_person_external_id_type: fakeClient.stablePersonExternalIdType,
      display_person_external_id: fakeClient.displayPersonExternalId,
      pseudonymized_id: fakeClient.pseudonymizedId,
      person_name: JSON.stringify({
        given_names: fakeClient.givenNames,
        middle_names: fakeClient.middleNames,
        surname: fakeClient.surname,
        name_suffix: fakeClient.suffix,
      }),
      officer_emails: [fakeStaff.email],
      supervision_type: "PAROLE",
    };

    // Generate 600 new clients (more than BATCH_SIZE of 500)
    const newClientsData = Array.from({ length: 600 }, (_, i) => ({
      state_code: StateCode.US_NE,
      person_id: String(1000 + i),
      stable_person_external_id: `batch-client-ext-${i}`,
      stable_person_external_id_type: fakeClient.stablePersonExternalIdType,
      display_person_external_id: `batch-client-display-${i}`,
      pseudonymized_id: `batch-client-pid-${i}`,
      person_name: JSON.stringify({
        given_names: faker.person.firstName(),
        middle_names: faker.person.firstName(),
        surname: faker.person.lastName(),
        name_suffix: faker.person.suffix(),
      }),
      officer_emails: [],
      supervision_type: "GENERAL",
    }));

    dataProviderSingleton.setData(TEST_CLIENTS_FILE_NAME, [
      existingClientData,
      ...newClientsData,
    ]);

    await importHandler.import(TEST_STATE_CODE, [CLIENTS_FILE_NAME]);

    const dbClients = await testPrismaClient.client.findMany();
    expect(dbClients).toHaveLength(601);
    expect(dbClients.every((c) => c.isActive)).toBe(true);
  });

  test("should mark clients not in import as inactive", async () => {
    // Create an additional client that won't be in the import
    const inactiveClient = await testPrismaClient.client.create({
      data: {
        personId: BigInt(999),
        stablePersonExternalId: "client-ext-999",
        stablePersonExternalIdType: "client-ext-type-1",
        pseudonymizedId: "client-pid-999",
        displayPersonExternalId: "client-display-ext-999",
        stateCode: StateCode.US_NE,
        givenNames: faker.person.firstName(),
        middleNames: faker.person.firstName(),
        surname: faker.person.lastName(),
        suffix: faker.person.suffix(),
        supervisionType: "PAROLE",
        isActive: true,
        lastImportedAt: new Date(0),
      },
    });

    // Import data that only includes the original fakeClient
    dataProviderSingleton.setData(TEST_CLIENTS_FILE_NAME, [
      {
        state_code: StateCode.US_NE,
        person_id: "100",
        stable_person_external_id: fakeClient.stablePersonExternalId,
        stable_person_external_id_type: fakeClient.stablePersonExternalIdType,
        display_person_external_id: fakeClient.displayPersonExternalId,
        pseudonymized_id: fakeClient.pseudonymizedId,
        person_name: JSON.stringify({
          given_names: fakeClient.givenNames,
          middle_names: fakeClient.middleNames,
          surname: fakeClient.surname,
          name_suffix: fakeClient.suffix,
        }),
        officer_emails: [fakeStaff.email],
        supervision_type: "PAROLE",
      },
    ]);

    await importHandler.import(TEST_STATE_CODE, [CLIENTS_FILE_NAME]);

    // Check that the inactive client is now marked as inactive
    const updatedInactiveClient = await testPrismaClient.client.findUnique({
      where: { personId: inactiveClient.personId },
    });

    expect(updatedInactiveClient).toMatchObject({
      personId: BigInt(999),
      isActive: false,
    });

    // Check that the client in the import is still active
    const activeClient = await testPrismaClient.client.findFirst({
      where: {
        stablePersonExternalId: fakeClient.stablePersonExternalId,
        stablePersonExternalIdType: fakeClient.stablePersonExternalIdType,
      },
    });

    expect(activeClient).toMatchObject({
      stablePersonExternalId: fakeClient.stablePersonExternalId,
      isActive: true,
    });
    expect(activeClient?.lastImportedAt.getTime()).toBeGreaterThan(
      new Date(0).getTime(),
    );
  });

  test("should import structured data on create and update, including mixed null batches", async () => {
    const clientRow = (personId: string, externalId: string) => ({
      state_code: StateCode.US_NE,
      person_id: personId,
      stable_person_external_id: externalId,
      stable_person_external_id_type: fakeClient.stablePersonExternalIdType,
      display_person_external_id: `display-${externalId}`,
      pseudonymized_id: `pid-${externalId}`,
      person_name: JSON.stringify({
        given_names: fakeClient.givenNames,
        middle_names: fakeClient.middleNames,
        surname: fakeClient.surname,
        name_suffix: fakeClient.suffix,
      }),
      officer_emails: [],
      supervision_type: "PAROLE",
    });
    const structuredData = {
      supervision_location: "Office 1",
      supervision_level: "HIGH",
      expiration_date: "2027-03-15",
      last_risk_assessment_date: "2026-01-02",
      is_sex_offense_case: true,
      last_case_note_date: "2026-07-02",
      last_case_note_author: "Officer Casey",
      last_case_note_text: "Met with client at the office;\0 it's going well.",
    };

    dataProviderSingleton.setData(TEST_CLIENTS_FILE_NAME, [
      {
        ...clientRow("100", fakeClient.stablePersonExternalId),
        ...structuredData,
      },
      { ...clientRow("2", "client-ext-2"), ...structuredData },
    ]);
    await importHandler.import(TEST_STATE_CODE, [CLIENTS_FILE_NAME]);

    const expected = {
      supervisionLocation: "Office 1",
      supervisionLevel: "HIGH",
      expirationDate: new Date("2027-03-15"),
      lastRiskAssessmentDate: new Date("2026-01-02"),
      isSexOffenseCase: true,
      lastCaseNoteDate: new Date("2026-07-02"),
      lastCaseNoteAuthor: "Officer Casey",
      lastCaseNoteText: "Met with client at the office; it's going well.",
    };
    expect(
      await testPrismaClient.client.findMany({ orderBy: { personId: "asc" } }),
    ).toEqual([
      expect.objectContaining(expected),
      expect.objectContaining(expected),
    ]);

    dataProviderSingleton.setData(TEST_CLIENTS_FILE_NAME, [
      { ...clientRow("2", "client-ext-2"), ...structuredData },
      {
        ...clientRow("100", fakeClient.stablePersonExternalId),
        supervision_location: null,
        supervision_level: null,
        expiration_date: null,
        last_risk_assessment_date: null,
        is_sex_offense_case: null,
        last_case_note_date: null,
        last_case_note_author: null,
        last_case_note_text: null,
      },
    ]);
    await importHandler.import(TEST_STATE_CODE, [CLIENTS_FILE_NAME]);

    expect(
      await testPrismaClient.client.findUnique({
        where: { personId: BigInt(100) },
      }),
    ).toMatchObject({
      supervisionLocation: null,
      supervisionLevel: null,
      expirationDate: null,
      lastRiskAssessmentDate: null,
      isSexOffenseCase: null,
      lastCaseNoteDate: null,
      lastCaseNoteAuthor: null,
      lastCaseNoteText: null,
    });
  });
});
