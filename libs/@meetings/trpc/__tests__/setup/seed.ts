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
import { stringify } from "yaml";

import {
  Prisma,
  PrismaClient,
  StateCode,
  TranscriptionProvider,
} from "~@meetings/prisma/client";
import env from "~@meetings/trpc/env";

// Synthetic AgencyConfig fixtures — not read from the real config data, so
// these tests don't depend on production config content. US_NE/US_DEMO are
// the two state codes exercised ambiently across the trpc test suite.
const testBaseAgencyConfig = {
  version: 1,
  audioTTLDays: 30,
  transcriptTTLDays: 30,
  showTranscriptions: true,
  staffFeedbackEnabled: false,
  audioPlaybackEnabled: false,
};

const testAgencyConfigsByStateCode: Record<string, object> = {
  US_NE: { name: "Nebraska", stateCode: "US_NE", version: 1 },
  // meetingTypes includes "Collateral Contact" with isCategoryRequired: true —
  // client.router.test.ts exercises that specific business rule for US_DEMO.
  US_DEMO: {
    name: "Demo",
    stateCode: "US_DEMO",
    version: 1,
    meetingTypes: [{ type: "Collateral Contact", isCategoryRequired: true }],
  },
};

export function agencyConfigSeedRows(): Prisma.AgencyConfigCreateManyInput[] {
  return [
    {
      id: "base",
      version: 1,
      parentId: null,
      config: stringify(testBaseAgencyConfig),
    },
    ...Object.entries(testAgencyConfigsByStateCode).map(
      ([stateCode, config]) => ({
        id: stateCode.toLowerCase(),
        version: 1,
        parentId: "base",
        config: stringify(config),
      }),
    ),
  ];
}

export const intakeId = "intake-1";
export const clientPseudoId1 = "client-pid-1";
export const clientPseudoId2 = "client-pid-2";
export const clientPseudoId3 = "client-pid-3";
export const clientPseudoId4 = "client-pid-4";
export const residentPseudoId1 = "resident-pid-1";
export const residentPseudoId2 = "resident-pid-2";
export const residentPseudoId3 = "resident-pid-3";
export const pseudoMeetingType = "pseudo-meeting-type";

export const fakeStaff = [
  {
    staffId: BigInt(1),
    stableStaffExternalId: "staff-ext-1",
    pseudonymizedId: "staff-pid-1",
    givenNames: faker.person.firstName(),
    middleNames: faker.person.firstName(),
    surname: faker.person.lastName(),
    email: faker.internet.email().toLowerCase(),
    stateCode: StateCode.US_NE,
  },
  {
    staffId: BigInt(2),
    stableStaffExternalId: "staff-ext-2",
    pseudonymizedId: "staff-pid-2",
    givenNames: faker.person.firstName(),
    middleNames: faker.person.firstName(),
    surname: faker.person.lastName(),
    email: faker.internet.email().toLowerCase(),
    stateCode: StateCode.US_NE,
  },
] satisfies Prisma.StaffCreateManyInput[];

export const fakeClients = [
  {
    stateCode: StateCode.US_NE,
    personId: BigInt(1),
    stablePersonExternalId: "client-ext-1",
    stablePersonExternalIdType: "client-ext-type-1",
    displayPersonExternalId: "client-display-ext-1",
    pseudonymizedId: clientPseudoId1,
    givenNames: faker.person.firstName(),
    middleNames: faker.person.firstName(),
    surname: faker.person.lastName(),
    suffix: faker.person.suffix(),
    staffEmails: [fakeStaff[0].email],
    supervisionType: "PAROLE",
    supervisionLocation: "Office 1",
    supervisionLevel: "HIGH",
    expirationDate: new Date("2027-03-15"),
    lastRiskAssessmentDate: new Date("2026-01-02"),
    isSexOffenseCase: false,
    lastCaseNoteDate: new Date("2026-07-02"),
    lastCaseNoteAuthor: "Officer Casey",
    lastCaseNoteText: "Client reported stable housing and a new job.",
    isActive: true,
    lastImportedAt: new Date(0),
  },
  {
    stateCode: StateCode.US_NE,
    personId: BigInt(2),
    stablePersonExternalId: "client-ext-2",
    stablePersonExternalIdType: "client-ext-type-1",
    displayPersonExternalId: "client-display-ext-2",
    pseudonymizedId: clientPseudoId2,
    givenNames: faker.person.firstName(),
    middleNames: faker.person.firstName(),
    surname: faker.person.lastName(),
    suffix: faker.person.suffix(),
    staffEmails: [fakeStaff[1].email],
    supervisionType: "PAROLE",
    isActive: true,
    lastImportedAt: new Date(0),
  },
  {
    stateCode: StateCode.US_NE,
    personId: BigInt(3),
    stablePersonExternalId: "client-ext-3",
    stablePersonExternalIdType: "client-ext-type-1",
    displayPersonExternalId: "client-display-ext-3",
    pseudonymizedId: clientPseudoId3,
    givenNames: faker.person.firstName(),
    middleNames: faker.person.firstName(),
    surname: faker.person.lastName(),
    suffix: faker.person.suffix(),
    staffEmails: [fakeStaff[0].email],
    supervisionType: "PAROLE",
    isActive: false,
    lastImportedAt: new Date(0),
  },
  {
    stateCode: StateCode.US_NE,
    personId: BigInt(4),
    stablePersonExternalId: "client-ext-4",
    stablePersonExternalIdType: "client-ext-type-1",
    displayPersonExternalId: "client-display-ext-4",
    pseudonymizedId: clientPseudoId4,
    givenNames: faker.person.firstName(),
    middleNames: faker.person.firstName(),
    surname: faker.person.lastName(),
    suffix: faker.person.suffix(),
    staffEmails: [fakeStaff[0].email],
    supervisionType: "PAROLE",
    isActive: true,
    lastImportedAt: new Date(0),
  },
] satisfies Prisma.ClientCreateInput[];

