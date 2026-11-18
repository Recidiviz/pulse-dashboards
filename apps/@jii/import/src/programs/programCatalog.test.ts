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

import { getPrismaClient } from "~@jii/prisma";

import { resetDb } from "../testUtils";
import { getSheetRows } from "../utils/googleSheets";
import {
  columnIndex,
  fetchSheetRows,
  parseProgramCatalog,
  SheetRows,
  writeProgramCatalog,
} from "./programCatalog";

vi.mock("../utils/googleSheets");

/** Builds a sheet row from cell values keyed by column letter, leaving the rest blank */
function mockRow(cells: Record<string, string>): string[] {
  // programs use columns A to M; categories and facilities only use the first few
  const values = Array<string>(columnIndex("M") + 1).fill("");
  for (const [column, value] of Object.entries(cells)) {
    values[columnIndex(column)] = value;
  }
  return values;
}

const ALL_FACILITIES = "ALL";

/** A minimal valid program row; override cells to vary it */
function mockProgramRow(cells: Record<string, string> = {}) {
  return mockRow({
    A: "PROG-1",
    C: "Test Program",
    E: "A program for testing",
    I: "CAT-1",
    ...cells,
  });
}

/** Sheet rows with one category, the all-facilities sentinel, two facilities and the given programs */
function mockSheet(programRows: string[][]): SheetRows {
  return {
    categoryRows: [mockRow({ A: "CAT-1", B: "Education", C: "Educación" })],
    facilityRows: [
      mockRow({ A: ALL_FACILITIES, B: "All facilities" }),
      mockRow({ A: "FAC-1", B: "Facility One", C: "Instalación Uno" }),
      mockRow({ A: "FAC-2", B: "Facility Two" }),
    ],
    programRows,
  };
}

describe("fetchSheetRows", () => {
  it("reads each tab starting from row 6", async () => {
    vi.mocked(getSheetRows).mockResolvedValue([]);

    await fetchSheetRows("test-spreadsheet");

    expect(vi.mocked(getSheetRows).mock.calls).toEqual([
      ["test-spreadsheet", "Categories!A6:C"],
      ["test-spreadsheet", "Facilities!A6:C"],
      ["test-spreadsheet", "Programs!A6:M"],
    ]);
  });
});

