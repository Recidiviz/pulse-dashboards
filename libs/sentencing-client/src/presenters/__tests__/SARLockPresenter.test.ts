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

import { configure, runInAction } from "mobx";
import toast from "react-hot-toast";

import { SAR, Staff, StaffSAR } from "../../api";
import { SARDetailsFixture } from "../../api/offlineFixtures";
import { downloadSARPdf } from "../../components/Summary/SARPdfTemplate";
import { SentencingStore } from "../../datastores/SentencingStore";
import { SARDetailsPresenter } from "../SARDetailsPresenter";
import {
  createSARDetailsPresenter,
  sarId,
  signInAs,
  trpcError,
} from "./sarPresenterTestUtils";

vi.mock("react-hot-toast", () => ({ default: vi.fn() }));

vi.mock("../../components/Summary/SARPdfTemplate", () => ({
  downloadSARPdf: vi.fn(),
}));

const lockedAt = new Date("2026-03-01T15:00:00.000Z");

let sentencingStore: SentencingStore;
let presenter: SARDetailsPresenter;

// Loads a copy of the SAR fixture, so a lock or unlock applied to the loaded
// SAR doesn't change the shared fixture.
async function loadSAR(overrides: Partial<SAR> = {}) {
  vi.mocked(sentencingStore.apiClient.getSARDetails).mockResolvedValue({
    ...SARDetailsFixture[sarId],
    ...overrides,
  });
  await presenter.hydrate();
}

beforeAll(() => {
  // Lets the tests stub isReadyForDownload, activity.downloadClicked and
  // activeFeatureVariants.
  configure({ safeDescriptors: false });
});

afterAll(() => {
  configure({ safeDescriptors: true });
});

beforeEach(() => {
  ({ sentencingStore, presenter } = createSARDetailsPresenter());
  signInAs(sentencingStore);
  vi.spyOn(sentencingStore.apiClient, "lockSAR").mockResolvedValue({
    lockedAt,
    isManuallyUnlocked: false,
  });
  vi.spyOn(sentencingStore.apiClient, "unlockSAR").mockResolvedValue({
    lockedAt: null,
    isManuallyUnlocked: true,
  });
  vi.spyOn(sentencingStore.apiClient, "recordSARDownloaded").mockResolvedValue(
    undefined,
  );
  vi.spyOn(presenter, "isReadyForDownload", "get").mockReturnValue(true);
  enableLocking(true);
});

function enableLocking(enabled: boolean) {
  vi.spyOn(sentencingStore, "activeFeatureVariants", "get").mockReturnValue(
    enabled ? { SARLocking: {} } : {},
  );
}

afterEach(() => {
  presenter.dispose();
  vi.restoreAllMocks();
  vi.mocked(downloadSARPdf).mockReset();
  vi.mocked(toast).mockReset();
});

// Makes the PDF download wait until the returned function is called.
function holdDownload() {
  let finishDownload: (() => void) | undefined;
  vi.mocked(downloadSARPdf).mockReturnValue(
    new Promise<void>((resolve) => {
      finishDownload = resolve;
    }),
  );
  return () => finishDownload?.();
}

// Makes the unlock wait until the returned function is called.
function holdUnlock() {
  let finishUnlock: (() => void) | undefined;
  vi.mocked(sentencingStore.apiClient.unlockSAR).mockReturnValue(
    new Promise((resolve) => {
      finishUnlock = () =>
        resolve({ lockedAt: null, isManuallyUnlocked: true });
    }),
  );
  return () => finishUnlock?.();
}

