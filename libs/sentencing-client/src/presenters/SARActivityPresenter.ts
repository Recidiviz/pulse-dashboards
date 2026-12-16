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

import { captureException } from "@sentry/react";
import { makeAutoObservable } from "mobx";

import { SARDetailsPresenter } from "./SARDetailsPresenter";

/**
 * Presenter for what a user does on the SAR page. Each action can be sent to
 * analytics (Segment) and logged as a SAREvent in the report's activity log.
 */
export class SARActivityPresenter {
  constructor(private sarDetailsPresenter: SARDetailsPresenter) {
    makeAutoObservable(this, {}, { autoBind: true });
  }

  private get trackingMetadata() {
    return {
      viewedBy: this.sarDetailsPresenter.staffPseudoId,
      caseId: this.sarDetailsPresenter.sarId,
    };
  }

  private get apiClient() {
    return this.sarDetailsPresenter.sentencingStore.apiClient;
  }

  private get analyticsStore() {
    return this.sarDetailsPresenter.sentencingStore.analyticsStore;
  }

  downloadClicked(): void {
    this.analyticsStore.trackSARDownloadReportClicked(this.trackingMetadata);
  }

  /**
   * Records that the user opened the report page: a page view in Segment and
   * an Opened event in the activity log. A failed log goes to Sentry and
   * doesn't stop anyone viewing the report.
   */
  async pageOpened(): Promise<void> {
    this.analyticsStore.trackSARCaseDetailsPageViewed(this.trackingMetadata);
    await this.logEvent((sarId) => this.apiClient.recordSAROpened(sarId));
  }

  /**
   * Logs a Downloaded event for a download that doesn't lock the report. A
   * download that locks it is logged by lockSAR. The PDF has already
   * downloaded, so a failed log goes to Sentry without telling the user.
   */
  async downloaded(): Promise<void> {
    await this.logEvent((sarId) => this.apiClient.recordSARDownloaded(sarId));
  }

  // Logs an event in the activity log with record. A failed log goes to
  // Sentry, since the user has nothing to do about it.
  private async logEvent(
    record: (sarId: string) => Promise<unknown>,
  ): Promise<void> {
    const { sarId } = this.sarDetailsPresenter;
    try {
      await record(sarId);
    } catch (error) {
      captureException(error, { extra: { sarId } });
    }
  }
}
