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

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { SARByClient, sarUrl } from "~sentencing-client";

import { SARReportAction } from "./SARReportAction";

/** Test data factory; we only populate the fields the component reads.
 * Defaults `currentUserHasAccess` to true so existing tests exercise the
 * locked/unlocked branching -- the no-access case has its own tests below. */
function makeSAR(overrides: Partial<SARByClient> = {}): SARByClient {
  return {
    id: "sar-id-1",
    externalId: "ext-1",
    status: "InProgress",
    courtDate: null,
    reportType: "SAR",
    staff: { pseudonymizedId: "staff-pseudo-1" },
    currentUserHasAccess: true,
    isFinished: false,
    ...overrides,
  } as SARByClient;
}

/** Completed in the tool and locked, so the row offers Download. */
const lockedSAR = makeSAR({
  id: "locked-1",
  status: "Complete",
  isFinished: true,
  staff: { pseudonymizedId: "staff-locked" },
});

/** A never-resolving handler whose resolver is captured for manual control. */
function deferred() {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve: () => resolve() };
}

describe("SARReportAction", () => {
  afterEach(() => {
    // builderHref appends window.location.search; reset the URL so a query
    // string set by one test can't leak into another.
    window.history.replaceState(null, "", "/");
  });

  test("unlocked: renders the SAR Builder link and fires onBuilderLinkClick", () => {
    const activeSAR = makeSAR({ id: "active-1", status: "InProgress" });
    const onBuilderLinkClick = vi.fn();

    render(
      <SARReportAction
        sar={activeSAR}
        onDownload={vi.fn()}
        onPrefetch={vi.fn()}
        onBuilderLinkClick={onBuilderLinkClick}
      />,
    );

    const link = screen.getByRole("link", { name: "Go to SAR Builder" });
    expect(link).toHaveAttribute(
      "href",
      sarUrl("sarDetails", {
        staffPseudoId: "staff-pseudo-1",
        sarId: "active-1",
      }),
    );

    fireEvent.click(link);
    expect(onBuilderLinkClick).toHaveBeenCalledWith(activeSAR);
  });

  test("unlocked: appends the current query string so the builder loads the same view", () => {
    const activeSAR = makeSAR({ id: "active-qs", status: "InProgress" });
    // Mirror landing on the profile from a caseload-scoped URL — the builder
    // must carry those params through so it loads the accurate view.
    window.history.replaceState(
      null,
      "",
      "/clients/abc?officerId=OFFICER1&tab=sar",
    );

    render(
      <SARReportAction
        sar={activeSAR}
        onDownload={vi.fn()}
        onPrefetch={vi.fn()}
        onBuilderLinkClick={vi.fn()}
      />,
    );

    const link = screen.getByRole("link", { name: "Go to SAR Builder" });
    expect(link).toHaveAttribute(
      "href",
      `${sarUrl("sarDetails", {
        staffPseudoId: "staff-pseudo-1",
        sarId: "active-qs",
      })}?officerId=OFFICER1&tab=sar`,
    );
  });

  test("Completed in the tool but unlocked: renders the SAR Builder link, not the Download Report button", () => {
    // The server sets isFinished only for a Complete and locked SAR (see the
    // getSARsByClient tests). A Complete SAR that isn't locked yet, because
    // the officer hasn't downloaded it, links to the builder.
    const unlockedSAR = makeSAR({ id: "unlocked", status: "Complete" });

    render(
      <SARReportAction
        sar={unlockedSAR}
        onDownload={vi.fn()}
        onPrefetch={vi.fn()}
        onBuilderLinkClick={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("link", { name: "Go to SAR Builder" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Download Report" }),
    ).not.toBeInTheDocument();
  });

  test("no access: renders no link for an in-progress SAR (status copy comes from SARReportsSection)", () => {
    const inaccessibleSAR = makeSAR({
      id: "no-access-active",
      status: "InProgress",
      currentUserHasAccess: false,
    });

    const { container } = render(
      <SARReportAction
        sar={inaccessibleSAR}
        onDownload={vi.fn()}
        onPrefetch={vi.fn()}
        onBuilderLinkClick={vi.fn()}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  test("no access: renders no download button even for a Complete-but-unlocked SAR (status copy comes from SARReportsSection)", () => {
    // currentUserHasAccess is false whenever the caller isn't the assignee/
    // supervisor and the SAR isn't Completed in the tool and locked -- reaching Complete
    // in-app doesn't grant access on its own (see FINISHED_SAR_WHERE in
    // sar.router.ts). The row
    // still shows status copy, just not from this component.
    const inaccessibleSAR = makeSAR({
      id: "no-access-complete",
      status: "Complete",
      currentUserHasAccess: false,
    });

    const { container } = render(
      <SARReportAction
        sar={inaccessibleSAR}
        onDownload={vi.fn()}
        onPrefetch={vi.fn()}
        onBuilderLinkClick={vi.fn()}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  test("Complete and locked: renders the Download Report button and warms the cache on hover + focus", () => {
    const onPrefetch = vi.fn();

    render(
      <SARReportAction
        sar={lockedSAR}
        onDownload={vi.fn()}
        onPrefetch={onPrefetch}
        onBuilderLinkClick={vi.fn()}
      />,
    );

    const button = screen.getByRole("button", { name: "Download Report" });
    fireEvent.mouseEnter(button);
    fireEvent.focus(button);

    expect(onPrefetch).toHaveBeenCalledTimes(2);
    expect(onPrefetch).toHaveBeenCalledWith(lockedSAR);
  });

  test("Complete and locked: click downloads, disables + relabels while in flight, then resets", async () => {
    const { promise, resolve } = deferred();
    const onDownload = vi.fn(() => promise);

    render(
      <SARReportAction
        sar={lockedSAR}
        onDownload={onDownload}
        onPrefetch={vi.fn()}
        onBuilderLinkClick={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Download Report" }));
    expect(onDownload).toHaveBeenCalledWith(lockedSAR);

    // In flight: the button locks itself and swaps its label.
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Downloading…" }),
      ).toBeDisabled(),
    );

    // Once generation finishes, the lock clears and the label reverts.
    await act(async () => {
      resolve();
    });
    expect(
      screen.getByRole("button", { name: "Download Report" }),
    ).toBeEnabled();
  });

  test("each instance owns its own lock — clicking one leaves the other enabled", async () => {
    const a = deferred();
    const onDownloadA = vi.fn(() => a.promise);
    const onDownloadB = vi.fn().mockResolvedValue(undefined);

    const sarA = makeSAR({ id: "a", status: "Complete", isFinished: true });
    const sarB = makeSAR({ id: "b", status: "Complete", isFinished: true });

    render(
      <>
        <SARReportAction
          sar={sarA}
          onDownload={onDownloadA}
          onPrefetch={vi.fn()}
          onBuilderLinkClick={vi.fn()}
        />
        <SARReportAction
          sar={sarB}
          onDownload={onDownloadB}
          onPrefetch={vi.fn()}
          onBuilderLinkClick={vi.fn()}
        />
      </>,
    );

    const [buttonA] = screen.getAllByRole("button", {
      name: "Download Report",
    });
    fireEvent.click(buttonA);

    // A locks itself...
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Downloading…" }),
      ).toBeDisabled(),
    );

    // ...while B (the only remaining "Download Report" button) stays usable and
    // was never triggered — the regression a shared `downloadingId` caused.
    const buttonB = screen.getByRole("button", { name: "Download Report" });
    expect(buttonB).toBeEnabled();
    expect(onDownloadB).not.toHaveBeenCalled();

    await act(async () => {
      a.resolve();
    });
  });
});
