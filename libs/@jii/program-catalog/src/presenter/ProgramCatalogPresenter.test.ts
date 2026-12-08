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

import { DataAPI, ResidentRecord, UserStore } from "~@jii/data";

import type { Program, ProgramCatalogProps } from "../types";
import { ProgramCatalogPresenter } from "./ProgramCatalogPresenter";

vi.mock("@sentry/react");

const mockGetProgramsQuery = vi.fn();
const mockProgramListQuery = vi.fn();
const mockSetStarredProgramMutate = vi.fn();
const mockProgramStarMutate = vi.fn();
const mockTrackProgramDetailOpened = vi.fn();

const apiClient = {
  trpc: {
    resident: {
      getPrograms: { query: mockGetProgramsQuery },
      programList: { query: mockProgramListQuery },
      setStarredProgram: { mutate: mockSetStarredProgramMutate },
      programStar: { mutate: mockProgramStarMutate },
    },
  },
} as never as DataAPI;

const resident = {
  pseudonymizedId: "resident-1",
} as never as ResidentRecord;

const userStore = {
  segmentClient: { trackProgramDetailOpened: mockTrackProgramDetailOpened },
} as never as UserStore;

const baseConfig: ProgramCatalogProps = {
  stateCode: "US_AR",
  showCredits: false,
  showStars: true,
  learnMoreHref: "/learn-more",
};

/** A minimal valid program in the shape getPrograms returns; override fields to vary it */
function mockProgram(overrides: Partial<Program> = {}): Program {
  return {
    programId: "program-1",
    category: "Education",
    title: "GED prep",
    description: "Study for the GED",
    facilitiesOffered: ["North Unit"],
    availableAtAllFacilities: false,
    eligibilityRequirements: [],
    isStarred: false,
    ...overrides,
  } as Program;
}

/** Builds a presenter and hydrates it with the given programs from the v1 endpoint */
async function hydratedPresenter(
  programs: Program[],
  config: Partial<ProgramCatalogProps> = {},
) {
  mockGetProgramsQuery.mockResolvedValue(programs);
  const presenter = new ProgramCatalogPresenter(
    resident,
    apiClient,
    { ...baseConfig, ...config },
    userStore,
    "en",
  );
  await presenter.hydrate();
  return presenter;
}

