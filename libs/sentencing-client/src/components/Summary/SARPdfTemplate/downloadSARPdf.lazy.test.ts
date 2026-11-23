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

import { describe, expect, it, vi } from "vitest";

import { downloadSARPdf as renderAndDownload } from "./downloadSARPdf";
import { downloadSARPdf } from "./downloadSARPdf.lazy";
import type { SAR, SARInsightResponse } from "./SARPdfTemplate.types";

vi.mock("./downloadSARPdf", () => ({ downloadSARPdf: vi.fn() }));

describe("lazy downloadSARPdf", () => {
  it("loads the renderer and passes every argument through", async () => {
    const sar = { id: "sar-1" } as SAR;
    const insightResponse = {
      insight: { rollupOffense: "Burglary" },
      dataAsOf: new Date("2026-10-13"),
    } as unknown as SARInsightResponse;
    vi.mocked(renderAndDownload).mockResolvedValue(undefined);

    await downloadSARPdf(
      sar,
      { SARSignature: {} },
      insightResponse,
      "Custom name",
    );

    expect(renderAndDownload).toHaveBeenCalledWith(
      sar,
      { SARSignature: {} },
      insightResponse,
      "Custom name",
    );
  });

  it("surfaces a rendering failure to the caller", async () => {
    vi.mocked(renderAndDownload).mockRejectedValue(new Error("render failed"));

    await expect(downloadSARPdf({ id: "sar-2" } as SAR, {})).rejects.toThrow(
      "render failed",
    );
  });
});
