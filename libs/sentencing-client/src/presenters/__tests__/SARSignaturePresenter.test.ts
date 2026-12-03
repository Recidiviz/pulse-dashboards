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

import { SARDetailsFixture, StaffInfoFixture } from "../../api/offlineFixtures";
import { SentencingStore } from "../../datastores/SentencingStore";
import {
  SAR_LOCKED_TOAST_ID,
  SARDetailsPresenter,
} from "../SARDetailsPresenter";
import {
  createSARDetailsPresenter,
  mockSARLocksAfterLoad,
  sarId,
  trpcError,
} from "./sarPresenterTestUtils";

vi.mock("react-hot-toast", () => ({ default: vi.fn() }));

let sentencingStore: SentencingStore;
let presenter: SARDetailsPresenter;

beforeEach(() => {
  ({ sentencingStore, presenter } = createSARDetailsPresenter());
});

afterEach(() => {
  presenter.dispose();
  vi.restoreAllMocks();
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

      expect(presenter.signatures.isAssigneesDistrictSupervisor).toBe(expected);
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

      await presenter.signatures[method]("Jane Doe", "Some Title");

      expect(sentencingStore.apiClient.signSAR).toHaveBeenCalledExactlyOnceWith(
        { id: sarId, role, signature: "Jane Doe", title: "Some Title" },
      );
      expect(presenter.signatures[signatureData]).toEqual({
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

      await presenter.signatures[method]("Jane Doe", "Some Title");

      expect(sentencingStore.apiClient.signSAR).not.toHaveBeenCalled();
      expect(presenter.signatures[signatureData].signature).toBeNull();
    },
  );
});

describe("signing a report that locked after the page loaded", () => {
  const lockDate = new Date("2026-11-18");

  beforeEach(async () => {
    vi.mocked(toast).mockClear();
    mockSARLocksAfterLoad(sentencingStore, lockDate);
    await presenter.hydrate();
    expect(presenter.isLocked).toBe(false);
  });

  it("reloads a report that locked while a signature was saving", async () => {
    vi.spyOn(sentencingStore.apiClient, "signSAR").mockRejectedValue(
      trpcError("CONFLICT"),
    );

    await expect(
      presenter.signatures.signOfficer("Jane Doe", "Some Title"),
    ).resolves.toBeUndefined();

    expect(sentencingStore.apiClient.getSARDetails).toHaveBeenCalledTimes(2);
    expect(presenter.isLocked).toBe(true);
    expect(presenter.signatures.officerSignatureData.signature).toBeNull();
    expect(toast).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ id: SAR_LOCKED_TOAST_ID }),
    );
  });

  it("rethrows any other error so the caller rolls back", async () => {
    vi.spyOn(sentencingStore.apiClient, "signSAR").mockRejectedValue(
      trpcError("INTERNAL_SERVER_ERROR"),
    );

    await expect(
      presenter.signatures.signOfficer("Jane Doe", "Some Title"),
    ).rejects.toBeInstanceOf(TRPCClientError);

    expect(presenter.signatures.officerSignatureData.signature).toBeNull();
    expect(sentencingStore.apiClient.getSARDetails).toHaveBeenCalledTimes(1);
    expect(toast).not.toHaveBeenCalled();
  });
});