describe("parseProgramCatalog", () => {
  it("parses categories and facilities, leaving out untranslated Spanish names", () => {
    const { categories, facilities } = parseProgramCatalog(
      mockSheet([mockProgramRow()]),
    );

    expect(categories).toEqual([
      {
        id: "CAT-1",
        translations: [
          { lang: "en", name: "Education" },
          { lang: "es", name: "Educación" },
        ],
      },
    ]);
    expect(facilities).toEqual([
      {
        id: "FAC-1",
        translations: [
          { lang: "en", name: "Facility One" },
          { lang: "es", name: "Instalación Uno" },
        ],
      },
      {
        id: "FAC-2",
        translations: [{ lang: "en", name: "Facility Two" }, { lang: "es" }],
      },
    ]);
  });

  it("does not treat the all-facilities sentinel row as a facility", () => {
    const { facilities } = parseProgramCatalog(mockSheet([mockProgramRow()]));

    expect(facilities.map(({ id }) => id)).not.toContain(ALL_FACILITIES);
  });

  it("skips category and facility rows without an ID", () => {
    const { categories, facilities } = parseProgramCatalog({
      ...mockSheet([mockProgramRow()]),
      categoryRows: [
        mockRow({ A: "CAT-1", B: "Education" }),
        mockRow({ B: "No ID" }),
      ],
      facilityRows: [mockRow({ A: ALL_FACILITIES }), mockRow({ B: "No ID" })],
    });

    expect(categories.map(({ id }) => id)).toEqual(["CAT-1"]);
    expect(facilities).toEqual([]);
  });

  it("reads each program field from its column", () => {
    const { programs } = parseProgramCatalog(
      mockSheet([
        mockProgramRow({
          A: "PROG-1",
          C: "Plumbing",
          D: "Plomería",
          E: "Learn plumbing",
          F: "Aprenda plomería",
          G: "Pipes",
          H: "Tuberías",
          I: "CAT-1",
          J: "Must have a diploma",
          K: "Debe tener un diploma",
          L: "FAC-1",
          M: "2026-01-15",
        }),
      ]),
    );

    expect(programs).toEqual([
      {
        id: "PROG-1",
        categoryId: "CAT-1",
        allFacilitiesOverride: false,
        facilityIds: ["FAC-1"],
        dateUpdated: "2026-01-15",
        translations: [
          {
            lang: "en",
            title: "Plumbing",
            description: "Learn plumbing",
            abbreviatedDescription: "Pipes",
            eligibilityRequirements: "Must have a diploma",
          },
          {
            lang: "es",
            title: "Plomería",
            description: "Aprenda plomería",
            abbreviatedDescription: "Tuberías",
            eligibilityRequirements: "Debe tener un diploma",
          },
        ],
      },
    ]);
  });

  it("splits and trims multiple facility IDs", () => {
    const { programs } = parseProgramCatalog(
      mockSheet([mockProgramRow({ L: " FAC-1 , FAC-2," })]),
    );

    expect(programs[0]?.facilityIds).toEqual(["FAC-1", "FAC-2"]);
  });

  it("ignores other facilities when the all-facilities sentinel is selected", () => {
    const { programs } = parseProgramCatalog(
      mockSheet([mockProgramRow({ L: `FAC-1, ${ALL_FACILITIES}` })]),
    );

    expect(programs[0]).toMatchObject({
      allFacilitiesOverride: true,
      facilityIds: [],
    });
  });

  it("throws with the sheet row number when a program references a category not in the sheet", () => {
    expect(() =>
      parseProgramCatalog(mockSheet([mockProgramRow({ I: "CAT-9" })])),
    ).toThrow("Programs row 6 references unknown category CAT-9");
  });

  it("throws with the sheet row number when a program references a facility not in the sheet", () => {
    expect(() =>
      parseProgramCatalog(mockSheet([mockProgramRow({ L: "FAC-1, FAC-9" })])),
    ).toThrow("Programs row 6 references unknown facility FAC-9");
  });

  it("does not check other facilities when the all-facilities sentinel is selected", () => {
    const { programs } = parseProgramCatalog(
      mockSheet([mockProgramRow({ L: `FAC-9, ${ALL_FACILITIES}` })]),
    );

    expect(programs[0]?.allFacilitiesOverride).toBe(true);
  });

  it("does not check references on inactive programs", () => {
    const { programs } = parseProgramCatalog(
      mockSheet([
        mockProgramRow(),
        mockProgramRow({ A: "PROG-2", I: "CAT-9", B: "Inactive" }),
      ]),
    );

    expect(programs).toHaveLength(1);
  });

  it("imports programs with a blank or Active status and skips any other status", () => {
    const { programs } = parseProgramCatalog(
      mockSheet([
        mockProgramRow({ A: "BLANK" }),
        mockProgramRow({ A: "ACTIVE", B: "Active" }),
        mockProgramRow({ A: "INACTIVE", B: "Inactive" }),
        mockProgramRow({ A: "DRAFT", B: "Draft" }),
      ]),
    );

    expect(programs.map(({ id }) => id)).toEqual(["BLANK", "ACTIVE"]);
  });

  it("skips blank rows", () => {
    const { programs } = parseProgramCatalog(
      mockSheet([[], mockProgramRow(), mockRow({})]),
    );

    expect(programs).toHaveLength(1);
  });

  it("throws with the sheet row number when an active program has no ID", () => {
    expect(() =>
      parseProgramCatalog(
        mockSheet([mockProgramRow(), mockProgramRow({ A: "" })]),
      ),
    ).toThrow("Programs row 7 has no program ID");
  });

  it("does not require an ID on inactive programs", () => {
    const { programs } = parseProgramCatalog(
      mockSheet([mockProgramRow(), mockProgramRow({ A: "", B: "Inactive" })]),
    );

    expect(programs).toHaveLength(1);
  });

  describe("repeated IDs", () => {
    it("throws with both row numbers when a category ID repeats", () => {
      expect(() =>
        parseProgramCatalog({
          ...mockSheet([mockProgramRow()]),
          categoryRows: [
            mockRow({ A: "CAT-1", B: "Education" }),
            mockRow({ A: "CAT-2", B: "Health" }),
            mockRow({ A: "CAT-1", B: "Education again" }),
          ],
        }),
      ).toThrow("Categories row 8 repeats ID CAT-1 from row 6");
    });

    it("throws with both row numbers when a facility ID repeats", () => {
      expect(() =>
        parseProgramCatalog({
          ...mockSheet([mockProgramRow()]),
          facilityRows: [
            mockRow({ A: ALL_FACILITIES }),
            mockRow({ A: "FAC-1", B: "Facility One" }),
            mockRow({ A: "FAC-1", B: "Facility One again" }),
          ],
        }),
      ).toThrow("Facilities row 8 repeats ID FAC-1 from row 7");
    });

    it("throws when a facility reuses the all-facilities sentinel ID", () => {
      expect(() =>
        parseProgramCatalog({
          ...mockSheet([mockProgramRow()]),
          facilityRows: [
            mockRow({ A: ALL_FACILITIES }),
            mockRow({ A: ALL_FACILITIES, B: "Not really all" }),
          ],
        }),
      ).toThrow(`Facilities row 7 repeats ID ${ALL_FACILITIES} from row 6`);
    });

    it("throws with both row numbers when an active program ID repeats", () => {
      expect(() =>
        parseProgramCatalog(
          mockSheet([
            mockProgramRow(),
            mockProgramRow({ A: "PROG-2" }),
            mockProgramRow({ A: "PROG-1", C: "Same ID" }),
          ]),
        ),
      ).toThrow("Programs row 8 repeats ID PROG-1 from row 6");
    });

    it("does not check IDs on inactive programs", () => {
      const { programs } = parseProgramCatalog(
        mockSheet([
          mockProgramRow(),
          mockProgramRow({ B: "Inactive", C: "Old version" }),
        ]),
      );

      expect(programs).toHaveLength(1);
    });
  });

  it("throws with the sheet row number when a program has no category", () => {
    expect(() =>
      parseProgramCatalog(mockSheet([mockProgramRow({ I: "" })])),
    ).toThrow("Programs row 6 has no category");
  });

  it("throws when a program has no English title", () => {
    expect(() =>
      parseProgramCatalog(mockSheet([mockProgramRow({ C: "" })])),
    ).toThrow();
  });

  it("leaves the date updated undefined when the cell is blank", () => {
    const { programs } = parseProgramCatalog(mockSheet([mockProgramRow()]));

    expect(programs[0]?.dateUpdated).toBeUndefined();
  });

  it.each(["1/15/2026", "2026-02-30", "Jan 15, 2026"])(
    "throws with the sheet row number on the invalid date %s",
    (date) => {
      expect(() =>
        parseProgramCatalog(mockSheet([mockProgramRow({ M: date })])),
      ).toThrow("Programs row 6 has an invalid date in column M");
    },
  );
});

