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

import {
  caller,
  mockCtx,
  testPseudonymizedId,
} from "../../../../../test/mockResidentProcedure";
import { testPrismaClient } from "../../../../../test/prisma";

const educationCategory = {
  id: "category-education",
  translations: [
    { lang: "en", name: "Education" },
    { lang: "es", name: "Educación" },
  ],
};

const employmentCategory = {
  id: "category-employment",
  translations: [{ lang: "en", name: "Employment" }],
};

const northFacility = {
  id: "facility-north",
  translations: [
    { lang: "en", name: "North Unit" },
    { lang: "es", name: "Unidad Norte" },
  ],
};

const southFacility = {
  id: "facility-south",
  translations: [{ lang: "en", name: "South Unit" }],
};

const gedProgram = {
  id: "program-ged",
  dateUpdated: "2026-01-15",
  categoryId: educationCategory.id,
  translations: [
    {
      lang: "en",
      title: "GED prep",
      description: "Study for the GED",
    },
    {
      lang: "es",
      title: "Preparación para el GED",
      description: "Estudia para el GED",
    },
  ],
};

async function seedCatalog() {
  await testPrismaClient.programCategory.createMany({
    data: [educationCategory, employmentCategory],
  });
  await testPrismaClient.programFacility.createMany({
    data: [northFacility, southFacility],
  });
  await testPrismaClient.program.create({
    data: {
      ...gedProgram,
      facilities: { connect: [{ id: northFacility.id }] },
    },
  });
}