export const fakeResidents = [
  {
    stateCode: StateCode.US_NE,
    personId: BigInt(101),
    stablePersonExternalId: "resident-ext-1",
    stablePersonExternalIdType: "resident-ext-type-1",
    displayPersonExternalId: "resident-display-ext-1",
    pseudonymizedId: residentPseudoId1,
    givenNames: faker.person.firstName(),
    middleNames: faker.person.firstName(),
    surname: faker.person.lastName(),
    suffix: faker.person.suffix(),
    facilityId: "facility-1",
    unitId: "Unit A",
    custodyLevel: "MEDIUM",
    releaseDate: new Date("2028-06-30"),
    paroleEligibilityDate: new Date("2027-01-15"),
    paroleHearingMonth: new Date("2026-11-01"),
    lastRiskAssessmentDate: new Date("2026-01-02"),
    isActive: true,
    lastImportedAt: new Date(0),
  },
  {
    stateCode: StateCode.US_NE,
    personId: BigInt(102),
    stablePersonExternalId: "resident-ext-2",
    stablePersonExternalIdType: "resident-ext-type-1",
    displayPersonExternalId: "resident-display-ext-2",
    pseudonymizedId: residentPseudoId2,
    givenNames: faker.person.firstName(),
    middleNames: faker.person.firstName(),
    surname: faker.person.lastName(),
    suffix: faker.person.suffix(),
    facilityId: "facility-1",
    isActive: true,
    lastImportedAt: new Date(0),
  },
  {
    stateCode: StateCode.US_NE,
    personId: BigInt(103),
    stablePersonExternalId: "resident-ext-3",
    stablePersonExternalIdType: "resident-ext-type-1",
    displayPersonExternalId: "resident-display-ext-3",
    pseudonymizedId: residentPseudoId3,
    givenNames: faker.person.firstName(),
    middleNames: faker.person.firstName(),
    surname: faker.person.lastName(),
    suffix: faker.person.suffix(),
    facilityId: "facility-2",
    isActive: false,
    lastImportedAt: new Date(0),
  },
] satisfies Prisma.ResidentCreateInput[];

const dateNow = new Date();
const millisecondsInOneHour = 60 * 60 * 1000;

export const fakeActiveMeeting = {
  id: "meeting-1",
  meetingType: pseudoMeetingType,
  meetingTypeCategory: null,
  staffEmail: fakeStaff[0].email,
  client: {
    connect: {
      personId: fakeClients[0].personId,
    },
  },
  startTime: new Date(dateNow.getTime() - millisecondsInOneHour * 3),
  recordingsGCSBucket: env.AUDIO_RECORDINGS_BUCKET_NAME,
  recordingsFolderPath: "meeting-1",
  userNotepadNotes: "Sample meeting notes.",
  actionItems: [],
  caseNote: "draft case note",
  transcriptions: {
    create: [
      {
        provider: TranscriptionProvider.ASSEMBLYAI,
        transcriptObject: {} as PrismaJson.TranscriptType,
        confidence: 0.95,
        summary: "This is a sample summary of the meeting.",
        utterances: {
          createMany: {
            data: [
              {
                text: "Hello, this is second a sample utterance.",
                speaker: "Speaker B",
                startTimeMs: 3000,
                endTimeMs: 6000,
                confidence: 0.98,
              },
              {
                text: "Hello, this is a sample utterance.",
                speaker: "Speaker A",
                startTimeMs: 0,
                endTimeMs: 3000,
                confidence: 0.98,
              },
            ],
          },
        },
      },
      {
        provider: TranscriptionProvider.DEEPGRAM,
        transcriptObject: {} as PrismaJson.TranscriptType,
        confidence: 0.91,
        utterances: {
          createMany: {
            data: [
              {
                text: "Hello, this is second a sample utterance.",
                speaker: "Speaker B",
                startTimeMs: 3000,
                endTimeMs: 6000,
                confidence: 0.98,
              },
              {
                text: "Hello, this is a sample utterance.",
                speaker: "Speaker A",
                startTimeMs: 0,
                endTimeMs: 3000,
                confidence: 0.98,
              },
            ],
          },
        },
      },
    ],
  },
} satisfies Prisma.MeetingCreateInput;

