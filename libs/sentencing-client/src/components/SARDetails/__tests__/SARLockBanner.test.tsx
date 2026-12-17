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

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { configure } from "mobx";

import { SAR } from "../../../api";
import { SARDetailsFixture } from "../../../api/offlineFixtures";
import { SentencingStore } from "../../../datastores/SentencingStore";
import {
  createSARDetailsPresenter,
  sarId,
  signInAs,
} from "../../../presenters/__tests__/sarPresenterTestUtils";
import { SARDetailsPresenter } from "../../../presenters/SARDetailsPresenter";
import { SARLockBanner } from "../SARLockBanner";

const lockedAt = new Date("2026-03-01T15:00:00.000Z");

const LOCKED_COPY = /Unlocking this report enables edits/;
const UNLOCKED_COPY = /This report has been reopened for editing/;
const ARCHIVED_COPY = /This report can no longer be edited/;
const BACK_ON_ACTIVE_LIST_COPY = /It's back on your active list/;

let sentencingStore: SentencingStore;
let presenter: SARDetailsPresenter;

beforeAll(() => {
  // Lets the tests stub activeFeatureVariants and isReadyForDownload.
  configure({ safeDescriptors: false });
});

afterAll(() => {
  configure({ safeDescriptors: true });
});

beforeEach(() => {
  ({ sentencingStore, presenter } = createSARDetailsPresenter());
  signInAs(sentencingStore);
});

afterEach(() => {
  presenter.dispose();
  vi.restoreAllMocks();
});

async function renderBanner({
  locking,
  sar,
}: {
  locking: boolean;
  sar: Partial<SAR>;
}) {
  vi.spyOn(sentencingStore, "activeFeatureVariants", "get").mockReturnValue(
    locking ? { SARLocking: {} } : {},
  );
  vi.mocked(sentencingStore.apiClient.getSARDetails).mockResolvedValue({
    ...SARDetailsFixture[sarId],
    ...sar,
  });
  await presenter.hydrate();
  return render(<SARLockBanner presenter={presenter} />);
}

describe("with locking on", () => {
  test("offers to download or unlock a locked report", async () => {
    await renderBanner({ locking: true, sar: { lockedAt } });

    expect(screen.getByText(LOCKED_COPY)).toBeInTheDocument();
    expect(screen.getByText("Keep as is and download")).toBeInTheDocument();
    expect(screen.getByText("Update and make edits")).toBeInTheDocument();
  });

  test("unlocks the report from 'Update and make edits'", async () => {
    const unlockSAR = vi
      .spyOn(sentencingStore.apiClient, "unlockSAR")
      .mockResolvedValue({ lockedAt: null, isManuallyUnlocked: true });
    await renderBanner({ locking: true, sar: { lockedAt } });

    fireEvent.click(screen.getByText("Update and make edits"));

    await waitFor(() => expect(unlockSAR).toHaveBeenCalledWith(sarId));
    expect(await screen.findByText(UNLOCKED_COPY)).toBeInTheDocument();
  });

  test("disables 'Keep as is and download' for a report that isn't ready to download", async () => {
    vi.spyOn(presenter, "isReadyForDownload", "get").mockReturnValue(false);
    await renderBanner({ locking: true, sar: { lockedAt } });

    expect(screen.getByText("Keep as is and download")).toBeDisabled();
    expect(screen.getByText("Update and make edits")).toBeEnabled();
  });

  test("disables 'Update and make edits' for a user who can't unlock the report", async () => {
    signInAs(sentencingStore, { pseudonymizedId: "OTHER-PO" });
    vi.spyOn(presenter, "isReadyForDownload", "get").mockReturnValue(true);
    await renderBanner({ locking: true, sar: { lockedAt } });

    expect(screen.getByText("Update and make edits")).toBeDisabled();
    expect(screen.getByText("Keep as is and download")).toBeEnabled();
  });

  test("shows the locked banner, not the archived one, for an archived report", async () => {
    await renderBanner({
      locking: true,
      sar: { lockedAt, completionDate: lockedAt },
    });

    expect(screen.getByText(LOCKED_COPY)).toBeInTheDocument();
    expect(screen.queryByText(ARCHIVED_COPY)).not.toBeInTheDocument();
  });

  test("says the report was reopened after the user unlocked it", async () => {
    await renderBanner({
      locking: true,
      sar: { lockedAt: null, isManuallyUnlocked: true },
    });

    expect(screen.getByText(UNLOCKED_COPY)).toBeInTheDocument();
  });

  test("says a reopened archived report is back on the active list", async () => {
    await renderBanner({
      locking: true,
      sar: {
        lockedAt: null,
        isManuallyUnlocked: true,
        completionDate: new Date("2026-02-15"),
      },
    });

    expect(screen.getByText(BACK_ON_ACTIVE_LIST_COPY)).toBeInTheDocument();
  });

  test("doesn't mention the active list for a reopened report that wasn't archived", async () => {
    await renderBanner({
      locking: true,
      sar: { lockedAt: null, isManuallyUnlocked: true, completionDate: null },
    });

    expect(screen.getByText(UNLOCKED_COPY)).toBeInTheDocument();
    expect(
      screen.queryByText(BACK_ON_ACTIVE_LIST_COPY),
    ).not.toBeInTheDocument();
  });

  test("shows nothing for an unlocked report", async () => {
    const { container } = await renderBanner({
      locking: true,
      sar: { lockedAt: null, isManuallyUnlocked: false, completionDate: null },
    });

    expect(container).toBeEmptyDOMElement();
  });
});

describe("with locking off", () => {
  test("shows the archived banner for a report with a completion date", async () => {
    await renderBanner({
      locking: false,
      sar: { lockedAt, completionDate: lockedAt },
    });

    expect(screen.getByText(ARCHIVED_COPY)).toBeInTheDocument();
    expect(screen.queryByText(LOCKED_COPY)).not.toBeInTheDocument();
  });

  test("shows nothing for a report the user unlocked", async () => {
    const { container } = await renderBanner({
      locking: false,
      sar: { lockedAt: null, isManuallyUnlocked: true, completionDate: null },
    });

    expect(container).toBeEmptyDOMElement();
  });
});