describe("programList", () => {
  test("throws FORBIDDEN when requesting another resident's programs without the enhanced permission", async () => {
    const error: TRPCError = await caller
      .programList({ pseudonymizedId: "someone-else", language: "en" })
      .catch((e) => e);

    expect(error).toBeInstanceOf(TRPCError);
    expect(error.code).toBe("FORBIDDEN");
  });

  test("allows a user with the enhanced permission to request another resident's programs", async () => {
    mockCtx.permissions = ["enhanced"];

    await expect(
      caller.programList({ pseudonymizedId: "someone-else", language: "en" }),
    ).resolves.toEqual({ programs: [], categories: [], facilities: [] });
  });

  test("returns programs with their category and facility ids, localized to English", async () => {
    await seedCatalog();

    const result = await caller.programList({
      pseudonymizedId: testPseudonymizedId,
      language: "en",
    });

    expect(result.programs).toEqual([
      {
        id: gedProgram.id,
        dateUpdated: gedProgram.dateUpdated,
        categoryId: educationCategory.id,
        allFacilitiesOverride: false,
        facilities: [{ id: northFacility.id }],
        stars: [],
        translations: {
          lang: "en",
          title: "GED prep",
          description: "Study for the GED",
          eligibilityRequirements: [],
        },
      },
    ]);
  });

  test("includes the requesting resident's star on a starred program", async () => {
    await seedCatalog();
    await testPrismaClient.programStar.create({
      data: {
        pseudonymizedId: testPseudonymizedId,
        programId: gedProgram.id,
        starred: true,
      },
    });

    const result = await caller.programList({
      pseudonymizedId: testPseudonymizedId,
      language: "en",
    });

    expect(result.programs[0]?.stars).toEqual([{ starred: true }]);
  });

  test("leaves out stars that were removed", async () => {
    await seedCatalog();
    await testPrismaClient.programStar.create({
      data: {
        pseudonymizedId: testPseudonymizedId,
        programId: gedProgram.id,
        starred: false,
      },
    });

    const result = await caller.programList({
      pseudonymizedId: testPseudonymizedId,
      language: "en",
    });

    expect(result.programs[0]?.stars).toEqual([]);
  });

  test("leaves out other residents' stars", async () => {
    await seedCatalog();
    await testPrismaClient.programStar.create({
      data: {
        pseudonymizedId: "someone-else",
        programId: gedProgram.id,
        starred: true,
      },
    });

    const result = await caller.programList({
      pseudonymizedId: testPseudonymizedId,
      language: "en",
    });

    expect(result.programs[0]?.stars).toEqual([]);
  });

  test("localizes programs, categories, and facilities to the requested language", async () => {
    await seedCatalog();

    const result = await caller.programList({
      pseudonymizedId: testPseudonymizedId,
      language: "es",
    });

    expect(result.programs.map((p) => p.translations)).toEqual([
      {
        lang: "es",
        title: "Preparación para el GED",
        description: "Estudia para el GED",
        eligibilityRequirements: [],
      },
    ]);
    expect(result.categories).toEqual([
      {
        id: educationCategory.id,
        translations: { lang: "es", name: "Educación" },
      },
    ]);
    expect(result.facilities).toIncludeSameMembers([
      {
        id: northFacility.id,
        translations: { lang: "es", name: "Unidad Norte" },
      },
      // no Spanish translation, so it falls back to English
      {
        id: southFacility.id,
        translations: { lang: "en", name: "South Unit" },
      },
    ]);
  });

  test("excludes deleted programs", async () => {
    await seedCatalog();
    await testPrismaClient.program.create({
      data: {
        id: "program-deleted",
        categoryId: educationCategory.id,
        deleted: true,
        translations: [
          { lang: "en", title: "Retired program", description: "Gone" },
        ],
      },
    });

    const result = await caller.programList({
      pseudonymizedId: testPseudonymizedId,
      language: "en",
    });

    expect(result.programs.map((p) => p.id)).toEqual([gedProgram.id]);
  });

  test("excludes programs in a deleted category", async () => {
    await seedCatalog();
    await testPrismaClient.programCategory.create({
      data: {
        id: "category-deleted",
        translations: [{ lang: "en", name: "Housing" }],
        deleted: true,
      },
    });
    await testPrismaClient.program.create({
      data: {
        id: "program-in-deleted-category",
        categoryId: "category-deleted",
        translations: [
          { lang: "en", title: "Housing help", description: "Find housing" },
        ],
      },
    });

    const result = await caller.programList({
      pseudonymizedId: testPseudonymizedId,
      language: "en",
    });

    expect(result.programs.map((p) => p.id)).toEqual([gedProgram.id]);
  });

  test("leaves deleted facilities out of a program's facility IDs", async () => {
    await seedCatalog();
    await testPrismaClient.programFacility.create({
      data: {
        id: "facility-deleted",
        translations: [{ lang: "en", name: "Closed Unit" }],
        deleted: true,
      },
    });
    await testPrismaClient.program.update({
      where: { id: gedProgram.id },
      data: { facilities: { connect: [{ id: "facility-deleted" }] } },
    });

    const result = await caller.programList({
      pseudonymizedId: testPseudonymizedId,
      language: "en",
    });

    expect(result.programs[0]?.facilities).toEqual([{ id: northFacility.id }]);
  });

  test("returns only categories that have at least one non-deleted program", async () => {
    await seedCatalog();
    const deletedOnlyCategory = {
      id: "category-deleted-only",
      translations: [{ lang: "en", name: "Housing" }],
    };
    await testPrismaClient.programCategory.create({
      data: deletedOnlyCategory,
    });
    await testPrismaClient.program.create({
      data: {
        id: "program-deleted",
        categoryId: deletedOnlyCategory.id,
        deleted: true,
        translations: [
          { lang: "en", title: "Retired program", description: "Gone" },
        ],
      },
    });

    const result = await caller.programList({
      pseudonymizedId: testPseudonymizedId,
      language: "en",
    });

    // employmentCategory has no programs, and deletedOnlyCategory's only
    // program is deleted
    expect(result.categories.map((c) => c.id)).toEqual([educationCategory.id]);
  });

  test("excludes deleted categories, even when a non-deleted program uses them", async () => {
    await seedCatalog();
    const deletedCategory = {
      id: "category-deleted",
      translations: [{ lang: "en", name: "Housing" }],
      deleted: true,
    };
    await testPrismaClient.programCategory.create({ data: deletedCategory });
    await testPrismaClient.program.create({
      data: {
        id: "program-in-deleted-category",
        categoryId: deletedCategory.id,
        translations: [
          { lang: "en", title: "Housing help", description: "Find housing" },
        ],
      },
    });

    const result = await caller.programList({
      pseudonymizedId: testPseudonymizedId,
      language: "en",
    });

    expect(result.categories.map((c) => c.id)).toEqual([educationCategory.id]);
  });

  test("returns all facilities, including ones no program is linked to", async () => {
    await seedCatalog();

    const result = await caller.programList({
      pseudonymizedId: testPseudonymizedId,
      language: "en",
    });

    expect(result.facilities.map((f) => f.id)).toIncludeSameMembers([
      northFacility.id,
      southFacility.id,
    ]);
  });

  test("excludes deleted facilities", async () => {
    await seedCatalog();
    await testPrismaClient.programFacility.create({
      data: {
        id: "facility-deleted",
        translations: [{ lang: "en", name: "Closed Unit" }],
        deleted: true,
      },
    });

    const result = await caller.programList({
      pseudonymizedId: testPseudonymizedId,
      language: "en",
    });

    expect(result.facilities.map((f) => f.id)).toIncludeSameMembers([
      northFacility.id,
      southFacility.id,
    ]);
  });

  describe("sorting", () => {
    // names are chosen so that English and Spanish sort in different orders
    async function seedSortableCatalog() {
      await seedCatalog();
      await testPrismaClient.programCategory.create({
        data: {
          id: "category-wellness",
          translations: [
            { lang: "en", name: "Wellness" },
            { lang: "es", name: "Bienestar" },
          ],
        },
      });
      await testPrismaClient.programCategory.update({
        where: { id: employmentCategory.id },
        data: {
          translations: [
            ...employmentCategory.translations,
            { lang: "es", name: "Empleo" },
          ],
        },
      });
      await testPrismaClient.programFacility.create({
        data: {
          id: "facility-east",
          translations: [
            { lang: "en", name: "East Unit" },
            { lang: "es", name: "Unidad Este" },
          ],
        },
      });
      await testPrismaClient.program.createMany({
        data: [
          {
            id: "program-woodworking",
            categoryId: employmentCategory.id,
            translations: [
              {
                lang: "en",
                title: "Woodworking",
                description: "Build things",
              },
              {
                lang: "es",
                title: "Carpintería",
                description: "Construye cosas",
              },
            ],
          },
          {
            id: "program-anger-management",
            categoryId: "category-wellness",
            translations: [
              {
                lang: "en",
                title: "Anger management",
                description: "Manage anger",
              },
              {
                lang: "es",
                title: "Manejo de la ira",
                description: "Maneja la ira",
              },
            ],
          },
        ],
      });
    }

    test.each([
      [
        "en",
        ["program-anger-management", gedProgram.id, "program-woodworking"],
      ],
      [
        "es",
        ["program-woodworking", "program-anger-management", gedProgram.id],
      ],
    ] as const)(
      "sorts programs by their title in %s",
      async (language, expectedIds) => {
        await seedSortableCatalog();

        const result = await caller.programList({
          pseudonymizedId: testPseudonymizedId,
          language,
        });

        expect(result.programs.map((p) => p.id)).toEqual(expectedIds);
      },
    );

    test.each([
      [
        "en",
        [educationCategory.id, employmentCategory.id, "category-wellness"],
      ],
      [
        "es",
        ["category-wellness", educationCategory.id, employmentCategory.id],
      ],
    ] as const)(
      "sorts categories by their name in %s",
      async (language, expectedIds) => {
        await seedSortableCatalog();

        const result = await caller.programList({
          pseudonymizedId: testPseudonymizedId,
          language,
        });

        expect(result.categories.map((c) => c.id)).toEqual(expectedIds);
      },
    );

    test.each([
      ["en", ["facility-east", northFacility.id, southFacility.id]],
      // southFacility has no Spanish name, so it sorts by its English fallback
      ["es", [southFacility.id, "facility-east", northFacility.id]],
    ] as const)(
      "sorts facilities by their name in %s",
      async (language, expectedIds) => {
        await seedSortableCatalog();

        const result = await caller.programList({
          pseudonymizedId: testPseudonymizedId,
          language,
        });

        expect(result.facilities.map((f) => f.id)).toEqual(expectedIds);
      },
    );

    test.each([
      // a plain code-unit comparison would put lowercase titles after
      // uppercase ones, and accented capitals after every unaccented one
      ["en", ["program-lowercase", "program-accented", gedProgram.id]],
      ["es", ["program-lowercase", "program-accented", gedProgram.id]],
    ] as const)(
      "ignores case and accents when sorting in %s",
      async (language, expectedIds) => {
        await seedCatalog();
        await testPrismaClient.program.createMany({
          data: [
            {
              id: "program-lowercase",
              categoryId: educationCategory.id,
              translations: [
                {
                  lang: "en",
                  title: "art class",
                  description: "Make art",
                },
                {
                  lang: "es",
                  title: "clase de arte",
                  description: "Haz arte",
                },
              ],
            },
            {
              id: "program-accented",
              categoryId: educationCategory.id,
              translations: [
                {
                  lang: "en",
                  title: "Ethics",
                  description: "Study ethics",
                },
                {
                  lang: "es",
                  title: "Ética",
                  description: "Estudia ética",
                },
              ],
            },
          ],
        });

        const result = await caller.programList({
          pseudonymizedId: testPseudonymizedId,
          language,
        });

        expect(result.programs.map((p) => p.id)).toEqual(expectedIds);
      },
    );
  });
});
