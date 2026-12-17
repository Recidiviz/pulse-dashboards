// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2024 Recidiviz, Inc.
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
  arrayUnion,
  collectionGroup,
  deleteField,
  doc,
  documentId,
  DocumentReference,
  getDocs,
  PartialWithFieldValue,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { omit } from "lodash-es";
import tk from "timekeeper";
import { expect, Mock } from "vitest";

import { isOfflineMode } from "~client-env-utils";
import {
  clientRecordSchema,
  RawClientRecord,
  RawWorkflowsResidentRecord,
  workflowsResidentRecordSchema,
} from "~datatypes";

import { fetchFirebaseToken } from "../../api/fetchFirebaseToken";
import { RootStore } from "../../RootStore";
import { UserAppMetadata } from "../../RootStore/types";
import { Opportunity } from "../../WorkflowsStore";
import FirestoreStore from "../FirestoreStore";
import {
  clientOpportunityUpdatesSchema,
  FormUpdate,
  MilestonesMessage,
  OpportunityUpdateWithForm,
  SupervisionTaskUpdate,
} from "../types";

vi.mock("firebase/firestore");
vi.mock("~client-env-utils");

const { VITE_TEST_ENV } = vi.hoisted(() => {
  const VITE_TEST_ENV = import.meta.env.VITE_TEST_ENV;
  // Delete test env var to test firestore emulator connection
  vi.stubEnv("VITE_TEST_ENV", "");

  return { VITE_TEST_ENV };
});

const mockFetchFirebaseToken = fetchFirebaseToken as Mock;
const mockSetDoc = setDoc as Mock;
const mockDoc = doc as Mock;
const mockDeleteField = deleteField as Mock;
const mockServerTimestamp = serverTimestamp as Mock;
const mockArrayUnion = arrayUnion as Mock;
const mockCollectionGroup = collectionGroup as Mock;
const mockDocumentId = documentId as Mock;
const mockGetDocs = getDocs as Mock;
const mockQuery = query as Mock;
const mockWhere = where as Mock;

vi.mock("../../api/fetchFirebaseToken", () => {
  return {
    fetchFirebaseToken: vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve({ json: () => Promise.resolve("token123") }),
      ),
    fetchImpersonatedFirebaseToken: vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve({ json: () => Promise.resolve("token123") }),
      ),
  };
});

afterAll(() => {
  vi.stubEnv("VITE_TEST_ENV", VITE_TEST_ENV);
});