describe("downloadAndLock", () => {
  test("downloads the PDF, then locks the report", async () => {
    await loadSAR({ lockedAt: null, isManuallyUnlocked: true });

    await presenter.lock.downloadAndLock();

    expect(downloadSARPdf).toHaveBeenCalledWith(
      presenter.SARData,
      sentencingStore.activeFeatureVariants,
      presenter.insightResponse,
      presenter.lock.fileName,
    );
    expect(sentencingStore.apiClient.lockSAR).toHaveBeenCalledWith(sarId);
    // lockSAR logs this download, so the app doesn't log it separately.
    expect(
      sentencingStore.apiClient.recordSARDownloaded,
    ).not.toHaveBeenCalled();
    expect(presenter.isLocked).toBe(true);
    expect(presenter.SARData?.lockedAt).toEqual(lockedAt);
    expect(presenter.lock.isManuallyUnlocked).toBe(false);
  });

  test("doesn't lock the report when locking is turned off", async () => {
    enableLocking(false);
    await loadSAR({ lockedAt: null });

    await presenter.lock.downloadAndLock();

    expect(downloadSARPdf).toHaveBeenCalledOnce();
    expect(sentencingStore.apiClient.lockSAR).not.toHaveBeenCalled();
    expect(sentencingStore.apiClient.recordSARDownloaded).toHaveBeenCalledWith(
      sarId,
    );
    expect(presenter.isLocked).toBe(false);
  });

  test("downloads a report that's already locked without locking it again", async () => {
    const originalLockedAt = new Date("2026-01-01T00:00:00.000Z");
    await loadSAR({ lockedAt: originalLockedAt });

    await presenter.lock.downloadAndLock();

    expect(downloadSARPdf).toHaveBeenCalledOnce();
    expect(sentencingStore.apiClient.lockSAR).not.toHaveBeenCalled();
    expect(sentencingStore.apiClient.recordSARDownloaded).toHaveBeenCalledWith(
      sarId,
    );
    expect(presenter.SARData?.lockedAt).toEqual(originalLockedAt);
  });

  test("only logs the download for a user who can't lock the report", async () => {
    signInAs(sentencingStore, { pseudonymizedId: "OTHER-PO" });
    await loadSAR({ lockedAt: null });

    await presenter.lock.downloadAndLock();

    expect(sentencingStore.apiClient.lockSAR).not.toHaveBeenCalled();
    expect(sentencingStore.apiClient.recordSARDownloaded).toHaveBeenCalledWith(
      sarId,
    );
    expect(toast).not.toHaveBeenCalled();
    expect(presenter.isLocked).toBe(false);
  });

  test("doesn't lock the report when the PDF fails to download", async () => {
    await loadSAR({ lockedAt: null });
    vi.mocked(downloadSARPdf).mockRejectedValue(new Error("Render failed"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await presenter.lock.downloadAndLock();

    expect(sentencingStore.apiClient.lockSAR).not.toHaveBeenCalled();
    expect(
      sentencingStore.apiClient.recordSARDownloaded,
    ).not.toHaveBeenCalled();
    expect(presenter.isLocked).toBe(false);
    expect(presenter.lock.isDownloading).toBe(false);
  });

  test("tracks the click even when the PDF fails to download", async () => {
    await loadSAR();
    vi.mocked(downloadSARPdf).mockRejectedValue(new Error("Render failed"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const track = vi.spyOn(presenter.activity, "downloadClicked");

    await presenter.lock.downloadAndLock();

    expect(track).toHaveBeenCalledOnce();
  });

  test("can't download again until the download and lock finish", async () => {
    await loadSAR({ lockedAt: null });
    const finishDownload = holdDownload();

    const download = presenter.lock.downloadAndLock();
    expect(presenter.lock.isDownloading).toBe(true);
    expect(presenter.lock.canDownload).toBe(false);

    await presenter.lock.downloadAndLock();
    expect(downloadSARPdf).toHaveBeenCalledOnce();

    finishDownload();
    await download;
    expect(presenter.lock.isDownloading).toBe(false);
    expect(presenter.lock.canDownload).toBe(true);
  });

  test("doesn't download a report that isn't ready", async () => {
    await loadSAR({ lockedAt: null });
    vi.spyOn(presenter, "isReadyForDownload", "get").mockReturnValue(false);

    await presenter.lock.downloadAndLock();

    expect(downloadSARPdf).not.toHaveBeenCalled();
    expect(sentencingStore.apiClient.lockSAR).not.toHaveBeenCalled();
  });

  test("tells the user when the PDF downloaded but the report couldn't be locked", async () => {
    await loadSAR({ lockedAt: null });
    vi.mocked(sentencingStore.apiClient.lockSAR).mockRejectedValue(
      trpcError("INTERNAL_SERVER_ERROR"),
    );
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await presenter.lock.downloadAndLock();

    expect(toast).toHaveBeenCalledOnce();
    expect(sentencingStore.apiClient.recordSARDownloaded).toHaveBeenCalledWith(
      sarId,
    );
    expect(presenter.isLocked).toBe(false);
    expect(presenter.lock.isDownloading).toBe(false);
  });
});

describe("moving between the active list and Archived", () => {
  const completionDate = new Date("2026-02-15");

  // Puts the report in the signed-in user's dashboard list, as if they had
  // opened it from the dashboard, and returns a function that reads the row
  // back. MobX stores a copy of the row, so the test reads it from the store.
  function addToDashboard(isManuallyUnlocked: boolean) {
    const { staffStore } = sentencingStore;
    runInAction(() => {
      staffStore.staffInfo = {
        ...staffStore.staffInfo,
        sentencingAssessmentReports: [
          { id: sarId, isManuallyUnlocked } as StaffSAR,
        ],
      } as Staff;
    });
    return () =>
      staffStore.staffInfo?.sentencingAssessmentReports.find(
        (sar) => sar.id === sarId,
      );
  }

  test("says it's back in Archived once downloading it locks it", async () => {
    await loadSAR({ lockedAt: null, isManuallyUnlocked: true, completionDate });

    await presenter.lock.downloadAndLock();

    expect(toast).toHaveBeenCalledWith(
      "Downloaded. This report is locked and back in Archived.",
    );
  });

  test("doesn't say it's back in Archived for a report that was never archived", async () => {
    await loadSAR({
      lockedAt: null,
      isManuallyUnlocked: true,
      completionDate: null,
    });

    await presenter.lock.downloadAndLock();

    expect(toast).not.toHaveBeenCalled();
  });

  test("moves back to Archived on the dashboard once downloading it locks it", async () => {
    await loadSAR({ lockedAt: null, isManuallyUnlocked: true, completionDate });
    const dashboardRow = addToDashboard(true);

    await presenter.lock.downloadAndLock();

    expect(dashboardRow()?.isManuallyUnlocked).toBe(false);
  });

  test("'Keep as is and download' leaves a locked archived report in Archived", async () => {
    await loadSAR({ lockedAt, isManuallyUnlocked: false, completionDate });
    const dashboardRow = addToDashboard(false);

    await presenter.lock.download();

    expect(sentencingStore.apiClient.lockSAR).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
    expect(dashboardRow()?.isManuallyUnlocked).toBe(false);
  });

  test("moves to the active list on the dashboard once it's unlocked", async () => {
    await loadSAR({ lockedAt, isManuallyUnlocked: false, completionDate });
    const dashboardRow = addToDashboard(false);

    await presenter.lock.unlock();

    expect(dashboardRow()?.isManuallyUnlocked).toBe(true);
  });
});

describe("download", () => {
  test("downloads the PDF without locking the report", async () => {
    await loadSAR({ lockedAt: null });

    await presenter.lock.download();

    expect(downloadSARPdf).toHaveBeenCalledOnce();
    expect(sentencingStore.apiClient.lockSAR).not.toHaveBeenCalled();
    expect(presenter.isLocked).toBe(false);
  });

  test("logs the download of a locked report", async () => {
    await loadSAR({ lockedAt });

    await presenter.lock.download();

    expect(sentencingStore.apiClient.recordSARDownloaded).toHaveBeenCalledWith(
      sarId,
    );
  });
});

describe("unlock", () => {
  test("unlocks a locked report and marks it as unlocked by the user", async () => {
    await loadSAR({ lockedAt, isManuallyUnlocked: false });

    await presenter.lock.unlock();

    expect(sentencingStore.apiClient.unlockSAR).toHaveBeenCalledWith(sarId);
    expect(presenter.isLocked).toBe(false);
    expect(presenter.lock.isManuallyUnlocked).toBe(true);
  });

  test("can't unlock while a download is running", async () => {
    await loadSAR({ lockedAt, isManuallyUnlocked: false });
    const finishDownload = holdDownload();

    const download = presenter.lock.download();
    expect(presenter.lock.canUnlock).toBe(false);

    await presenter.lock.unlock();
    expect(sentencingStore.apiClient.unlockSAR).not.toHaveBeenCalled();

    finishDownload();
    await download;
    expect(presenter.lock.canUnlock).toBe(true);
    expect(presenter.isLocked).toBe(true);
  });

  test("can't download or unlock again until the unlock finishes", async () => {
    await loadSAR({ lockedAt, isManuallyUnlocked: false });
    const finishUnlock = holdUnlock();

    const unlock = presenter.lock.unlock();
    expect(presenter.lock.isUnlocking).toBe(true);
    expect(presenter.lock.canDownload).toBe(false);
    expect(presenter.lock.canUnlock).toBe(false);

    await presenter.lock.download();
    await presenter.lock.unlock();
    expect(downloadSARPdf).not.toHaveBeenCalled();
    expect(sentencingStore.apiClient.unlockSAR).toHaveBeenCalledOnce();

    finishUnlock();
    await unlock;
    expect(presenter.lock.isUnlocking).toBe(false);
    expect(presenter.lock.canDownload).toBe(true);
    expect(presenter.isLocked).toBe(false);
  });

  test("keeps the report locked and tells the user when the unlock fails", async () => {
    await loadSAR({ lockedAt, isManuallyUnlocked: false });
    vi.mocked(sentencingStore.apiClient.unlockSAR).mockRejectedValue(
      trpcError("INTERNAL_SERVER_ERROR"),
    );
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await presenter.lock.unlock();

    expect(toast).toHaveBeenCalledOnce();
    expect(presenter.isLocked).toBe(true);
    expect(presenter.lock.isManuallyUnlocked).toBe(false);
  });

  test("can't unlock for a user who can't lock the report", async () => {
    signInAs(sentencingStore, { pseudonymizedId: "OTHER-PO" });
    await loadSAR({ lockedAt, isManuallyUnlocked: false });

    expect(presenter.lock.canUnlock).toBe(false);
    await presenter.lock.unlock();

    expect(sentencingStore.apiClient.unlockSAR).not.toHaveBeenCalled();
    expect(presenter.isLocked).toBe(true);
  });

  test("does nothing for a report that isn't locked", async () => {
    await loadSAR({ lockedAt: null });

    await presenter.lock.unlock();

    expect(sentencingStore.apiClient.unlockSAR).not.toHaveBeenCalled();
    expect(presenter.lock.isManuallyUnlocked).toBe(false);
  });
});

describe("canLock", () => {
  const assignee = SARDetailsFixture[sarId].staff;

  test.each([
    ["is true for the assignee", {}, true],
    [
      "is true for the assignee's district supervisor",
      {
        pseudonymizedId: "SUPERVISOR",
        supervisedDistrictId: assignee?.districtId ?? null,
      },
      true,
    ],
    ["is false for any other PO", { pseudonymizedId: "OTHER-PO" }, false],
  ] as const)("%s", async (_, staffOverrides, expected) => {
    signInAs(sentencingStore, staffOverrides);
    await loadSAR({ lockedAt });

    expect(presenter.lock.canLock).toBe(expected);
  });

  test("is true for a Recidiviz user", async () => {
    signInAs(sentencingStore, { pseudonymizedId: "OTHER-PO" });
    sentencingStore.rootStore.userStore.isRecidivizUser = true;
    await loadSAR({ lockedAt });

    expect(presenter.lock.canLock).toBe(true);
  });
});

describe("showDownloaded", () => {
  test("is true for a locked report", async () => {
    await loadSAR({ lockedAt });

    expect(presenter.lock.showDownloaded).toBe(true);
  });

  test("is false for a locked report that isn't ready to download", async () => {
    vi.spyOn(presenter, "isReadyForDownload", "get").mockReturnValue(false);
    await loadSAR({ lockedAt });

    expect(presenter.lock.showDownloaded).toBe(false);
  });

  test("is false for an unlocked report", async () => {
    await loadSAR({ lockedAt: null });

    expect(presenter.lock.showDownloaded).toBe(false);
  });

  test("is false when locking is turned off", async () => {
    enableLocking(false);
    await loadSAR({ lockedAt });

    expect(presenter.lock.showDownloaded).toBe(false);
  });
});