export const fakeInactiveMeeting = {
  id: "meeting-2",
  staffEmail: fakeStaff[0].email,
  client: {
    connect: {
      personId: fakeClients[3].personId,
    },
  },
  startTime: new Date(dateNow.getTime() - millisecondsInOneHour * 2),
  endTime: new Date(dateNow.getTime() - millisecondsInOneHour * 3),
  recordingsGCSBucket: env.AUDIO_RECORDINGS_BUCKET_NAME,
  recordingsFolderPath: "meeting-1",
  userNotepadNotes: "Sample meeting notes.",
  actionItems: [
    "Follow up on employment status",
    "Schedule next check-in",
    "Review case file",
  ],
  transcriptions: {
    create: [],
  },
} satisfies Prisma.MeetingCreateInput;

export const fakeMeetingStaff1 = {
  id: "meeting-3",
  staffEmail: fakeStaff[1].email,
  client: {
    connect: {
      personId: fakeClients[1].personId,
    },
  },
  startTime: dateNow, //has the earliest start time so we can see it is filtered out based on staff id
  recordingsGCSBucket: env.AUDIO_RECORDINGS_BUCKET_NAME,
  recordingsFolderPath: "meeting-1",
  userNotepadNotes: "Sample meeting notes.",
  actionItems: [
    "Follow up on employment status",
    "Schedule next check-in",
    "Review case file",
  ],
  transcriptions: {
    create: [],
  },
} satisfies Prisma.MeetingCreateInput;

export const fakeResidentMeeting = {
  id: "resident-meeting-1",
  staffEmail: fakeStaff[0].email,
  resident: {
    connect: {
      personId: fakeResidents[0].personId,
    },
  },
  startTime: new Date(),
  recordingsGCSBucket: env.AUDIO_RECORDINGS_BUCKET_NAME,
  recordingsFolderPath: "resident-meeting-1",
  userNotepadNotes: "Sample resident meeting notes.",
  transcriptions: {
    create: [
      {
        provider: TranscriptionProvider.ASSEMBLYAI,
        transcriptObject: {} as PrismaJson.TranscriptType,
        confidence: 0.95,
        summary: "This is a sample summary of the resident meeting.",
        utterances: {
          createMany: {
            data: [
              {
                text: "Hello, this is a sample resident utterance.",
                speaker: "Speaker A",
                startTimeMs: 0,
                endTimeMs: 3000,
                confidence: 0.98,
              },
            ],
          },
        },
      },
    ],
  },
} satisfies Prisma.MeetingCreateInput;

export const fakeResidentMeetingCompleted = {
  id: "resident-meeting-2",
  staffEmail: fakeStaff[0].email,
  resident: {
    connect: {
      personId: fakeResidents[1].personId,
    },
  },
  startTime: new Date(),
  endTime: new Date(),
  recordingsGCSBucket: env.AUDIO_RECORDINGS_BUCKET_NAME,
  recordingsFolderPath: "resident-meeting-2",
  userNotepadNotes: "Sample resident meeting notes.",
  transcriptions: {
    create: [
      {
        provider: TranscriptionProvider.ASSEMBLYAI,
        transcriptObject: {} as PrismaJson.TranscriptType,
        confidence: 0.95,
        summary: "This is a sample summary of the resident meeting.",
        utterances: {
          createMany: {
            data: [
              {
                text: "Hello, this is a sample resident utterance.",
                speaker: "Speaker A",
                startTimeMs: 0,
                endTimeMs: 3000,
                confidence: 0.98,
              },
            ],
          },
        },
      },
    ],
  },
} satisfies Prisma.MeetingCreateInput;

export async function seed(prismaClient: PrismaClient) {
  // Seed Data
  await prismaClient.staff.createMany({
    data: fakeStaff,
  });

  // createMany doesn't allow adding connections at the same time, so do it one by one instead
  // (this is fine since we have such a small number of fake clients)
  await Promise.all(
    fakeClients.map((client) =>
      prismaClient.client.create({
        data: client,
      }),
    ),
  );

  await prismaClient.resident.createMany({
    data: fakeResidents,
  });

  await prismaClient.meeting.create({
    data: fakeActiveMeeting,
  });

  await prismaClient.meeting.create({
    data: fakeInactiveMeeting,
  });

  await prismaClient.meeting.create({
    data: fakeMeetingStaff1,
  });

  await prismaClient.meeting.create({
    data: fakeResidentMeeting,
  });

  await prismaClient.meeting.create({
    data: fakeResidentMeetingCompleted,
  });
}