describe("ProgramCatalogPresenter", () => {
  describe("hydration", () => {
    it("loads programs from getPrograms by default", async () => {
      const programs = [mockProgram()];
      const presenter = await hydratedPresenter(programs);

      expect(mockGetProgramsQuery).toHaveBeenCalledWith({
        pseudonymizedId: "resident-1",
        language: "en",
      });
      expect(mockProgramListQuery).not.toHaveBeenCalled();
      expect(presenter.hydrationState).toEqual({ status: "hydrated" });
      expect(presenter.programs).toEqual(programs);
    });

    it("loads and adapts programs from programList when v2Data is set", async () => {
      mockProgramListQuery.mockResolvedValue({
        categories: [
          { id: "category-education", translations: { name: "Education" } },
        ],
        facilities: [
          { id: "facility-north", translations: { name: "North Unit" } },
          { id: "facility-south", translations: { name: "South Unit" } },
        ],
        programs: [
          {
            id: "program-1",
            categoryId: "category-education",
            dateUpdated: null,
            allFacilitiesOverride: false,
            facilities: [{ id: "facility-north" }],
            stars: [],
            translations: {
              title: "GED prep",
              description: "Study for the GED",
              eligibilityRequirements: ["Must be 18", "Must have a sentence"],
            },
          },
          {
            id: "program-2",
            categoryId: "category-education",
            dateUpdated: null,
            allFacilitiesOverride: true,
            facilities: [],
            stars: [{ starred: true }],
            translations: { title: "Welding", description: "Learn to weld" },
          },
        ],
      });
      const presenter = new ProgramCatalogPresenter(
        resident,
        apiClient,
        { ...baseConfig, stateCode: "US_MA", v2Data: true },
        userStore,
        "es",
      );

      await presenter.hydrate();

      expect(mockProgramListQuery).toHaveBeenCalledWith({
        pseudonymizedId: "resident-1",
        language: "es",
      });
      expect(mockGetProgramsQuery).not.toHaveBeenCalled();
      expect(presenter.programs).toEqual([
        expect.objectContaining({
          programId: "program-1",
          category: "Education",
          title: "GED prep",
          facilitiesOffered: ["North Unit"],
          availableAtAllFacilities: false,
          eligibilityRequirements: ["Must be 18", "Must have a sentence"],
          isStarred: false,
        }),
        expect.objectContaining({
          programId: "program-2",
          isStarred: true,
        }),
      ]);
    });

    it("fails hydration when the programs request fails", async () => {
      mockGetProgramsQuery.mockRejectedValue(new Error("network error"));
      const presenter = new ProgramCatalogPresenter(
        resident,
        apiClient,
        baseConfig,
        userStore,
        "en",
      );

      await presenter.hydrate();

      expect(presenter.hydrationState.status).toBe("failed");
    });
  });

  describe("categories", () => {
    it("lists each program category once, sorted", async () => {
      const presenter = await hydratedPresenter([
        mockProgram({ programId: "1", category: "Vocational" }),
        mockProgram({ programId: "2", category: "Education" }),
        mockProgram({ programId: "3", category: "Vocational" }),
      ]);

      expect(presenter.categories).toEqual(["Education", "Vocational"]);
    });
  });

  describe("facilities", () => {
    it("lists each facility offered by a program once, sorted", async () => {
      const presenter = await hydratedPresenter([
        mockProgram({ programId: "1", facilitiesOffered: ["South Unit"] }),
        mockProgram({
          programId: "2",
          facilitiesOffered: ["North Unit", "South Unit"],
        }),
        mockProgram({
          programId: "3",
          facilitiesOffered: [],
          availableAtAllFacilities: true,
        }),
      ]);

      expect(presenter.facilities).toEqual(["North Unit", "South Unit"]);
    });

    it("lists every facility from programList with v2Data, including ones no program links to", async () => {
      mockProgramListQuery.mockResolvedValue({
        categories: [
          { id: "category-education", translations: { name: "Education" } },
        ],
        facilities: [
          { id: "facility-north", translations: { name: "North Unit" } },
          { id: "facility-south", translations: { name: "South Unit" } },
        ],
        programs: [
          {
            id: "program-1",
            categoryId: "category-education",
            dateUpdated: null,
            allFacilitiesOverride: true,
            facilities: [],
            stars: [],
            translations: {
              title: "GED prep",
              description: "Study",
              eligibilityRequirements: [],
            },
          },
        ],
      });
      const presenter = new ProgramCatalogPresenter(
        resident,
        apiClient,
        { ...baseConfig, stateCode: "US_MA", v2Data: true },
        userStore,
        "en",
      );

      await presenter.hydrate();

      expect(presenter.facilities).toEqual(["North Unit", "South Unit"]);
    });
  });

  describe("filteredPrograms", () => {
    const education = mockProgram({
      programId: "education",
      category: "Education",
      facilitiesOffered: ["North Unit"],
      numberOfDaysThatCanBeEarned: 30,
    });
    const vocational = mockProgram({
      programId: "vocational",
      category: "Vocational",
      facilitiesOffered: ["South Unit"],
      isStarred: true,
    });
    const everywhere = mockProgram({
      programId: "everywhere",
      category: "Vocational",
      facilitiesOffered: [],
      availableAtAllFacilities: true,
    });

    const ids = (programs: Program[]) => programs.map((p) => p.programId);

    it("returns every program when no filters are set", async () => {
      const presenter = await hydratedPresenter([
        education,
        vocational,
        everywhere,
      ]);

      expect(ids(presenter.filteredPrograms)).toEqual([
        "education",
        "vocational",
        "everywhere",
      ]);
      expect(presenter.filteredProgramCount).toBe(3);
      expect(presenter.hasActiveFilters).toBe(false);
    });

    it("leaves out programs without a title", async () => {
      const presenter = await hydratedPresenter([
        education,
        mockProgram({ programId: "untitled", title: "" }),
      ]);

      expect(ids(presenter.filteredPrograms)).toEqual(["education"]);
    });

    it("leaves out programs without credits when credits are shown", async () => {
      const presenter = await hydratedPresenter([education, vocational], {
        showCredits: true,
      });

      expect(ids(presenter.filteredPrograms)).toEqual(["education"]);
    });

    it("filters by category", async () => {
      const presenter = await hydratedPresenter([
        education,
        vocational,
        everywhere,
      ]);

      presenter.setSelectedCategory("Vocational");

      expect(ids(presenter.filteredPrograms)).toEqual([
        "vocational",
        "everywhere",
      ]);
      expect(presenter.hasActiveFilters).toBe(true);
    });

    it("filters by facility, also showing programs offered at all facilities", async () => {
      const presenter = await hydratedPresenter([
        education,
        vocational,
        everywhere,
      ]);

      presenter.setSelectedFacility("North Unit");

      expect(ids(presenter.filteredPrograms)).toEqual([
        "education",
        "everywhere",
      ]);
    });

    it("filters to programs that earn credits", async () => {
      const presenter = await hydratedPresenter([
        education,
        vocational,
        everywhere,
      ]);

      presenter.setShowOnlyEarnCredits(true);

      expect(ids(presenter.filteredPrograms)).toEqual(["education"]);
    });

    it("filters to starred programs", async () => {
      const presenter = await hydratedPresenter([
        education,
        vocational,
        everywhere,
      ]);

      presenter.setShowOnlyStarred(true);

      expect(ids(presenter.filteredPrograms)).toEqual(["vocational"]);
    });

    it("combines filters", async () => {
      const presenter = await hydratedPresenter([
        education,
        vocational,
        everywhere,
      ]);

      presenter.setSelectedCategory("Vocational");
      presenter.setSelectedFacility("North Unit");

      expect(ids(presenter.filteredPrograms)).toEqual(["everywhere"]);
    });

    it("clears every filter at once", async () => {
      const presenter = await hydratedPresenter([
        education,
        vocational,
        everywhere,
      ]);
      presenter.setSelectedCategory("Vocational");
      presenter.setSelectedFacility("North Unit");
      presenter.setShowOnlyEarnCredits(true);
      presenter.setShowOnlyStarred(true);

      presenter.clearAllFilters();

      expect(presenter.hasActiveFilters).toBe(false);
      expect(presenter.filteredProgramCount).toBe(3);
    });

    describe("sort order", () => {
      // programs arrive sorted by title; their categories, facilities, stars
      // and credits are interleaved so filtering can't preserve order by accident
      const sortedPrograms = [
        mockProgram({
          programId: "anger-management",
          title: "Anger management",
          category: "Wellness",
          facilitiesOffered: ["North Unit"],
          isStarred: true,
        }),
        mockProgram({
          programId: "barbering",
          title: "Barbering",
          category: "Vocational",
          facilitiesOffered: ["South Unit"],
          numberOfDaysThatCanBeEarned: 30,
        }),
        mockProgram({
          programId: "cooking",
          title: "Cooking",
          category: "Vocational",
          facilitiesOffered: [],
          availableAtAllFacilities: true,
          isStarred: true,
        }),
        mockProgram({
          programId: "drafting",
          title: "Drafting",
          category: "Vocational",
          facilitiesOffered: ["North Unit"],
          numberOfDaysThatCanBeEarned: 30,
        }),
        mockProgram({
          programId: "ethics",
          title: "Ethics",
          category: "Education",
          facilitiesOffered: ["South Unit"],
          isStarred: true,
          numberOfDaysThatCanBeEarned: 30,
        }),
        mockProgram({
          programId: "ged-prep",
          title: "GED prep",
          category: "Education",
          facilitiesOffered: ["North Unit"],
        }),
      ];
      const allTitles = sortedPrograms.map((p) => p.title);

      const titles = (programs: Program[]) => programs.map((p) => p.title);

      // each step builds on the ones before it, so filters are added and
      // removed in sequence
      const filterSteps: Array<{
        step: string;
        apply: (presenter: ProgramCatalogPresenter) => void;
        expected: string[];
      }> = [
        { step: "no filters", apply: () => undefined, expected: allTitles },
        {
          step: "add facility",
          apply: (p) => p.setSelectedFacility("North Unit"),
          expected: ["Anger management", "Cooking", "Drafting", "GED prep"],
        },
        {
          step: "add starred",
          apply: (p) => p.setShowOnlyStarred(true),
          expected: ["Anger management", "Cooking"],
        },
        {
          step: "remove facility",
          apply: (p) => p.setSelectedFacility(undefined),
          expected: ["Anger management", "Cooking", "Ethics"],
        },
        {
          step: "remove starred",
          apply: (p) => p.setShowOnlyStarred(false),
          expected: allTitles,
        },
        {
          step: "add category",
          apply: (p) => p.setSelectedCategory("Vocational"),
          expected: ["Barbering", "Cooking", "Drafting"],
        },
        {
          step: "add earn credits",
          apply: (p) => p.setShowOnlyEarnCredits(true),
          expected: ["Barbering", "Drafting"],
        },
        {
          step: "add another facility",
          apply: (p) => p.setSelectedFacility("South Unit"),
          expected: ["Barbering"],
        },
        {
          step: "remove category",
          apply: (p) => p.setSelectedCategory(undefined),
          expected: ["Barbering", "Ethics"],
        },
        {
          step: "remove earn credits",
          apply: (p) => p.setShowOnlyEarnCredits(false),
          expected: ["Barbering", "Cooking", "Ethics"],
        },
        {
          step: "clear all filters",
          apply: (p) => p.clearAllFilters(),
          expected: allTitles,
        },
      ];

      it.each(
        filterSteps.map(({ step, expected }, index) => ({
          step,
          expected,
          index,
        })),
      )(
        "keeps programs sorted by title after step $index: $step",
        async ({ expected, index }) => {
          const presenter = await hydratedPresenter(sortedPrograms);

          filterSteps
            .slice(0, index + 1)
            .forEach(({ apply }) => apply(presenter));

          expect(titles(presenter.filteredPrograms)).toEqual(expected);
        },
      );

      it("keeps programs sorted by title within each category group", async () => {
        const presenter = await hydratedPresenter(sortedPrograms);
        const grouped = () =>
          presenter.filteredProgramsByCategory.map(({ category, programs }) => [
            category,
            titles(programs),
          ]);

        expect(grouped()).toEqual([
          ["Education", ["Ethics", "GED prep"]],
          ["Vocational", ["Barbering", "Cooking", "Drafting"]],
          ["Wellness", ["Anger management"]],
        ]);

        presenter.setSelectedFacility("South Unit");

        expect(grouped()).toEqual([
          ["Education", ["Ethics"]],
          ["Vocational", ["Barbering", "Cooking"]],
        ]);

        presenter.setSelectedFacility(undefined);

        expect(grouped()).toEqual([
          ["Education", ["Ethics", "GED prep"]],
          ["Vocational", ["Barbering", "Cooking", "Drafting"]],
          ["Wellness", ["Anger management"]],
        ]);
      });
    });
  });

  describe("grouping by category", () => {
    it("groups filtered programs by category in sorted order, leaving out empty categories", async () => {
      const presenter = await hydratedPresenter([
        mockProgram({
          programId: "1",
          category: "Vocational",
          facilitiesOffered: ["North Unit"],
        }),
        mockProgram({
          programId: "2",
          category: "Education",
          facilitiesOffered: ["South Unit"],
        }),
      ]);

      presenter.setSelectedFacility("North Unit");

      expect(
        presenter.filteredProgramsByCategory.map(({ category, programs }) => ({
          category,
          ids: programs.map((p) => p.programId),
        })),
      ).toEqual([{ category: "Vocational", ids: ["1"] }]);
    });

    it("counts every program per category, ignoring filters", async () => {
      const presenter = await hydratedPresenter([
        mockProgram({ programId: "1", category: "Vocational" }),
        mockProgram({ programId: "2", category: "Vocational" }),
        mockProgram({ programId: "3", category: "Education" }),
      ]);

      presenter.setSelectedCategory("Education");

      expect(presenter.totalProgramsByCategory).toEqual(
        new Map([
          ["Vocational", 2],
          ["Education", 1],
        ]),
      );
    });
  });

  describe("lastUpdatedDate", () => {
    it("is the most recent date any program was added or updated", async () => {
      const presenter = await hydratedPresenter([
        mockProgram({
          programId: "1",
          dateAddedOrUpdated: new Date("2026-01-15"),
        }),
        mockProgram({
          programId: "2",
          dateAddedOrUpdated: new Date("2026-03-01"),
        }),
        mockProgram({ programId: "3" }),
      ]);

      expect(presenter.lastUpdatedDate).toEqual(new Date("2026-03-01"));
    });

    it("uses the data load baseline when it is more recent than any program", async () => {
      const presenter = await hydratedPresenter(
        [
          mockProgram({
            programId: "1",
            dateAddedOrUpdated: new Date("2026-01-15"),
          }),
        ],
        { dataLoadBaselineDate: new Date("2026-02-02") },
      );

      expect(presenter.lastUpdatedDate).toEqual(new Date("2026-02-02"));
    });

    it("is null when there are no programs", async () => {
      const presenter = await hydratedPresenter([], {
        dataLoadBaselineDate: new Date("2026-02-02"),
      });

      expect(presenter.lastUpdatedDate).toBeNull();
    });
  });

  describe("toggleStarred", () => {
    it("stars a program right away and saves it", async () => {
      mockSetStarredProgramMutate.mockResolvedValue({ success: true });
      const presenter = await hydratedPresenter([mockProgram()]);
      const [program] = presenter.programs ?? [];
      if (!program) throw new Error("expected a program");

      await presenter.toggleStarred(program);

      expect(program.isStarred).toBe(true);
      expect(mockSetStarredProgramMutate).toHaveBeenCalledWith({
        pseudonymizedId: "resident-1",
        programId: "program-1",
        title: "GED prep",
        isStarred: true,
      });
    });

    it("reverts the star and reports the error when saving fails", async () => {
      const error = new Error("network error");
      mockSetStarredProgramMutate.mockRejectedValue(error);
      const presenter = await hydratedPresenter([
        mockProgram({ isStarred: true }),
      ]);
      const [program] = presenter.programs ?? [];
      if (!program) throw new Error("expected a program");

      await presenter.toggleStarred(program);

      expect(mockSetStarredProgramMutate).toHaveBeenCalledWith(
        expect.objectContaining({ isStarred: false }),
      );
      expect(program.isStarred).toBe(true);
      expect(captureException).toHaveBeenCalledWith(error);
    });

    describe("with v2Data", () => {
      async function hydratedV2Presenter(isStarred: boolean) {
        mockProgramListQuery.mockResolvedValue({
          categories: [
            { id: "category-education", translations: { name: "Education" } },
          ],
          facilities: [],
          programs: [
            {
              id: "program-1",
              categoryId: "category-education",
              dateUpdated: null,
              allFacilitiesOverride: true,
              facilities: [],
              stars: isStarred ? [{ starred: true }] : [],
              translations: { title: "GED prep", description: "Study" },
            },
          ],
        });
        const presenter = new ProgramCatalogPresenter(
          resident,
          apiClient,
          { ...baseConfig, stateCode: "US_MA", v2Data: true },
          userStore,
          "en",
        );
        await presenter.hydrate();
        const [program] = presenter.programs ?? [];
        if (!program) throw new Error("expected a program");
        return { presenter, program };
      }

      it("saves the star with programStar", async () => {
        mockProgramStarMutate.mockResolvedValue({});
        const { presenter, program } = await hydratedV2Presenter(false);

        await presenter.toggleStarred(program);

        expect(program.isStarred).toBe(true);
        expect(mockProgramStarMutate).toHaveBeenCalledWith({
          pseudonymizedId: "resident-1",
          programId: "program-1",
          isStarred: true,
        });
        expect(mockSetStarredProgramMutate).not.toHaveBeenCalled();
      });

      it("reverts the star and reports the error when saving fails", async () => {
        const error = new Error("network error");
        mockProgramStarMutate.mockRejectedValue(error);
        const { presenter, program } = await hydratedV2Presenter(true);

        await presenter.toggleStarred(program);

        expect(mockProgramStarMutate).toHaveBeenCalledWith(
          expect.objectContaining({ isStarred: false }),
        );
        expect(program.isStarred).toBe(true);
        expect(captureException).toHaveBeenCalledWith(error);
      });
    });
  });

  describe("setSelectedProgram", () => {
    it("tracks that the program's details were opened", async () => {
      const presenter = await hydratedPresenter([mockProgram()]);
      const [program] = presenter.programs ?? [];

      presenter.setSelectedProgram(program);

      expect(presenter.selectedProgram).toBe(program);
      expect(mockTrackProgramDetailOpened).toHaveBeenCalledWith({
        justiceInvolvedPersonPseudoId: "resident-1",
        programId: "program-1",
        title: "GED prep",
      });
    });

    it("does not track closing the details", async () => {
      const presenter = await hydratedPresenter([mockProgram()]);

      presenter.setSelectedProgram(undefined);

      expect(presenter.selectedProgram).toBeUndefined();
      expect(mockTrackProgramDetailOpened).not.toHaveBeenCalled();
    });
  });
});