describe("writeProgramCatalog", () => {
  const prisma = getPrismaClient({ stateCode: "US_MA", demo: false });

  const findPrograms = () =>
    prisma.program.findMany({
      orderBy: { id: "asc" },
      include: { facilities: { select: { id: true } } },
    });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  it("writes categories, facilities and programs with their links", async () => {
    const result = await writeProgramCatalog(
      prisma,
      parseProgramCatalog(
        mockSheet([mockProgramRow({ L: "FAC-1", M: "2026-01-15" })]),
      ),
    );

    expect(result).toEqual({
      categoryCount: 1,
      facilityCount: 2,
      programCount: 1,
      deletedProgramCount: 0,
      deletedCategoryCount: 0,
      deletedFacilityCount: 0,
    });
    expect(await prisma.programCategory.count()).toBe(1);
    expect(await prisma.programFacility.count()).toBe(2);
    expect(await findPrograms()).toEqual([
      expect.objectContaining({
        id: "PROG-1",
        categoryId: "CAT-1",
        dateUpdated: "2026-01-15",
        allFacilitiesOverride: false,
        deleted: false,
        facilities: [{ id: "FAC-1" }],
      }),
    ]);
  });

  it("replaces a program's facility links rather than adding to them", async () => {
    await writeProgramCatalog(
      prisma,
      parseProgramCatalog(mockSheet([mockProgramRow({ L: "FAC-1" })])),
    );
    await writeProgramCatalog(
      prisma,
      parseProgramCatalog(mockSheet([mockProgramRow({ L: "FAC-2" })])),
    );

    const [program] = await findPrograms();
    expect(program?.facilities).toEqual([{ id: "FAC-2" }]);
  });

  it("soft-deletes programs that are no longer in the sheet or are inactive", async () => {
    await writeProgramCatalog(
      prisma,
      parseProgramCatalog(
        mockSheet([
          mockProgramRow({ A: "KEPT" }),
          mockProgramRow({ A: "REMOVED" }),
          mockProgramRow({ A: "DEACTIVATED" }),
        ]),
      ),
    );

    const { programCount, deletedProgramCount } = await writeProgramCatalog(
      prisma,
      parseProgramCatalog(
        mockSheet([
          mockProgramRow({ A: "KEPT" }),
          mockProgramRow({ A: "DEACTIVATED", B: "Inactive" }),
        ]),
      ),
    );

    expect(programCount).toBe(1);
    expect(deletedProgramCount).toBe(2);
    expect(
      (await findPrograms()).map(({ id, deleted }) => ({ id, deleted })),
    ).toEqual([
      { id: "DEACTIVATED", deleted: true },
      { id: "KEPT", deleted: false },
      { id: "REMOVED", deleted: true },
    ]);
  });

  it("restores a soft-deleted program that returns to the sheet", async () => {
    await writeProgramCatalog(
      prisma,
      parseProgramCatalog(
        mockSheet([
          mockProgramRow({ A: "PROG-1" }),
          mockProgramRow({ A: "PROG-2" }),
        ]),
      ),
    );
    await writeProgramCatalog(
      prisma,
      parseProgramCatalog(mockSheet([mockProgramRow({ A: "PROG-1" })])),
    );
    await writeProgramCatalog(
      prisma,
      parseProgramCatalog(
        mockSheet([
          mockProgramRow({ A: "PROG-1" }),
          mockProgramRow({ A: "PROG-2" }),
        ]),
      ),
    );

    expect((await findPrograms()).every(({ deleted }) => !deleted)).toBe(true);
  });

  it("throws rather than deleting the whole catalog when there are no active programs", async () => {
    await writeProgramCatalog(
      prisma,
      parseProgramCatalog(mockSheet([mockProgramRow()])),
    );

    await expect(
      writeProgramCatalog(
        prisma,
        parseProgramCatalog(mockSheet([mockProgramRow({ B: "Inactive" })])),
      ),
    ).rejects.toThrow("No active programs to import");

    expect(await findPrograms()).toEqual([
      expect.objectContaining({ id: "PROG-1", deleted: false }),
    ]);
  });

  describe("soft-deleting categories and facilities", () => {
    const twoCategories = [
      mockRow({ A: "CAT-1", B: "Education" }),
      mockRow({ A: "CAT-2", B: "Vocational" }),
    ];

    const deletedFlags = (rows: { id: string; deleted: boolean }[]) =>
      rows.map(({ id, deleted }) => ({ id, deleted }));
    const findCategories = () =>
      prisma.programCategory.findMany({ orderBy: { id: "asc" } });
    const findFacilities = () =>
      prisma.programFacility.findMany({ orderBy: { id: "asc" } });

    it("soft-deletes categories that are no longer in the sheet", async () => {
      await writeProgramCatalog(
        prisma,
        parseProgramCatalog({
          ...mockSheet([mockProgramRow()]),
          categoryRows: twoCategories,
        }),
      );

      const { deletedCategoryCount } = await writeProgramCatalog(
        prisma,
        parseProgramCatalog(mockSheet([mockProgramRow()])),
      );

      expect(deletedCategoryCount).toBe(1);
      expect(deletedFlags(await findCategories())).toEqual([
        { id: "CAT-1", deleted: false },
        { id: "CAT-2", deleted: true },
      ]);
    });

    it("keeps a soft-deleted program's link to a soft-deleted category", async () => {
      await writeProgramCatalog(
        prisma,
        parseProgramCatalog({
          ...mockSheet([
            mockProgramRow({ A: "PROG-1" }),
            mockProgramRow({ A: "PROG-2", I: "CAT-2" }),
          ]),
          categoryRows: twoCategories,
        }),
      );

      const { deletedCategoryCount, deletedProgramCount } =
        await writeProgramCatalog(
          prisma,
          parseProgramCatalog(mockSheet([mockProgramRow({ A: "PROG-1" })])),
        );

      expect(deletedProgramCount).toBe(1);
      expect(deletedCategoryCount).toBe(1);
      expect(await findPrograms()).toEqual([
        expect.objectContaining({ id: "PROG-1", deleted: false }),
        expect.objectContaining({
          id: "PROG-2",
          categoryId: "CAT-2",
          deleted: true,
        }),
      ]);
    });

    it("soft-deletes facilities that are no longer in the sheet, keeping soft-deleted programs' links to them", async () => {
      await writeProgramCatalog(
        prisma,
        parseProgramCatalog(
          mockSheet([
            mockProgramRow({ A: "PROG-1", L: "FAC-1" }),
            mockProgramRow({ A: "PROG-2", L: "FAC-2" }),
          ]),
        ),
      );

      const { deletedFacilityCount } = await writeProgramCatalog(
        prisma,
        parseProgramCatalog({
          ...mockSheet([mockProgramRow({ A: "PROG-1", L: "FAC-1" })]),
          facilityRows: [
            mockRow({ A: ALL_FACILITIES }),
            mockRow({ A: "FAC-1", B: "Facility One" }),
          ],
        }),
      );

      expect(deletedFacilityCount).toBe(1);
      expect(deletedFlags(await findFacilities())).toEqual([
        { id: "FAC-1", deleted: false },
        { id: "FAC-2", deleted: true },
      ]);
      expect(await findPrograms()).toEqual([
        expect.objectContaining({
          id: "PROG-1",
          deleted: false,
          facilities: [{ id: "FAC-1" }],
        }),
        expect.objectContaining({
          id: "PROG-2",
          deleted: true,
          facilities: [{ id: "FAC-2" }],
        }),
      ]);
    });

    it("restores categories and facilities that return to the sheet", async () => {
      const fullSheet = {
        ...mockSheet([mockProgramRow({ L: "FAC-2" })]),
        categoryRows: twoCategories,
      };
      await writeProgramCatalog(prisma, parseProgramCatalog(fullSheet));
      await writeProgramCatalog(
        prisma,
        parseProgramCatalog({
          ...mockSheet([mockProgramRow({ L: "FAC-1" })]),
          facilityRows: [
            mockRow({ A: ALL_FACILITIES }),
            mockRow({ A: "FAC-1", B: "Facility One" }),
          ],
        }),
      );

      await writeProgramCatalog(prisma, parseProgramCatalog(fullSheet));

      expect(deletedFlags(await findCategories())).toEqual([
        { id: "CAT-1", deleted: false },
        { id: "CAT-2", deleted: false },
      ]);
      expect(deletedFlags(await findFacilities())).toEqual([
        { id: "FAC-1", deleted: false },
        { id: "FAC-2", deleted: false },
      ]);
    });

    it("keeps every facility in the sheet even when only all-facilities programs remain", async () => {
      await writeProgramCatalog(
        prisma,
        parseProgramCatalog(mockSheet([mockProgramRow({ L: "FAC-1, FAC-2" })])),
      );

      // no program links to a facility directly any more
      const { deletedFacilityCount } = await writeProgramCatalog(
        prisma,
        parseProgramCatalog(mockSheet([mockProgramRow({ L: ALL_FACILITIES })])),
      );

      expect(deletedFacilityCount).toBe(0);
      expect(deletedFlags(await findFacilities())).toEqual([
        { id: "FAC-1", deleted: false },
        { id: "FAC-2", deleted: false },
      ]);
      expect(await findPrograms()).toEqual([
        expect.objectContaining({
          allFacilitiesOverride: true,
          facilities: [],
        }),
      ]);
    });
  });
});
