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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { RunContext, TypesenseImportError } from "../src/types";
import { importBatch } from "../src/utils";

type Doc = { id: string };
type ImportFn = (docs: Doc[]) => Promise<unknown>;

function makeDocs(count: number): Doc[] {
  return Array.from({ length: count }, (_, i) => ({ id: `us_xx_${i}` }));
}

function httpError(httpStatus: number | undefined): TypesenseImportError {
  return Object.assign(new Error(`Request failed (${httpStatus})`), {
    httpStatus,
  });
}

// What the client throws when it gets a response but rejects some documents.
function rejectedDocsError(
  docs: Doc[],
  rejectedIds: Set<string>,
): TypesenseImportError {
  return Object.assign(new Error("some documents failed"), {
    importResults: docs.map((d) =>
      rejectedIds.has(d.id)
        ? { success: false as const, error: "field `name` must be a string" }
        : { success: true as const },
    ),
  });
}

function makeCtx(importFn: ImportFn) {
  const batchSizes: number[] = [];
  const take = vi.fn(async () => undefined);
  const ctx = {
    client: {
      collections: () => ({
        documents: () => ({
          import: async (docs: Doc[]) => {
            batchSizes.push(docs.length);
            return importFn(docs);
          },
        }),
      }),
    },
    limiter: { take },
  } as unknown as RunContext;
  return { ctx, batchSizes, take };
}

describe("importBatch", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("counts every document of a successful import, through the limiter", async () => {
    const { ctx, take } = makeCtx(async (docs) =>
      docs.map(() => ({ success: true })),
    );

    const rejectionCounts = new Map<string, number>();
    const counts = await importBatch(
      ctx,
      "residents",
      makeDocs(4000),
      "[t]",
      rejectionCounts,
    );

    expect(counts).toEqual({ imported: 4000, failed: 0 });
    expect(take).toHaveBeenCalledTimes(1);
    expect(rejectionCounts.size).toBe(0);
  });

  it("counts only the rejected documents of a partly rejected batch", async () => {
    const bad = new Set(["us_xx_17", "us_xx_3200"]);
    const { ctx, batchSizes } = makeCtx(async (docs) => {
      throw rejectedDocsError(docs, bad);
    });

    const rejectionCounts = new Map<string, number>();
    const counts = await importBatch(
      ctx,
      "residents",
      makeDocs(4000),
      "[t]",
      rejectionCounts,
    );

    expect(counts).toEqual({ imported: 3998, failed: 2 });
    expect(batchSizes).toEqual([4000]);
    expect([...rejectionCounts]).toEqual([
      ["field `name` must be a string", 2],
    ]);
  });

  it.each([408, 503, undefined])(
    "counts the whole batch as failed when the request fails with httpStatus=%s",
    async (httpStatus) => {
      const { ctx, batchSizes } = makeCtx(async () => {
        throw httpError(httpStatus);
      });

      const rejectionCounts = new Map<string, number>();
      const counts = await importBatch(
        ctx,
        "residents",
        makeDocs(4000),
        "[t]",
        rejectionCounts,
      );

      expect(counts).toEqual({ imported: 0, failed: 4000 });
      expect(batchSizes).toEqual([4000]);
      expect([...rejectionCounts]).toEqual([
        [`Request failed (${httpStatus})`, 4000],
      ]);
    },
  );
});
