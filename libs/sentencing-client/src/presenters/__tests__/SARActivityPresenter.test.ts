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
import { runInAction } from "mobx";

import { SentencingStore } from "../../datastores/SentencingStore";
import { SARDetailsPresenter } from "../SARDetailsPresenter";
import { createSARDetailsPresenter, sarId } from "./sarPresenterTestUtils";

vi.mock("@sentry/react", () => ({ captureException: vi.fn() }));

let sentencingStore: SentencingStore;
let presenter: SARDetailsPresenter;

beforeEach(() => {
  ({ sentencingStore, presenter } = createSARDetailsPresenter());
});

afterEach(() => {
  presenter.dispose();
  vi.restoreAllMocks();
});

// analyticsStore is a MobX observable, which vi.spyOn can't wrap, so swap the
// method for a mock instead. Each test gets a fresh store, so nothing needs
// restoring.
function mockAnalytics(
  method: "trackSARCaseDetailsPageViewed" | "trackSARDownloadReportClicked",
) {
  const track = vi.fn();
  runInAction(() => {
    sentencingStore.analyticsStore[method] = track;
  });
  return track;
}

describe("pageOpened", () => {
  it("tracks a page view and logs an Opened event for this SAR", async () => {
    const track = mockAnalytics("trackSARCaseDetailsPageViewed");
    const record = vi
      .spyOn(sentencingStore.apiClient, "recordSAROpened")
      .mockResolvedValue(undefined);

    await presenter.activity.pageOpened();

    expect(track).toHaveBeenCalledWith({
      viewedBy: presenter.staffPseudoId,
      caseId: sarId,
    });
    expect(record).toHaveBeenCalledWith(sarId);
  });

  it("reports a failed log to Sentry without throwing", async () => {
    const error = new Error("Rejected");
    vi.spyOn(sentencingStore.apiClient, "recordSAROpened").mockRejectedValue(
      error,
    );

    await expect(presenter.activity.pageOpened()).resolves.toBeUndefined();
    expect(captureException).toHaveBeenCalledWith(error, {
      extra: { sarId },
    });
  });
});

describe("downloaded", () => {
  it("logs a Downloaded event for this SAR", async () => {
    const record = vi
      .spyOn(sentencingStore.apiClient, "recordSARDownloaded")
      .mockResolvedValue(undefined);

    await presenter.activity.downloaded();

    expect(record).toHaveBeenCalledWith(sarId);
  });

  it("reports a failed log to Sentry without throwing", async () => {
    const error = new Error("Rejected");
    vi.spyOn(
      sentencingStore.apiClient,
      "recordSARDownloaded",
    ).mockRejectedValue(error);

    await expect(presenter.activity.downloaded()).resolves.toBeUndefined();
    expect(captureException).toHaveBeenCalledWith(error, {
      extra: { sarId },
    });
  });
});

describe("downloadClicked", () => {
  it("tracks a download click for this SAR and viewer", () => {
    const track = mockAnalytics("trackSARDownloadReportClicked");

    presenter.activity.downloadClicked();

    expect(track).toHaveBeenCalledWith({
      viewedBy: presenter.staffPseudoId,
      caseId: sarId,
    });
  });
});