describe("FirestoreStore", () => {
  let store: FirestoreStore;
  let mockRootStore: RootStore;
  const opp: Opportunity = {
    person: { recordId: "us_id_123", stateCode: "US_ID" },
    firestoreUpdateDocId: "LSU",
  } as unknown as Opportunity;

  beforeEach(() => {
    vi.clearAllMocks();
    tk.freeze(new Date("2022-01-01"));
    mockRootStore = {
      userStore: { user: { email: "user@domain.gov" } },
      tenantStore: {
        currentTenantId: "us_ca",
      },
      firebaseAuthClient: {
        authenticate: vi.fn(),
        projectId: "real-project",
      },
    } as unknown as RootStore;
    store = new FirestoreStore({ rootStore: mockRootStore });
    vi.mocked(writeBatch).mockImplementation(() => ({
      // mocking set with setDoc lets us assert that docs have been set without caring if
      // they're batched or not.
      // @ts-ignore: set() is really a chainable method and setDoc() returns a promise instead
      set: setDoc,
      update: vi.fn(),
      delete: vi.fn(),
      commit: vi.fn(),
    }));
  });

  afterEach(() => {
    tk.reset();
  });

  describe("authenticate", () => {
    test("Should call /token if user can access workflows supervision", async () => {
      const auth0Token = "token123";
      const appMetadata: UserAppMetadata = {
        stateCode: "us_nd",
        routes: {
          workflowsSupervision: true,
        },
      };
      await store.authenticate(auth0Token, appMetadata);
      expect(mockFetchFirebaseToken).toBeCalled();
    });

    test("Should call /token if user can access workflows facilities", async () => {
      const auth0Token = "token123";
      const appMetadata: UserAppMetadata = {
        stateCode: "us_nd",
        routes: {
          workflowsFacilities: true,
        },
      };
      await store.authenticate(auth0Token, appMetadata);
      expect(mockFetchFirebaseToken).toBeCalled();
    });

    test("Should call /token if user can access only the Parole Board", async () => {
      const auth0Token = "token123";
      const appMetadata: UserAppMetadata = {
        stateCode: "us_id",
        routes: {
          parole: true,
        },
      };
      await store.authenticate(auth0Token, appMetadata);
      expect(mockFetchFirebaseToken).toBeCalled();
    });

    test("Should not call /token if user cannot access workflows", async () => {
      const auth0Token = "token123";
      const appMetadata: UserAppMetadata = {
        stateCode: "us_nd",
        routes: {
          workflowsSupervision: false,
        },
      };
      await store.authenticate(auth0Token, appMetadata);
      expect(mockFetchFirebaseToken).not.toBeCalled();
    });
    test("Should call /token for recidiviz user", async () => {
      const auth0Token = "token123";
      const appMetadata: UserAppMetadata = {
        stateCode: "recidiviz",
      };
      await store.authenticate(auth0Token, appMetadata);
      expect(mockFetchFirebaseToken).toBeCalled();
    });

    test("Should call /token for offline user", async () => {
      const isOfflineModeMock = isOfflineMode as Mock;
      isOfflineModeMock.mockReturnValue(true);
      const auth0Token = "token123";
      const appMetadata: UserAppMetadata = {
        stateCode: "us_ca",
      };
      await store.authenticate(auth0Token, appMetadata);
      expect(mockFetchFirebaseToken).toBeCalled();
    });

    test("should auth via FirebaseAuthClient", async () => {
      const auth0Token = "token123";
      const appMetadata: UserAppMetadata = {
        stateCode: "us_nd",
        routes: {
          workflowsSupervision: true,
        },
      };
      const mockFbToken = "fake-firebase-token";
      mockFetchFirebaseToken.mockResolvedValue(mockFbToken);
      await store.authenticate(auth0Token, appMetadata);
      expect(
        mockRootStore.firebaseAuthClient.authenticate,
      ).toHaveBeenCalledWith(mockFbToken, undefined);
    });

    test("Should auth to emulator for offline user", async () => {
      const isOfflineModeMock = isOfflineMode as Mock;
      isOfflineModeMock.mockReturnValue(true);
      const auth0Token = "token123";
      const appMetadata: UserAppMetadata = {
        stateCode: "us_ca",
      };
      const mockFbToken = "fake-firebase-token";
      mockFetchFirebaseToken.mockResolvedValue(mockFbToken);
      // we'll be using a fake project id in offline mode,
      // in Firebase these always start with "demo"
      mockRootStore.firebaseAuthClient.projectId = "demo-test";
      await store.authenticate(auth0Token, appMetadata);
      expect(
        mockRootStore.firebaseAuthClient.authenticate,
      ).toHaveBeenCalledWith(mockFbToken, "http://localhost:9099");
    });
  });

  describe("authenticateImpersonatedUser", () => {
    const impersonatedEmail = "test@email.com";
    const impersonatedAppMetadata: UserAppMetadata = {
      stateCode: "us_tn",
      routes: {
        workflowsFacilities: true,
      },
    };
    const auth0Token = "token123";

    test("Should fetch impersonated token", async () => {
      await store.authenticate(
        auth0Token,
        impersonatedAppMetadata,
        impersonatedEmail,
      );
      expect(mockFetchFirebaseToken).toBeCalledWith(auth0Token, {
        impersonatedEmail,
        impersonatedStateCode: "us_tn",
      });
    });
  });

  describe("updateDocument", () => {
    beforeEach(() => {
      vi.clearAllMocks();
      vi.spyOn(console, "log");
    });

    test("Does not call setDoc when user is impersonating in production", () => {
      mockRootStore = {
        ...mockRootStore,
        isImpersonating: true,
      } as unknown as RootStore;
      vi.stubEnv("VITE_DEPLOY_ENV", "production");

      store = new FirestoreStore({ rootStore: mockRootStore });
      store.updateDocument(
        { path: "testDocument/recordId" } as DocumentReference,
        {},
      );
      expect(mockSetDoc).not.toBeCalled();
      // eslint-disable-next-line no-console
      expect(console.log).toBeCalledWith(
        "[IMPERSONATOR IN PROD] Skipping update for: testDocument/recordId with updates {}",
      );
    });

    test("Calls setDoc when user is impersonating in non-prod environment", () => {
      mockRootStore = {
        ...mockRootStore,
        isImpersonating: true,
      } as unknown as RootStore;
      vi.stubEnv("VITE_DEPLOY_ENV", "staging");

      store = new FirestoreStore({ rootStore: mockRootStore });
      store.updateDocument(
        { path: "testDocument/recordId" } as DocumentReference,
        {},
      );
      expect(mockSetDoc).toHaveBeenCalled();
    });

    test("Calls setDoc when user is not impersonating", () => {
      mockRootStore = {
        ...mockRootStore,
        isImpersonating: false,
      } as unknown as RootStore;
      store = new FirestoreStore({ rootStore: mockRootStore });
      store.updateDocument({} as DocumentReference, {});
      expect(mockSetDoc).toBeCalled();
    });
  });

  describe("updateClientUpdatesV2Document", () => {
    beforeEach(() => {
      vi.clearAllMocks();
      vi.spyOn(console, "log");
    });

    test("Does not call updateDocument/updatePerson when user is impersonating in production", () => {
      mockRootStore = {
        ...mockRootStore,
        isImpersonating: true,
      } as unknown as RootStore;
      vi.stubEnv("VITE_DEPLOY_ENV", "production");

      store = new FirestoreStore({ rootStore: mockRootStore });
      store.updateClientUpdatesV2Document(
        "testDocument/recordId",
        { path: "testDocument/recordId" } as DocumentReference,
        {},
      );
      expect(mockSetDoc).not.toBeCalled();
      // eslint-disable-next-line no-console
      expect(console.log).toBeCalledWith(
        "[IMPERSONATOR IN PROD] Skipping update for: testDocument/recordId with updates {}",
      );
    });

    test("Call updateDocument/updatePerson when user is impersonating in non-prod environment", () => {
      mockRootStore = {
        ...mockRootStore,
        isImpersonating: true,
      } as unknown as RootStore;
      vi.stubEnv("VITE_DEPLOY_ENV", "staging");

      store = new FirestoreStore({ rootStore: mockRootStore });
      store.updateClientUpdatesV2Document(
        "testDocument/recordId",
        { path: "testDocument/recordId" } as DocumentReference,
        {},
      );
      expect(mockSetDoc).toHaveBeenCalled();
    });

    test("Does not call updateDocument/updatePerson for Recidiviz user in prod", () => {
      mockRootStore = {
        ...mockRootStore,
        userStore: {
          ...mockRootStore.userStore,
          isRecidivizUser: true,
        },
      } as unknown as RootStore;
      store = new FirestoreStore({ rootStore: mockRootStore });
      vi.stubEnv("VITE_DEPLOY_ENV", "production");

      store.updateClientUpdatesV2Document(
        "testDocument/recordId",
        { path: "testDocument/recordId" } as DocumentReference,
        {},
      );
      expect(mockSetDoc).not.toBeCalled();
      // eslint-disable-next-line no-console
      expect(console.log).toBeCalledWith(
        "Recidiviz user in prod; Skipping update for: testDocument/recordId with updates {}",
      );

      vi.unstubAllEnvs();
    });

    test("Calls setDoc when user is not impersonating", () => {
      mockRootStore = {
        ...mockRootStore,
        isImpersonating: false,
        userStore: { ...mockRootStore.userStore, isRecidivizUser: false },
      } as unknown as RootStore;
      store = new FirestoreStore({ rootStore: mockRootStore });
      store.updateClientUpdatesV2Document("", {} as DocumentReference, {});
      expect(mockSetDoc).toBeCalled();
    });
  });

  describe("firestore updates", () => {
    beforeEach(() => {
      mockRootStore = {
        ...mockRootStore,
        isImpersonating: false,
        userStore: {
          ...mockRootStore.userStore,
          isRecidivizUser: false,
        },
      } as unknown as RootStore;
      mockDoc.mockReturnValue("test-doc-ref");
      mockDeleteField.mockReturnValue("mock-delete-fn");
      mockServerTimestamp.mockReturnValue("mock-timestamp");
      mockArrayUnion.mockImplementation(
        (...elements) => `mock-array-union(${elements})`,
      );
      store = new FirestoreStore({ rootStore: mockRootStore });
    });

    test("updateSupervisionTask", async () => {
      const taskUpdate: SupervisionTaskUpdate = {
        usIdHomeVisit: {
          snoozedBy: "test@test.org",
          snoozeForDays: 7,
          snoozedOn: "2023-01-01",
        },
      };
      await store.updateSupervisionTask("us_ca_123", taskUpdate);

      expect(mockSetDoc.mock.calls).toEqual([
        [
          "test-doc-ref",
          { stateCode: "us_ca" },
          {
            merge: true,
          },
        ],
        [
          "test-doc-ref",
          { ...taskUpdate },
          {
            merge: true,
          },
        ],
      ]);
    });

    test("updateSupervisionTask persists snoozeReason when provided", async () => {
      const taskUpdate: SupervisionTaskUpdate = {
        usIdHomeVisit: {
          snoozedBy: "test@test.org",
          snoozeForDays: 7,
          snoozedOn: "2023-01-01",
          snoozeReason: "Client is currently moving.",
        },
      };
      await store.updateSupervisionTask("us_ca_123", taskUpdate);

      expect(mockSetDoc.mock.calls).toEqual([
        ["test-doc-ref", { stateCode: "us_ca" }, { merge: true }],
        ["test-doc-ref", { ...taskUpdate }, { merge: true }],
      ]);
    });

    test("updatePerson adds stateCode to the person document", async () => {
      await store.updatePerson("us_ca_123", {
        preferredName: "Bob",
      } as Parameters<typeof store.updatePerson>[1]);

      expect(mockSetDoc).toHaveBeenCalledWith(
        "test-doc-ref",
        { stateCode: "us_ca", preferredName: "Bob" },
        { merge: true },
      );
    });

    test("updatePerson adds stateCode when updating preferredContactMethod", async () => {
      await store.updatePerson("us_ca_123", {
        preferredContactMethod: "Call",
      } as Parameters<typeof store.updatePerson>[1]);

      expect(mockSetDoc).toHaveBeenCalledWith(
        "test-doc-ref",
        { stateCode: "us_ca", preferredContactMethod: "Call" },
        { merge: true },
      );
    });

    test("deleteOpportunityDenialAndSnooze", async () => {
      await store.deleteOpportunityDenialAndSnooze(opp);
      expect(mockDoc.mock.calls).toEqual([
        [
          undefined,
          "clientUpdatesV2",
          "us_id_123/clientOpportunityUpdates/LSU",
        ],
        [undefined, "clientUpdatesV2", "us_id_123"],
      ]);

      expect(mockSetDoc.mock.calls).toEqual([
        [
          "test-doc-ref",
          { stateCode: "us_id" },
          {
            merge: true,
          },
        ],
        [
          "test-doc-ref",
          {
            denial: "mock-delete-fn",
            autoSnooze: "mock-delete-fn",
            manualSnooze: "mock-delete-fn",
            stateCode: "US_ID",
          },
          {
            merge: true,
          },
        ],
      ]);
    });

    describe("updateOpportunity", () => {
      test("records the state code and opportunity type on the update document", async () => {
        const updateDocSpy = vi.spyOn(store, "updateClientUpdatesV2Document");

        await store.updateOpportunity(
          { ...opp, type: "LSU" } as unknown as Opportunity,
          {
            lastViewed: { by: "user@domain.gov", date: mockServerTimestamp() },
          },
        );

        expect(updateDocSpy).toHaveBeenCalledWith(
          "us_id_123",
          expect.anything(),
          expect.objectContaining({
            stateCode: "US_ID",
            opportunityType: "LSU",
          }),
        );
      });
    });

    describe("updateOpportunityDenial", () => {
      const testEmail = "test-email";
      const expectedUpdateLog = { by: testEmail, date: "mock-timestamp" };

      test("calls deleteField() for deletion fields set to true", async () => {
        const updateSpy = vi.spyOn(store, "updateOpportunity");
        const update = {
          reasons: ["reason1", "reason2"],
        };

        await store.updateOpportunityDenial(
          testEmail,
          opp,
          opp.person.stateCode,
          update,
          {
            otherReason: true,
            userInput: true,
          },
        );

        expect(updateSpy).toHaveBeenCalledWith(opp, {
          denial: {
            ...update,
            otherReason: "mock-delete-fn",
            userInput: "mock-delete-fn",

            updated: expectedUpdateLog,
          },
          stateCode: "US_ID",
        });
      });

      test("doesn't call deleteField() for false deletion fields", async () => {
        const updateSpy = vi.spyOn(store, "updateOpportunity");
        const update = {
          reasons: ["reason1", "reason2"],
        };

        await store.updateOpportunityDenial(
          testEmail,
          opp,
          opp.person.stateCode,
          update,
          {
            userInput: false,
            otherReason: false,
          },
        );

        expect(updateSpy).toHaveBeenCalledWith(opp, {
          denial: {
            ...update,
            updated: expectedUpdateLog,
          },
          stateCode: "US_ID",
        });
      });

      test("doesn't call deleteField() for when deletionFields is undefined", async () => {
        const updateSpy = vi.spyOn(store, "updateOpportunity");
        const update = {
          reasons: ["reason1", "reason2"],
        };

        await store.updateOpportunityDenial(
          testEmail,
          opp,
          opp.person.stateCode,
          update,
        );

        expect(updateSpy).toHaveBeenCalledWith(opp, {
          denial: {
            ...update,
            updated: expectedUpdateLog,
          },
          stateCode: "US_ID",
        });
      });

      test("Updates opportunity with defined fields from fieldUpdates", async () => {
        const updateSpy = vi.spyOn(store, "updateOpportunity");
        const update = {
          reasons: ["reason1", "reason2", "other"],
          userInput: { reason1: "reason 1 input", reason2: "reason 2 input" },
          otherReason: undefined,
        };

        await store.updateOpportunityDenial(
          testEmail,
          opp,
          opp.person.stateCode,
          update,
        );

        expect(updateSpy).toHaveBeenCalledWith(opp, {
          denial: {
            ...omit(update, "otherReason"),
            updated: expectedUpdateLog,
          },
          stateCode: "US_ID",
        });
      });
    });

    test("updateOpportunityAutoSnooze", async () => {
      const update = {
        snoozeUntil: "2024-01-01",
        snoozedBy: "test-email",
        snoozedOn: "2023-11-10",
      };
      await store.updateOpportunityAutoSnooze(opp, update, false);
      expect(mockDoc.mock.calls).toContainEqual([
        undefined,
        "clientUpdatesV2",
        "us_id_123/clientOpportunityUpdates/LSU",
      ]);
      expect(mockDoc.mock.calls).toContainEqual([
        undefined,
        "clientUpdatesV2",
        "us_id_123",
      ]);

      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        { autoSnooze: update, stateCode: "US_ID" },
        {
          merge: true,
        },
      ]);
    });

    test("updateOpportunityAutoSnooze with delete", async () => {
      const update = {
        snoozeUntil: "2024-01-01",
        snoozedBy: "test-email",
        snoozedOn: "2023-11-10",
      };
      await store.updateOpportunityAutoSnooze(opp, update, true);
      expect(mockDoc.mock.calls).toContainEqual([
        undefined,
        "clientUpdatesV2",
        "us_id_123/clientOpportunityUpdates/LSU",
      ]);
      expect(mockDoc.mock.calls).toContainEqual([
        undefined,
        "clientUpdatesV2",
        "us_id_123",
      ]);

      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        { autoSnooze: "mock-delete-fn", stateCode: "US_ID" },
        {
          merge: true,
        },
      ]);
    });

    test("updateOpportunityManualSnooze", async () => {
      const update = {
        snoozeForDays: 10,
        snoozedBy: "test-email",
        snoozedOn: "2023-11-10",
      };
      await store.updateOpportunityManualSnooze(opp, update, false);
      expect(mockDoc.mock.calls).toContainEqual([
        undefined,
        "clientUpdatesV2",
        "us_id_123/clientOpportunityUpdates/LSU",
      ]);
      expect(mockDoc.mock.calls).toContainEqual([
        undefined,
        "clientUpdatesV2",
        "us_id_123",
      ]);

      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        { manualSnooze: update, stateCode: "US_ID" },
        {
          merge: true,
        },
      ]);
    });

    test("updateOpportunityManualSnooze delete field", async () => {
      const update = {
        snoozeForDays: 10,
        snoozedBy: "test-email",
        snoozedOn: "2023-11-10",
      };
      await store.updateOpportunityManualSnooze(opp, update, true);
      expect(mockDoc.mock.calls).toContainEqual([
        undefined,
        "clientUpdatesV2",
        "us_id_123/clientOpportunityUpdates/LSU",
      ]);
      expect(mockDoc.mock.calls).toContainEqual([
        undefined,
        "clientUpdatesV2",
        "us_id_123",
      ]);

      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        { manualSnooze: "mock-delete-fn", stateCode: "US_ID" },
        {
          merge: true,
        },
      ]);
    });

    test("updateOpportunitySubmitted", async () => {
      await store.updateOpportunitySubmitted(
        "test-email",
        opp,
        opp.person.stateCode,
      );
      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        {
          submitted: {
            by: "test-email",
            date: "mock-timestamp",
          },
          stateCode: "US_ID",
        },
        {
          merge: true,
        },
      ]);
    });

    test("updateAdjudicationStatus", async () => {
      await store.updateAdjudicationStatus("test-email", opp, "Approved");
      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        {
          stateCode: "US_ID",
          adjudicationStatus: {
            adjudicationStatus: "Approved",
            by: "test-email",
            date: "mock-timestamp",
          },
        },
        { merge: true },
      ]);
    });

    test("updateUsIaEarlyDischargeChargesSentToSupervisor puts the charges in review and clears the previous send-back", async () => {
      await store.updateUsIaEarlyDischargeChargesSentToSupervisor(
        "test-email",
        opp,
        ["C1", "C2"],
        { externalId: "OFFICER1", name: "Jane Doe", title: "PO II" },
      );
      const submittedForApproval = {
        by: "test-email",
        date: "mock-timestamp",
        officerDetails: {
          externalId: "OFFICER1",
          name: "Jane Doe",
          title: "PO II",
        },
      };
      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        {
          stateCode: "US_ID",
          charges: {
            C1: {
              iconSubmissionStatus: "SUPERVISOR_REVIEW",
              revisionsRequested: "mock-delete-fn",
              submittedForApproval,
            },
            C2: {
              iconSubmissionStatus: "SUPERVISOR_REVIEW",
              revisionsRequested: "mock-delete-fn",
              submittedForApproval,
            },
          },
        },
        { merge: true },
      ]);
    });

    // The write merges, so a field left out would keep an earlier
    // submitter's value.
    test("updateUsIaEarlyDischargeChargesSentToSupervisor deletes officer details it doesn't have", async () => {
      await store.updateUsIaEarlyDischargeChargesSentToSupervisor(
        "test-email",
        opp,
        ["C1"],
        { externalId: undefined, name: "Jane Doe", title: undefined },
      );
      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        {
          stateCode: "US_ID",
          charges: {
            C1: {
              iconSubmissionStatus: "SUPERVISOR_REVIEW",
              revisionsRequested: "mock-delete-fn",
              submittedForApproval: {
                by: "test-email",
                date: "mock-timestamp",
                officerDetails: {
                  externalId: "mock-delete-fn",
                  name: "Jane Doe",
                  title: "mock-delete-fn",
                },
              },
            },
          },
        },
        { merge: true },
      ]);
    });

    test("updateUsIaEarlyDischargeChargesSentToSupervisor writes empty officer details when it has none", async () => {
      await store.updateUsIaEarlyDischargeChargesSentToSupervisor(
        "test-email",
        opp,
        ["C1"],
        {},
      );
      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        {
          stateCode: "US_ID",
          charges: {
            C1: {
              iconSubmissionStatus: "SUPERVISOR_REVIEW",
              revisionsRequested: "mock-delete-fn",
              submittedForApproval: {
                by: "test-email",
                date: "mock-timestamp",
                officerDetails: {},
              },
            },
          },
        },
        { merge: true },
      ]);
    });

    test("updateUsIaEarlyDischargeChargesSentToSupervisor writes nothing for no charges", async () => {
      await store.updateUsIaEarlyDischargeChargesSentToSupervisor(
        "test-email",
        opp,
        [],
        {},
      );
      expect(mockSetDoc).not.toHaveBeenCalled();
    });

    test("updateUsIaEarlyDischargeChargesApproved records the approver, leaving the status alone", async () => {
      await store.updateUsIaEarlyDischargeChargesApproved(
        "test-email",
        opp,
        ["C1", "C2"],
        { externalId: "SUPERVISOR1", name: "Jo Smith", title: "Supervisor" },
      );
      const approved = {
        by: "test-email",
        date: "mock-timestamp",
        supervisorDetails: {
          externalId: "SUPERVISOR1",
          name: "Jo Smith",
          title: "Supervisor",
        },
      };
      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        {
          stateCode: "US_ID",
          charges: { C1: { approved }, C2: { approved } },
        },
        { merge: true },
      ]);
    });

    // The write merges, so a field left out would keep an earlier
    // approver's value.
    test("updateUsIaEarlyDischargeChargesApproved deletes supervisor details it doesn't have", async () => {
      await store.updateUsIaEarlyDischargeChargesApproved(
        "test-email",
        opp,
        ["C1"],
        { externalId: "SUPERVISOR1", name: "Jo Smith", title: undefined },
      );
      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        {
          stateCode: "US_ID",
          charges: {
            C1: {
              approved: {
                by: "test-email",
                date: "mock-timestamp",
                supervisorDetails: {
                  externalId: "SUPERVISOR1",
                  name: "Jo Smith",
                  title: "mock-delete-fn",
                },
              },
            },
          },
        },
        { merge: true },
      ]);
    });

    test("updateUsIaEarlyDischargeChargesApproved writes empty supervisor details when it has none", async () => {
      await store.updateUsIaEarlyDischargeChargesApproved(
        "test-email",
        opp,
        ["C1"],
        {},
      );
      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        {
          stateCode: "US_ID",
          charges: {
            C1: {
              approved: {
                by: "test-email",
                date: "mock-timestamp",
                supervisorDetails: {},
              },
            },
          },
        },
        { merge: true },
      ]);
    });

    test("updateUsIaEarlyDischargeChargesApproved writes nothing for no charges", async () => {
      await store.updateUsIaEarlyDischargeChargesApproved(
        "test-email",
        opp,
        [],
        {},
      );
      expect(mockSetDoc).not.toHaveBeenCalled();
    });

    test("updateUsIaEarlyDischargeChargesRevisionsRequested", async () => {
      await store.updateUsIaEarlyDischargeChargesRevisionsRequested(
        "test-email",
        opp,
        ["C1", "C2"],
        { externalId: "SUPERVISOR1", name: "Jo Smith", title: "Supervisor" },
        "Add restitution.",
      );
      const charge = {
        iconSubmissionStatus: "REVISIONS_REQUESTED",
        revisionsRequested: {
          by: "test-email",
          date: "mock-timestamp",
          supervisorDetails: {
            externalId: "SUPERVISOR1",
            name: "Jo Smith",
            title: "Supervisor",
          },
          note: "Add restitution.",
        },
      };
      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        { stateCode: "US_ID", charges: { C1: charge, C2: charge } },
        { merge: true },
      ]);
    });

    // The write merges, so a field left out would keep an earlier sender's
    // value.
    test("updateUsIaEarlyDischargeChargesRevisionsRequested deletes supervisor details it doesn't have", async () => {
      await store.updateUsIaEarlyDischargeChargesRevisionsRequested(
        "test-email",
        opp,
        ["C1"],
        { externalId: "SUPERVISOR1", name: undefined, title: undefined },
        "Add restitution.",
      );
      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        {
          stateCode: "US_ID",
          charges: {
            C1: {
              iconSubmissionStatus: "REVISIONS_REQUESTED",
              revisionsRequested: {
                by: "test-email",
                date: "mock-timestamp",
                supervisorDetails: {
                  externalId: "SUPERVISOR1",
                  name: "mock-delete-fn",
                  title: "mock-delete-fn",
                },
                note: "Add restitution.",
              },
            },
          },
        },
        { merge: true },
      ]);
    });

    test("updateUsIaEarlyDischargeChargesRevisionsRequested writes empty supervisor details when it has none", async () => {
      await store.updateUsIaEarlyDischargeChargesRevisionsRequested(
        "test-email",
        opp,
        ["C1"],
        {},
        "Add restitution.",
      );
      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        {
          stateCode: "US_ID",
          charges: {
            C1: {
              iconSubmissionStatus: "REVISIONS_REQUESTED",
              revisionsRequested: {
                by: "test-email",
                date: "mock-timestamp",
                supervisorDetails: {},
                note: "Add restitution.",
              },
            },
          },
        },
        { merge: true },
      ]);
    });

    test("updateUsIaEarlyDischargeChargesRevisionsRequested writes nothing for no charges", async () => {
      await store.updateUsIaEarlyDischargeChargesRevisionsRequested(
        "test-email",
        opp,
        [],
        {},
        "Add restitution.",
      );
      expect(mockSetDoc).not.toHaveBeenCalled();
    });

    test("deleteAdjudicationStatus", async () => {
      await store.deleteAdjudicationStatus(opp);
      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        {
          stateCode: "US_ID",
          adjudicationStatus: "mock-delete-fn",
        },
        { merge: true },
      ]);
    });

    test("deleteOpportunitySubmitted", async () => {
      await store.deleteOpportunitySubmitted(opp);
      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        {
          submitted: "mock-delete-fn",
          stateCode: "US_ID",
        },
        {
          merge: true,
        },
      ]);
    });

    test("updateOpportunityActionHistory without a currentReviewerId", async () => {
      const update = [
        {
          type: "DENIAL" as any,
          actionPlan: "test-plan",
          denialReasons: ["reason1", "reason2"],
          userInput: { reason1: "reason 1 input", reason2: "reason 2 input" },
          requestedSnoozeLength: 30,
          by: "test-officer-email",
          date: mockServerTimestamp(),
          isStale: false,
          supervisorReponse: undefined,
        },
      ];
      await store.updateOpportunityActionHistory({
        opportunity: opp,
        actionHistory: update,
      });
      // arrayUnion() should not be called, and allUniqueReviewerIds should be
      // omitted entirely, since arrayUnion(undefined) is rejected by Firestore.
      expect(mockArrayUnion).not.toHaveBeenCalled();
      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        {
          actionHistory: [
            {
              by: "test-officer-email",
              date: "mock-timestamp",
              type: "DENIAL",
              actionPlan: "test-plan",
              userInput: {
                reason1: "reason 1 input",
                reason2: "reason 2 input",
              },
              denialReasons: ["reason1", "reason2"],
              requestedSnoozeLength: 30,
              isStale: false,
            },
          ],
          currentReviewerId: "mock-delete-fn",
          stateCode: "US_ID",
        },
        {
          merge: true,
        },
      ]);
    });

    test("updateOpportunityActionHistory with a currentReviewerId and currentUserId", async () => {
      const update = [
        {
          type: "APPROVAL" as any,
          reviewerId: "reviewer-1",
          by: "test-officer-email",
          date: mockServerTimestamp(),
          isStale: false,
        },
      ];
      await store.updateOpportunityActionHistory({
        opportunity: opp,
        actionHistory: update,
        currentReviewerId: "reviewer-1",
        currentUserId: "test-user-1",
      });
      expect(mockArrayUnion).toHaveBeenCalledExactlyOnceWith("test-user-1");
      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        {
          actionHistory: [
            {
              by: "test-officer-email",
              date: "mock-timestamp",
              type: "APPROVAL",
              reviewerId: "reviewer-1",
              isStale: false,
            },
          ],
          currentReviewerId: "reviewer-1",
          stateCode: "US_ID",
          allUniqueReviewerIds: "mock-array-union(test-user-1)",
        },
        {
          merge: true,
        },
      ]);
    });

    test("updateOpportunityActionHistory does not duplicate a userId already present in allUniqueReviewerIds", async () => {
      // Simulate Firestore's real arrayUnion semantics (dedupes against the array
      // already stored on the document) instead of the default mock, which just
      // echoes back its arguments.
      const existingReviewerIds = ["test-user-1"];
      mockArrayUnion.mockImplementation((...elements: string[]) => {
        const union = new Set(existingReviewerIds);
        elements.forEach((id) => union.add(id));
        return Array.from(union);
      });

      const update = [
        {
          type: "APPROVAL" as any,
          reviewerId: "reviewer-1",
          by: "test-officer-email",
          date: mockServerTimestamp(),
          isStale: false,
        },
      ];
      await store.updateOpportunityActionHistory({
        opportunity: opp,
        actionHistory: update,
        currentReviewerId: "reviewer-1",
        currentUserId: "test-user-1",
      });

      expect(mockArrayUnion).toHaveBeenCalledExactlyOnceWith("test-user-1");
      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        {
          actionHistory: [
            {
              by: "test-officer-email",
              date: "mock-timestamp",
              type: "APPROVAL",
              reviewerId: "reviewer-1",
              isStale: false,
            },
          ],
          currentReviewerId: "reviewer-1",
          stateCode: "US_ID",
          // test-user-1 was already present, so it appears only once, not twice.
          allUniqueReviewerIds: ["test-user-1"],
        },
        {
          merge: true,
        },
      ]);
    });

    test("deleteOpportunityActionHistory", async () => {
      await store.deleteOpportunityActionHistory(opp);
      expect(mockSetDoc.mock.calls).toContainEqual([
        "test-doc-ref",
        {
          actionHistory: "mock-delete-fn",
          allUniqueReviewerIds: "mock-delete-fn",
          currentReviewerId: "mock-delete-fn",
          stateCode: "US_ID",
        },
        {
          merge: true,
        },
      ]);
    });

    test("updateMilestonesMessages", async () => {
      const milestonesMessagesUpdate: PartialWithFieldValue<MilestonesMessage> =
        {
          status: "IN_PROGRESS",
        };
      await store.updateMilestonesMessages(
        "us_ca_123",
        milestonesMessagesUpdate,
      );
      expect(mockDoc.mock.calls).toEqual([
        [
          undefined,
          "clientUpdatesV2",
          "us_ca_123/milestonesMessages/milestones_01_2022",
        ],
        [undefined, "clientUpdatesV2", "us_ca_123"],
      ]);

      expect(mockSetDoc.mock.calls).toEqual([
        [
          "test-doc-ref",
          { stateCode: "us_ca" },
          {
            merge: true,
          },
        ],
        [
          "test-doc-ref",
          { ...milestonesMessagesUpdate },
          {
            merge: true,
          },
        ],
      ]);
    });

    test("updateForm", async () => {
      const update = { testField: "testValue" };
      const formUpdate: PartialWithFieldValue<FormUpdate<Record<string, any>>> =
        {
          data: {
            update,
          },
        };

      await store.updateForm("us_mi_123", formUpdate, "testForm-common");
      expect(mockDoc.mock.calls).toEqual([
        [
          undefined,
          "clientUpdatesV2",
          "us_mi_123/clientFormUpdates/testForm-common",
        ],
        [undefined, "clientUpdatesV2", "us_mi_123"],
      ]);

      expect(mockSetDoc.mock.calls).toEqual([
        [
          "test-doc-ref",
          { stateCode: "us_mi" },
          {
            merge: true,
          },
        ],
        [
          "test-doc-ref",
          { ...formUpdate },
          {
            merge: true,
          },
        ],
      ]);
    });

    test("updateOpportunity", async () => {
      const opportunityUpdate: PartialWithFieldValue<
        OpportunityUpdateWithForm<Record<string, any>>
      > = {
        completed: {
          update: {},
        },
      };
      await store.updateOpportunity(opp, opportunityUpdate);
      expect(mockDoc.mock.calls).toEqual([
        [
          undefined,
          "clientUpdatesV2",
          "us_id_123/clientOpportunityUpdates/LSU",
        ],
        [undefined, "clientUpdatesV2", "us_id_123"],
      ]);

      expect(mockSetDoc.mock.calls).toEqual([
        [
          "test-doc-ref",
          { stateCode: "us_id" },
          {
            merge: true,
          },
        ],
        [
          "test-doc-ref",
          // Upper-case, unlike the person document above, which uses
          // `recordId.slice(0, 5)`.
          { stateCode: "US_ID", ...opportunityUpdate },
          {
            merge: true,
          },
        ],
      ]);
    });

    test("updateOpportunityLastViewed", () => {
      const userEmail = "user@domain.gov";
      const update = {
        lastViewed: {
          by: userEmail,
          date: "mock-timestamp",
        },
        stateCode: "US_ID",
      };
      store.updateOpportunityLastViewed(userEmail, opp);
      expect(mockDoc.mock.calls).toEqual([
        [
          undefined,
          "clientUpdatesV2",
          "us_id_123/clientOpportunityUpdates/LSU",
        ],
        [undefined, "clientUpdatesV2", "us_id_123"],
      ]);

      expect(mockSetDoc.mock.calls).toEqual([
        [
          "test-doc-ref",
          { stateCode: "us_id" },
          {
            merge: true,
          },
        ],
        [
          "test-doc-ref",
          update,
          {
            merge: true,
          },
        ],
      ]);
    });

    test("updateOpportunityLastViewed with impersonation", () => {
      mockRootStore = {
        ...mockRootStore,
        isImpersonating: true,
      } as unknown as RootStore;

      store = new FirestoreStore({ rootStore: mockRootStore });

      const userEmail = "user@domain.gov";

      const update = {
        lastViewed: {
          by: userEmail,
          date: "mock-timestamp",
        },
        stateCode: "US_ID",
      };
      store.updateOpportunityLastViewed(userEmail, opp);
      expect(mockDoc.mock.calls).toEqual([
        [
          undefined,
          "clientUpdatesV2",
          "us_id_123/clientOpportunityUpdates/LSU",
        ],
        [undefined, "clientUpdatesV2", "us_id_123"],
      ]);

      expect(mockSetDoc.mock.calls).toEqual([
        [
          "test-doc-ref",
          { stateCode: "us_id" },
          {
            merge: true,
          },
        ],
        [
          "test-doc-ref",
          update,
          {
            merge: true,
          },
        ],
      ]);
    });

    test("updateOpportunityLastViewed with impersonation in prod will not set doc", () => {
      mockDoc.mockReturnValue({ path: "test-doc-ref" });

      mockRootStore = {
        ...mockRootStore,
        isImpersonating: true,
      } as unknown as RootStore;
      vi.stubEnv("VITE_DEPLOY_ENV", "production");

      store = new FirestoreStore({ rootStore: mockRootStore });

      const userEmail = "user@domain.gov";

      store.updateOpportunityLastViewed(userEmail, opp);

      expect(mockSetDoc).not.toBeCalled();
      // eslint-disable-next-line no-console
      expect(console.log).toBeCalledWith(
        '[IMPERSONATOR IN PROD] Skipping update for: test-doc-ref with updates {"stateCode":"US_ID","lastViewed":{"by":"user@domain.gov","date":"mock-timestamp"}}',
      );
    });

    test("updateSelectedSearchIds", () => {
      const selectedSearchIds = ["id1", "id2"];
      const userEmail = "user@domain.gov";
      const update = {
        stateCode: "us_ca",
        selectedSearchIds,
        searchAllCaseloads: false,
      };
      store.updateSelectedSearchIds(selectedSearchIds);
      expect(mockDoc.mock.calls).toEqual([
        [undefined, "userUpdates", userEmail],
      ]);

      expect(mockSetDoc.mock.calls).toEqual([
        [
          "test-doc-ref",
          update,
          {
            merge: true,
          },
        ],
      ]);
    });

    test("updateSearchAllCaseloads", () => {
      store.updateSearchAllCaseloads();

      expect(mockSetDoc.mock.calls).toEqual([
        [
          "test-doc-ref",
          { stateCode: "us_ca", searchAllCaseloads: true },
          { merge: true },
        ],
      ]);
    });

    test("updateClientsResidentsViewPreference", () => {
      const userEmail = "user@domain.gov";
      store.updateClientsResidentsViewPreference(false);
      expect(mockDoc.mock.calls).toEqual([
        [undefined, "userUpdates", userEmail],
      ]);

      expect(mockSetDoc.mock.calls).toEqual([
        [
          "test-doc-ref",
          { clientsResidentsShowListView: false },
          {
            merge: true,
          },
        ],
      ]);
    });

    test("updateDismissedOpportunityNotificationIds", () => {
      const dismissedOpportunityNotificationIds = [
        "july_2024_update",
        "june_2023_tip",
      ];
      const userEmail = "user@domain.gov";
      store.updateDismissedOpportunityNotificationIds(
        dismissedOpportunityNotificationIds,
      );
      expect(mockDoc.mock.calls).toEqual([
        [undefined, "userUpdates", userEmail],
      ]);

      expect(mockSetDoc.mock.calls).toEqual([
        [
          "test-doc-ref",
          { dismissedOpportunityNotificationIds },
          {
            merge: true,
          },
        ],
      ]);
    });
  });

  describe("getOpportunityUpdatesForReviewerId", () => {
    test("queries the clientOpportunityUpdates collection group filtered by stateCode and currentReviewerId, populating clientRecordId from the document path", async () => {
      const mockCollectionGroupRef = "clientOpportunityUpdates";
      mockCollectionGroup.mockReturnValue(mockCollectionGroupRef);
      mockWhere.mockImplementation(
        (field: string, op: string, value: unknown) => ({
          field,
          op,
          value,
        }),
      );
      mockQuery.mockImplementation((...args: unknown[]) => args);

      const rawUpdate = {
        stateCode: "US_TX",
        currentReviewerId: "reviewer-1",
      };

      mockGetDocs.mockResolvedValue({
        docs: [
          {
            data: () => rawUpdate,
            ref: { parent: { parent: { id: "us_tx_001" } } },
          },
        ],
      });

      const result = await store.getOpportunityUpdatesForReviewerId(
        "US_TX",
        "reviewer-1",
      );

      expect(mockCollectionGroup).toHaveBeenCalledWith(
        undefined,
        "clientOpportunityUpdates",
      );
      expect(mockQuery).toHaveBeenCalledWith(
        mockCollectionGroupRef,
        { field: "stateCode", op: "==", value: "US_TX" },
        { field: "currentReviewerId", op: "==", value: "reviewer-1" },
      );
      expect(result).toEqual([
        clientOpportunityUpdatesSchema.parse({
          ...rawUpdate,
          clientRecordId: "us_tx_001",
        }),
      ]);
    });
  });

  describe("submittedOpportunityUpdatesQuery", () => {
    test("queries the submitted updates for one opportunity type in one state", () => {
      const mockCollectionGroupRef = "clientOpportunityUpdates";
      mockCollectionGroup.mockReturnValue(mockCollectionGroupRef);
      mockWhere.mockImplementation((field: string, op: string) => ({
        field,
        op,
      }));
      mockQuery.mockImplementation((...args: unknown[]) => args);

      const result = store.submittedOpportunityUpdatesQuery("US_MI", "LSU");

      expect(mockCollectionGroup).toHaveBeenCalledWith(
        undefined,
        "clientOpportunityUpdates",
      );
      expect(result).toEqual([
        mockCollectionGroupRef,
        { field: "stateCode", op: "==" },
        { field: "opportunityType", op: "==" },
        { field: "submitted.date", op: ">" },
      ]);
      expect(mockWhere).toHaveBeenCalledWith("stateCode", "==", "US_MI");
      expect(mockWhere).toHaveBeenCalledWith("opportunityType", "==", "LSU");
    });
  });

  describe("getClientsForRecordIds", () => {
    beforeEach(() => {
      mockGetDocs.mockResolvedValue({ docs: [] });
    });

    const rawClient: RawClientRecord = {
      recordId: "us_id_001",
      personName: {
        givenNames: "BETTY",
        surname: "RUBBLE",
      },
      personExternalId: "001",
      displayId: "d001",
      pseudonymizedId: "p001",
      stateCode: "US_ID",
      officerId: "OFFICER3",
      supervisionType: "PROBATION",
      supervisionLevel: "MEDIUM",
      supervisionLevelStart: "2019-12-20",
      address: "123 Bedrock Lane",
      phoneNumber: "5555555678",
      expirationDate: "2024-12-31",
      allEligibleOpportunities: [],
    };

    test("returns an empty array without querying Firestore when given no record IDs", async () => {
      const result = await store.getClientsForRecordIds([], "US_TX");

      expect(result).toEqual([]);
      expect(mockGetDocs).not.toHaveBeenCalled();
    });

    test("queries clients by document ID and parses the results into ClientRecords", async () => {
      mockDocumentId.mockReturnValue("mock-document-id-field");
      mockWhere.mockImplementation(
        (field: string, op: string, value: unknown) => ({
          field,
          op,
          value,
        }),
      );
      mockQuery.mockImplementation((...args: unknown[]) => args);
      mockGetDocs.mockResolvedValue({
        docs: [
          {
            id: rawClient.recordId,
            data: () => omit(rawClient, "recordId"),
          },
        ],
      });

      const result = await store.getClientsForRecordIds(
        [rawClient.recordId],
        rawClient.stateCode,
      );

      expect(mockWhere).toHaveBeenCalledWith("mock-document-id-field", "in", [
        rawClient.recordId,
      ]);
      expect(result).toEqual([clientRecordSchema.parse(rawClient)]);
    });

    test("never calls getDocs with more than 10 recordIds in a batch", async () => {
      const recordIds = Array.from({ length: 75 }, (_, i) => `record_${i}`);

      await store.getClientsForRecordIds(recordIds, rawClient.stateCode);

      const inQueryBatches = mockWhere.mock.calls
        .filter(([, operator]) => operator === "in")
        .map(([, , batch]) => batch);

      expect(inQueryBatches.length).toBe(8);
      inQueryBatches.forEach((batch) => {
        expect(batch.length).toBeLessThanOrEqual(10);
      });
      expect(inQueryBatches.flat()).toEqual(recordIds);
      expect(mockGetDocs).toHaveBeenCalledTimes(8);
    });
  });

  describe("getResidentByPersonExternalId", () => {
    const rawResident: RawWorkflowsResidentRecord = {
      recordId: "us_xx_res001",
      personName: {
        givenNames: "Carmen",
        surname: "Reyes",
      },
      personExternalId: "RES001",
      displayId: "dRES001",
      pseudonymizedId: "anonres001",
      stateCode: "US_CA",
      allEligibleOpportunities: [],
      metadata: { stateCode: "US_CA" },
    };

    beforeEach(() => {
      mockWhere.mockImplementation(
        (field: string, op: string, value: unknown) => ({
          field,
          op,
          value,
        }),
      );
      mockQuery.mockImplementation((...args: unknown[]) => args);
    });

    test("queries residents by personExternalId + stateCode and parses the result", async () => {
      mockGetDocs.mockResolvedValue({
        docs: [
          {
            id: rawResident.recordId,
            exists: () => true,
            data: () => omit(rawResident, "recordId"),
          },
        ],
      });

      const result = await store.getResidentByPersonExternalId(
        "US_CA",
        "RES001",
      );

      expect(mockWhere).toHaveBeenCalledWith(
        "personExternalId",
        "==",
        "RES001",
      );
      expect(mockWhere).toHaveBeenCalledWith("stateCode", "==", "US_CA");
      expect(result).toEqual(workflowsResidentRecordSchema.parse(rawResident));
    });

    test("resolves undefined without throwing when there is no matching Resident doc", async () => {
      mockGetDocs.mockResolvedValue({ docs: [] });

      const result = await store.getResidentByPersonExternalId(
        "US_CA",
        "UNKNOWN",
      );

      expect(result).toBeUndefined();
    });
  });

  describe("getResident", () => {
    test("resolves undefined without throwing when there is no matching Resident doc", async () => {
      mockGetDocs.mockResolvedValue({ docs: [] });

      const result = await store.getResident("anonunknown", "US_XX");

      expect(result).toBeUndefined();
    });
  });

  describe("getClient", () => {
    test("resolves undefined without throwing when there is no matching Client doc", async () => {
      mockGetDocs.mockResolvedValue({ docs: [] });

      const result = await store.getClient("anonunknown", "US_XX");

      expect(result).toBeUndefined();
    });
  });

  describe("getResidentsForState", () => {
    const rawResident1: RawWorkflowsResidentRecord = {
      recordId: "us_id_res001",
      personName: { givenNames: "Andre", surname: "Hall" },
      personExternalId: "RES001",
      displayId: "dRES001",
      pseudonymizedId: "anonres001",
      stateCode: "US_ID",
      allEligibleOpportunities: [],
      metadata: { stateCode: "US_ID", crcFacilities: [] },
    };
    const rawResident2: RawWorkflowsResidentRecord = {
      recordId: "us_id_res002",
      personName: { givenNames: "Antonio", surname: "Martin" },
      personExternalId: "RES002",
      displayId: "dRES002",
      pseudonymizedId: "anonres002",
      stateCode: "US_ID",
      allEligibleOpportunities: [],
      metadata: { stateCode: "US_ID", crcFacilities: [] },
    };

    beforeEach(() => {
      mockWhere.mockImplementation(
        (field: string, op: string, value: unknown) => ({ field, op, value }),
      );
      mockQuery.mockImplementation((...args: unknown[]) => args);
    });

    test("queries residents by stateCode and parses every result", async () => {
      mockGetDocs.mockResolvedValue({
        docs: [
          {
            id: rawResident1.recordId,
            data: () => omit(rawResident1, "recordId"),
          },
          {
            id: rawResident2.recordId,
            data: () => omit(rawResident2, "recordId"),
          },
        ],
      });

      const result = await store.getResidentsForState("US_ID");

      expect(mockWhere).toHaveBeenCalledWith("stateCode", "==", "US_ID");
      expect(result).toEqual([
        workflowsResidentRecordSchema.parse(rawResident1),
        workflowsResidentRecordSchema.parse(rawResident2),
      ]);
    });

    test("skips a doc that fails to parse instead of throwing", async () => {
      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);
      mockGetDocs.mockResolvedValue({
        docs: [
          {
            id: rawResident1.recordId,
            data: () => omit(rawResident1, "recordId"),
          },
          // Missing required fields -- fails schema validation.
          { id: "malformed", data: () => ({ stateCode: "US_ID" }) },
        ],
      });

      const result = await store.getResidentsForState("US_ID");

      expect(result).toEqual([
        workflowsResidentRecordSchema.parse(rawResident1),
      ]);
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining("malformed"),
      );
    });

    test("adds a range constraint on the given field when dateRange is passed", async () => {
      mockGetDocs.mockResolvedValue({ docs: [] });

      await store.getResidentsForState("US_ID", {
        field: "nextParoleHearingDate",
        startDateInclusive: "2026-05-01",
        endDateInclusive: "2026-05-15",
      });

      expect(mockWhere).toHaveBeenCalledWith("stateCode", "==", "US_ID");
      expect(mockWhere).toHaveBeenCalledWith(
        "nextParoleHearingDate",
        ">=",
        "2026-05-01",
      );
      expect(mockWhere).toHaveBeenCalledWith(
        "nextParoleHearingDate",
        "<=",
        "2026-05-15",
      );
    });

    test("adds no range constraint when dateRange is omitted", async () => {
      mockGetDocs.mockResolvedValue({ docs: [] });

      await store.getResidentsForState("US_ID");

      expect(mockWhere).toHaveBeenCalledTimes(1);
      expect(mockWhere).toHaveBeenCalledWith("stateCode", "==", "US_ID");
    });
  });

  describe("getResidentsForFacilities", () => {
    beforeEach(() => {
      mockWhere.mockImplementation(
        (field: string, op: string, value: unknown) => ({ field, op, value }),
      );
      mockQuery.mockImplementation((...args: unknown[]) => args);
      mockGetDocs.mockResolvedValue({ docs: [] });
    });

    test("returns an empty array without querying Firestore when given no facility IDs", async () => {
      const result = await store.getResidentsForFacilities([], "US_CO");

      expect(result).toEqual([]);
      expect(mockGetDocs).not.toHaveBeenCalled();
    });

    test("queries by facilityId in batches of at most 10", async () => {
      const facilityIds = Array.from({ length: 25 }, (_, i) => `FAC_${i}`);

      await store.getResidentsForFacilities(facilityIds, "US_CO");

      const facilityBatches = mockWhere.mock.calls
        .filter(([field, op]) => field === "facilityId" && op === "in")
        .map(([, , batch]) => batch);
      expect(facilityBatches.map((batch) => batch.length)).toEqual([10, 10, 5]);
      expect(facilityBatches.flat()).toEqual(facilityIds);
      expect(mockWhere).toHaveBeenCalledWith("stateCode", "==", "US_CO");
    });
  });

  describe("getIncarcerationFacilities", () => {
    beforeEach(() => {
      mockWhere.mockImplementation(
        (field: string, op: string, value: unknown) => ({ field, op, value }),
      );
      mockQuery.mockImplementation((...args: unknown[]) => args);
    });

    test("queries the state's facilityId locations and parses them", async () => {
      const location = {
        stateCode: "US_CO",
        system: "INCARCERATION",
        idType: "facilityId",
        locationId: "SCF",
        name: "Sterling Correctional Facility",
      };
      mockGetDocs.mockResolvedValue({
        docs: [{ id: "US_CO_SCF", data: () => location }],
      });

      const result = await store.getIncarcerationFacilities("US_CO");

      expect(mockWhere).toHaveBeenCalledWith("stateCode", "==", "US_CO");
      expect(mockWhere).toHaveBeenCalledWith("idType", "==", "facilityId");
      expect(result).toEqual([location]);
    });

    test("skips a doc that fails to parse instead of throwing", async () => {
      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => undefined);
      const location = {
        stateCode: "US_CO",
        system: "INCARCERATION",
        idType: "facilityId",
        locationId: "SCF",
        name: "Sterling Correctional Facility",
      };
      mockGetDocs.mockResolvedValue({
        docs: [
          { id: "US_CO_SCF", data: () => location },
          // An idType outside the schema's enum fails validation.
          {
            id: "US_CO_MALFORMED",
            data: () => ({ ...location, idType: "unknownIdType" }),
          },
        ],
      });

      const result = await store.getIncarcerationFacilities("US_CO");

      expect(result).toEqual([location]);
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.stringContaining("US_CO_MALFORMED"),
      );
    });
  });

  describe("updateSnoozeCompanions", () => {
    test("Should verify if a snooze triggers companion snoozes and update snooze companions with provided changes", async () => {
      const mockCompanionOpportunities = [
        { type: "type1" },
        { type: "type2" },
      ] as unknown as Opportunity[];

      const mockOpportunity = {
        config: {
          snoozeCompanionOpportunityTypes: ["type1", "type2"],
        },
        snoozeCompanionOpportunities: mockCompanionOpportunities,
      } as unknown as Opportunity;

      store = new FirestoreStore({ rootStore: mockRootStore });

      const updateSpy = vi
        .spyOn(store, "updateOpportunity")
        .mockResolvedValue();

      const changes = {
        manualSnooze: {
          snoozeForDays: 7,
          snoozedBy: "test-user",
          snoozedOn: "2025-04-10",
        },
      };

      await store.updateSnoozeCompanions(mockOpportunity, changes);

      expect(updateSpy).toHaveBeenCalledTimes(2);
      expect(updateSpy).toHaveBeenCalledWith(
        mockCompanionOpportunities[0],
        changes,
      );
      expect(updateSpy).toHaveBeenCalledWith(
        mockCompanionOpportunities[1],
        changes,
      );
    });

    test("Should update companion snoozes when updateOpportunityAutoSnooze is called", async () => {
      const mockCompanionOpportunities = [
        { type: "type1" },
        { type: "type2" },
      ] as unknown as Opportunity[];

      const mockOpportunity = {
        config: {
          snoozeCompanionOpportunityTypes: ["type1", "type2"],
        },
        person: { recordId: "us_id_123", stateCode: "US_ID" },
        snoozeCompanionOpportunities: mockCompanionOpportunities,
      } as unknown as Opportunity;

      store = new FirestoreStore({ rootStore: mockRootStore });

      const updateSpy = vi
        .spyOn(store, "updateOpportunity")
        .mockResolvedValue();

      const snoozeUpdate = {
        snoozeUntil: "2025-04-20",
        snoozedBy: "test-user",
        snoozedOn: "2025-04-10",
      };

      await store.updateOpportunityAutoSnooze(
        mockOpportunity,
        snoozeUpdate,
        false,
      );

      expect(updateSpy).toHaveBeenCalledTimes(3); // 1 for the main opportunity, 2 for companions
      expect(updateSpy).toHaveBeenCalledWith(mockCompanionOpportunities[0], {
        autoSnooze: snoozeUpdate,
        stateCode: "US_ID",
      });
      expect(updateSpy).toHaveBeenCalledWith(mockCompanionOpportunities[1], {
        autoSnooze: snoozeUpdate,
        stateCode: "US_ID",
      });
    });

    test("Should update companion snoozes when updateOpportunityManualSnooze is called", async () => {
      const mockCompanionOpportunities = [
        { type: "type1" },
      ] as unknown as Opportunity[];

      const mockOpportunity = {
        person: { recordId: "us_id_123", stateCode: "US_ID" },
        config: {
          snoozeCompanionOpportunityTypes: ["type1"],
        },
        snoozeCompanionOpportunities: mockCompanionOpportunities,
      } as unknown as Opportunity;

      store = new FirestoreStore({ rootStore: mockRootStore });

      const updateSpy = vi
        .spyOn(store, "updateOpportunity")
        .mockResolvedValue();

      const snoozeUpdate = {
        snoozeForDays: 10,
        snoozedBy: "test-user",
        snoozedOn: "2025-04-10",
      };

      await store.updateOpportunityManualSnooze(
        mockOpportunity,
        snoozeUpdate,
        false,
      );

      expect(updateSpy).toHaveBeenCalledTimes(2); // 1 for the main opportunity, 1 for the companion
      expect(updateSpy).toHaveBeenCalledWith(mockCompanionOpportunities[0], {
        manualSnooze: snoozeUpdate,
        stateCode: "US_ID",
      });
    });

    test("Should update companion snoozes when updateOpportunityDenial is called", async () => {
      const mockCompanionOpportunities = [
        { type: "type1" },
        { type: "type2" },
      ] as unknown as Opportunity[];

      const mockOpportunity = {
        config: {
          snoozeCompanionOpportunityTypes: ["type1", "type2"],
        },
        snoozeCompanionOpportunities: mockCompanionOpportunities,
      } as unknown as Opportunity;

      store = new FirestoreStore({ rootStore: mockRootStore });

      const updateSpy = vi
        .spyOn(store, "updateOpportunity")
        .mockResolvedValue();

      const denialUpdate = {
        reasons: ["reason1"],
        userInput: { reason1: "user input for reason 1" },
        otherReason: "other",
      };
      mockServerTimestamp.mockReturnValue("mock-timestamp");

      await store.updateOpportunityDenial(
        "test-user",
        mockOpportunity,
        opp.person.stateCode,
        denialUpdate,
      );

      expect(updateSpy).toHaveBeenCalledTimes(3); // 1 for the main opportunity, 2 for companions
      expect(updateSpy).toHaveBeenCalledWith(mockCompanionOpportunities[0], {
        denial: {
          ...denialUpdate,
          updated: { by: "test-user", date: "mock-timestamp" },
        },
        stateCode: "US_ID",
      });
      expect(updateSpy).toHaveBeenCalledWith(mockCompanionOpportunities[1], {
        denial: {
          ...denialUpdate,
          updated: { by: "test-user", date: "mock-timestamp" },
        },
        stateCode: "US_ID",
      });
    });
  });
});
