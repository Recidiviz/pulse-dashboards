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

import { makeAutoObservable, runInAction } from "mobx";
import toast from "react-hot-toast";

import { isSARArchived } from "~@sentencing/trpc-types";

import { SAR } from "../api";
import { downloadSARPdf } from "../components/Summary/SARPdfTemplate";
import { ERROR_TOAST_DURATION } from "../datastores/constants";
import { SARDetailsPresenter } from "./SARDetailsPresenter";

type SARLockState = Pick<SAR, "lockedAt" | "isManuallyUnlocked">;

/**
 * Presenter for downloading a SAR and for its lock. Downloading the PDF from
 * the Summary page locks the report. SARLockBanner downloads a locked report
 * again without changing its lock, and unlocking it lets the user update and
 * edit it again. Both download through this presenter, so they share one
 * isDownloading, and a download and an unlock can't run at the same time.
 * Every download is logged as a Downloaded event. Without the SARLocking
 * feature variant, a download doesn't lock the report.
 */
export class SARLockPresenter {
  isDownloading = false;

  isUnlocking = false;

  constructor(private sarDetailsPresenter: SARDetailsPresenter) {
    makeAutoObservable(this, {}, { autoBind: true });
  }

  private get SARData() {
    return this.sarDetailsPresenter.SARData;
  }

  private get sentencingStore() {
    return this.sarDetailsPresenter.sentencingStore;
  }

  get isLockingEnabled(): boolean {
    return !!this.sentencingStore.activeFeatureVariants["SARLocking"];
  }

  /**
   * Whether this user can lock and unlock the report: its assignee, their
   * district supervisor, or a Recidiviz user. Any other PO who can
   * open the report can download it but not lock or unlock it. The server
   * checks this too (lockableSARWhere) and returns FORBIDDEN to anyone it
   * rejects, so this only decides whether the app tries.
   */
  get canLock(): boolean {
    const { signatures } = this.sarDetailsPresenter;
    return (
      this.sentencingStore.rootStore.userStore.isRecidivizUser ||
      signatures.SARIsAssignedToCurrentUser ||
      signatures.isAssigneesDistrictSupervisor
    );
  }

  /** Whether the user unlocked this report after it was locked. */
  get isManuallyUnlocked(): boolean {
    return !!this.SARData?.isManuallyUnlocked;
  }

  /**
   * Whether the Summary page shows the report as downloaded instead of its
   * Download button. SARLockBanner re-downloads a locked report. The import
   * also locks reports that are still in progress once MO closes the
   * investigation, so a report that isn't ready to download never shows as
   * downloaded.
   */
  get showDownloaded(): boolean {
    return (
      this.isLockingEnabled &&
      this.sarDetailsPresenter.isLocked &&
      this.sarDetailsPresenter.isReadyForDownload
    );
  }

  get canDownload(): boolean {
    return (
      this.sarDetailsPresenter.isReadyForDownload &&
      !this.isDownloading &&
      !this.isUnlocking
    );
  }

  /** Unlocking waits for a download to finish, which locks the report. */
  get canUnlock(): boolean {
    return (
      this.canLock &&
      this.sarDetailsPresenter.isLocked &&
      !this.isDownloading &&
      !this.isUnlocking
    );
  }

  /**
   * Whether a download from the Summary page locks the report. lockSAR then
   * logs the download on the server, so the app logs it only when this is
   * false.
   */
  private get downloadLocks(): boolean {
    return (
      this.isLockingEnabled &&
      this.canLock &&
      !this.sarDetailsPresenter.isLocked
    );
  }

  get fileName(): string {
    return `Sentencing Assessment Report - ${this.sarDetailsPresenter.SARAttributes.client?.fullName ?? ""}`;
  }

  /**
   * Downloads the SAR's PDF without changing its lock. SARLockBanner uses it
   * to download a locked report again.
   */
  async download(): Promise<void> {
    await this.downloadPdf({ lock: false });
  }

  /**
   * Downloads the SAR's PDF, then locks the report if it isn't locked yet and
   * locking is enabled. The report locks only once the PDF has downloaded, so
   * a failed download leaves it as it was.
   */
  async downloadAndLock(): Promise<void> {
    await this.downloadPdf({ lock: true });
  }

  // Downloads the PDF, then, if it worked, locks the report (see
  // downloadLocks) or logs the download. isDownloading stays true until the
  // lock finishes, so the user can't unlock the report while it's locking.
  private async downloadPdf({ lock }: { lock: boolean }): Promise<void> {
    const sarData = this.SARData;
    if (!sarData || !this.canDownload) return;

    this.isDownloading = true;
    // Track the click intent before the async export so failures are still captured.
    this.sarDetailsPresenter.activity.downloadClicked();
    try {
      try {
        await downloadSARPdf(
          sarData,
          this.sentencingStore.activeFeatureVariants,
          this.sarDetailsPresenter.insightResponse,
          this.fileName,
        );
      } catch (e) {
        console.error("SAR PDF export failed:", e);
        return;
      }
      if (lock && this.downloadLocks) {
        await this.lockAfterDownload(sarData);
      } else {
        // Not awaited, so the buttons don't wait on a log the user never sees.
        void this.sarDetailsPresenter.activity.downloaded();
      }
    } finally {
      runInAction(() => {
        this.isDownloading = false;
      });
    }
  }

  /**
   * Unlocks the report so the user can update and edit it. If the unlock
   * fails, the report stays locked and the user sees a toast.
   */
  async unlock(): Promise<void> {
    const sarData = this.SARData;
    if (!sarData || !this.canUnlock) return;

    this.isUnlocking = true;
    try {
      this.applyLockState(
        sarData,
        await this.sentencingStore.apiClient.unlockSAR(sarData.id),
      );
    } catch (e) {
      console.error("Unlocking the SAR failed:", e);
      toast("Your report couldn't be unlocked. Try again.", {
        duration: ERROR_TOAST_DURATION,
      });
    } finally {
      runInAction(() => {
        this.isUnlocking = false;
      });
    }
  }

  private async lockAfterDownload(sarData: SAR): Promise<void> {
    const wasArchived = isSARArchived(sarData);
    try {
      this.applyLockState(
        sarData,
        await this.sentencingStore.apiClient.lockSAR(sarData.id),
      );
      // Locking a report the officer reopened from Archived moves it back
      // there, so it leaves their active list.
      if (!wasArchived && isSARArchived(sarData)) {
        toast("Downloaded. This report is locked and back in Archived.");
      }
    } catch (e) {
      console.error("Locking the SAR after its download failed:", e);
      // The lock may not have logged the download, but the PDF still went
      // out, so log it here. If the lock did commit and only its response
      // was lost, the download is logged twice, which beats not at all.
      void this.sarDetailsPresenter.activity.downloaded();
      toast(
        "Your report downloaded, but it couldn't be locked. Download it again to lock it.",
        { duration: ERROR_TOAST_DURATION },
      );
    }
  }

  // Applies the lock state to the loaded report and to its row in the
  // dashboard list, so the dashboard shows it on the active list or in
  // Archived without a refresh.
  private applyLockState(sarData: SAR, lockState: SARLockState) {
    sarData.lockedAt = lockState.lockedAt;
    sarData.isManuallyUnlocked = lockState.isManuallyUnlocked;
    this.sarDetailsPresenter.updateDashboardRow({
      isManuallyUnlocked: lockState.isManuallyUnlocked,
    });
  }
}
