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

import { TRPCError } from "@trpc/server";

import { getPrismaClient } from "~@modules/Classification/prisma";
import type { ModuleUserInfo } from "~module-registry";

import { moduleRouter } from "../../src/router";
import {
  contextFor,
  miStaff,
  otherMiStaff,
  recidivizStaff,
  tnStaff,
  usMiCompletion,
  usMiFormData,
} from "../setup/fixtures";
import { resetClassificationTables } from "../setup/resetClassificationTables";

const prisma = getPrismaClient("US_MI");

function callerFor(user: ModuleUserInfo | undefined, stateCode = "US_MI") {
  return moduleRouter.createCaller(contextFor(user, stateCode));
}

async function codeOf(call: Promise<unknown>): Promise<string> {
  try {
    await call;
  } catch (e) {
    if (e instanceof TRPCError) return e.code;
    throw e;
  }
  throw new Error("Expected the call to fail");
}

beforeEach(async () => {
  await resetClassificationTables(prisma);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("complete", () => {
  it("saves the form with the server-set fields", async () => {
    const { id } = await callerFor(miStaff).complete(usMiCompletion());

    expect(
      await prisma.classificationForm.findUniqueOrThrow({ where: { id } }),
    ).toMatchObject({
      personExternalId: "900001",
      classificationType: "ANNUAL",
      assessmentDate: new Date("2026-10-30T00:00:00Z"),
      actualLevel: "Level II",
      totalScore: 12.5,
      formData: usMiFormData,
      completedByEmail: "mi.supervisor@example.com",
    });
  });

  it("returns the first row when a completion is retried", async () => {
    const input = usMiCompletion();
    const caller = callerFor(miStaff);

    const first = await caller.complete(input);
    const second = await caller.complete(input);

    expect(second).toEqual(first);
    expect(await prisma.classificationForm.count()).toBe(1);
  });

  it("refuses an idempotency key reused for another person", async () => {
    const input = usMiCompletion();
    const caller = callerFor(miStaff);
    await caller.complete(input);

    expect(
      await codeOf(caller.complete({ ...input, personExternalId: "900002" })),
    ).toBe("CONFLICT");
  });

  it("refuses an idempotency key reused by another user", async () => {
    const input = usMiCompletion();
    await callerFor(miStaff).complete(input);

    expect(await codeOf(callerFor(otherMiStaff).complete(input))).toBe(
      "CONFLICT",
    );
  });

  it("refuses an idempotency key reused for another actual level", async () => {
    const input = usMiCompletion();
    const caller = callerFor(miStaff);
    await caller.complete(input);

    expect(
      await codeOf(
        caller.complete({
          ...input,
          actualLevel: "Level IV",
          formData: { ...usMiFormData, actualPlacementLevel: "Level IV" },
        }),
      ),
    ).toBe("CONFLICT");
    expect(await prisma.classificationForm.count()).toBe(1);
  });

  it.each([
    ["assessment date", { assessmentDate: new Date("2026-10-29T00:00:00Z") }],
    ["calculated level", { calculatedLevel: "Level I" }],
    ["total score", { totalScore: 13 }],
    [
      "form data",
      {
        formData: {
          ...usMiFormData,
          summary: [{ label: "Purpose", value: "Initial review" }],
        },
      },
    ],
  ])(
    "refuses an idempotency key reused for another %s",
    async (_field, overrides) => {
      const input = usMiCompletion();
      const caller = callerFor(miStaff);
      await caller.complete(input);

      expect(await codeOf(caller.complete({ ...input, ...overrides }))).toBe(
        "CONFLICT",
      );
    },
  );

  it("returns the first row for a retry with formData keys in another order", async () => {
    const input = usMiCompletion();
    const caller = callerFor(miStaff);
    const first = await caller.complete(input);

    const reordered = Object.fromEntries(
      Object.entries(usMiFormData).reverse(),
    );
    expect(await caller.complete({ ...input, formData: reordered })).toEqual(
      first,
    );
  });

  it("returns the first row for a retry with a negative total score", async () => {
    const input = usMiCompletion({ totalScore: -5.3 });
    const caller = callerFor(miStaff);

    const first = await caller.complete(input);

    expect(await caller.complete(input)).toEqual(first);
    expect(
      await prisma.classificationForm.findUniqueOrThrow({
        where: { id: first.id },
      }),
    ).toMatchObject({ totalScore: -5.3 });
  });

  it("saves one row when the same completion is sent twice at once", async () => {
    const input = usMiCompletion();
    const caller = callerFor(miStaff);

    const [first, second] = await Promise.all([
      caller.complete(input),
      caller.complete(input),
    ]);

    expect(second).toEqual(first);
    expect(await prisma.classificationForm.count()).toBe(1);
  });

  it("refuses a Recidiviz user unless the server allows their writes", async () => {
    vi.stubEnv("CLASSIFICATION_ALLOW_RECIDIVIZ_WRITES", undefined);

    expect(
      await codeOf(callerFor(recidivizStaff).complete(usMiCompletion())),
    ).toBe("FORBIDDEN");
    expect(await prisma.classificationForm.count()).toBe(0);
  });

  it("saves a Recidiviz user's form where the server allows it", async () => {
    vi.stubEnv("CLASSIFICATION_ALLOW_RECIDIVIZ_WRITES", "true");

    const { id } = await callerFor(recidivizStaff).complete(usMiCompletion());

    expect(
      await prisma.classificationForm.findUniqueOrThrow({ where: { id } }),
    ).toMatchObject({ completedByEmail: "staff@recidiviz.org" });
  });

  it("writes nothing when the form data is invalid", async () => {
    const input = usMiCompletion({ formData: { questions: [] } });

    expect(await codeOf(callerFor(miStaff).complete(input))).toBe(
      "BAD_REQUEST",
    );
    expect(await prisma.classificationForm.count()).toBe(0);
  });
});

describe("listForResident", () => {
  it("lists only that resident's forms, newest first", async () => {
    const caller = callerFor(miStaff);
    const older = await caller.complete(
      usMiCompletion({ assessmentDate: new Date("2025-10-01T00:00:00Z") }),
    );
    const newer = await caller.complete(usMiCompletion());
    await caller.complete(usMiCompletion({ personExternalId: "900002" }));

    const rows = await caller.listForResident({ personExternalId: "900001" });

    expect(rows.map(({ id }) => id)).toEqual([newer.id, older.id]);
    expect(rows[0]).toEqual({
      id: newer.id,
      opportunityType: "usMiAnnualClassificationReview2026Policy",
      classificationType: "ANNUAL",
      assessmentDate: new Date("2026-10-30T00:00:00Z"),
      actualLevel: "Level II",
      completedAt: expect.any(Date),
    });
  });

  it("returns an empty list for a resident with no forms", async () => {
    expect(
      await callerFor(miStaff).listForResident({ personExternalId: "900003" }),
    ).toEqual([]);
  });
});

describe("getById", () => {
  it("returns the form data but never the idempotency key", async () => {
    const caller = callerFor(miStaff);
    const { id } = await caller.complete(usMiCompletion());

    const row = await caller.getById({ id });

    expect(row).toMatchObject({ id, formData: usMiFormData });
    expect(row).not.toHaveProperty("idempotencyKey");
  });

  it("is NOT_FOUND for an id with no form", async () => {
    expect(
      await codeOf(
        callerFor(miStaff).getById({ id: "cmhqz0abc0000xyz0000abcd" }),
      ),
    ).toBe("NOT_FOUND");
  });
});

describe("audit log", () => {
  it("logs form ids and a hashed actor, never the person or email", async () => {
    const caller = callerFor(miStaff);
    const { id } = await caller.complete(usMiCompletion());
    await caller.listForResident({ personExternalId: "900001" });

    const lines = vi.mocked(console.info).mock.calls;
    expect(lines.map(([, event]) => event)).toEqual([
      expect.objectContaining({ action: "complete", formIds: [id] }),
      expect.objectContaining({ action: "list", formIds: [id] }),
    ]);
    const logged = JSON.stringify(lines);
    expect(logged).not.toContain("900001");
    expect(logged).not.toContain("mi.supervisor@example.com");
  });
});

describe("state access", () => {
  it("refuses a Michigan user acting in another state", async () => {
    expect(
      await codeOf(
        callerFor(miStaff, "US_TN").listForResident({
          personExternalId: "900001",
        }),
      ),
    ).toBe("FORBIDDEN");
  });

  // getPrismaClient throws for US_TN, whose variable isn't set, which would
  // surface as INTERNAL_SERVER_ERROR. FORBIDDEN shows no database was opened.
  it("refuses a state the module doesn't serve before opening a database", async () => {
    expect(() => getPrismaClient("US_TN")).toThrow();

    expect(
      await codeOf(
        callerFor(tnStaff, "US_TN").listForResident({
          personExternalId: "900001",
        }),
      ),
    ).toBe("FORBIDDEN");
  });

  it("refuses a Michigan user without the facilities route", async () => {
    const { id } = await callerFor(miStaff).complete(usMiCompletion());
    const caller = callerFor({ ...miStaff, routes: {} });

    expect(
      await codeOf(caller.listForResident({ personExternalId: "900001" })),
    ).toBe("FORBIDDEN");
    expect(await codeOf(caller.getById({ id }))).toBe("FORBIDDEN");
    expect(await codeOf(caller.complete(usMiCompletion()))).toBe("FORBIDDEN");
    expect(await prisma.classificationForm.count()).toBe(1);
  });

  it("lets a Recidiviz user read Michigan's forms", async () => {
    const { id } = await callerFor(miStaff).complete(usMiCompletion());

    expect(
      await callerFor(recidivizStaff).listForResident({
        personExternalId: "900001",
      }),
    ).toEqual([expect.objectContaining({ id })]);
  });
});
