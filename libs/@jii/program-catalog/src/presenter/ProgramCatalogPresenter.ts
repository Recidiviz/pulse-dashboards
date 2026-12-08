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
import { group, rollup } from "d3-array";
import { max } from "date-fns";
import { isUndefined, sortBy, uniq } from "lodash";
import { makeAutoObservable, runInAction } from "mobx";

import { DataAPI, ResidentRecord, UserStore } from "~@jii/data";
import { TranslationLanguage } from "~@jii/schemas";
import {
  Hydratable,
  HydratesFromSource,
  HydrationState,
} from "~hydration-utils";

import type { Program, ProgramCatalogProps } from "../types";
import { programDataV2Adapter } from "./programDataV2Adapter";

export class ProgramCatalogPresenter implements Hydratable {
  programs?: Program[];

  private v2Facilities?: Array<string>;

  // Filter state (observable)
  selectedCategory?: string;
  selectedFacility?: string;
  showOnlyEarnCredits = false;
  showOnlyStarred = false;

  selectedProgram?: Program;

  constructor(
    private readonly resident: ResidentRecord,
    private readonly apiClient: DataAPI,
    readonly config: ProgramCatalogProps,
    private readonly userStore: UserStore,
    private readonly language: TranslationLanguage,
  ) {
    makeAutoObservable(this, { config: false }, { autoBind: true });

    this.hydrator = new HydratesFromSource({
      expectPopulated: [this.expectProgramsPopulated],
      populate: async () => {
        await this.populatePrograms();
      },
    });
  }

  get residentId() {
    return this.resident.pseudonymizedId;
  }

  private hydrator: HydratesFromSource;

  get hydrationState(): HydrationState {
    return this.hydrator.hydrationState;
  }

  hydrate(): Promise<void> {
    return this.hydrator.hydrate();
  }

  private async populatePrograms() {
    if (this.config.v2Data) {
      const catalog = await this.apiClient.trpc.resident.programList.query({
        pseudonymizedId: this.residentId,
        language: this.language,
      });
      const { programs, facilities } = programDataV2Adapter(catalog);
      runInAction(() => {
        // we expect that the backend has sorted these both by name
        this.programs = programs;
        this.v2Facilities = facilities;
      });
      return;
    }

    this.programs = await this.apiClient.trpc.resident.getPrograms.query({
      pseudonymizedId: this.residentId,
      language: this.language,
    });
  }

  private expectProgramsPopulated() {
    if (this.programs === undefined) {
      throw new Error("Failed to populate programs");
    }
  }

  // Computed properties

  get lastUpdatedDate(): Date | null {
    if (!this.programs || this.programs.length === 0) return null;

    const dates: Date[] = this.programs
      .map((p) => p.dateAddedOrUpdated)
      .filter((d): d is Date => d instanceof Date);

    if (this.config.dataLoadBaselineDate) {
      dates.push(this.config.dataLoadBaselineDate);
    }

    return dates.length ? max(dates) : null;
  }

  get filteredProgramsByCategory(): {
    category: string;
    programs: Program[];
  }[] {
    const programsByCategory = group(this.filteredPrograms, (p) => p.category);
    return this.categories.flatMap((category) => {
      const programs = programsByCategory.get(category);
      return programs ? [{ category, programs }] : [];
    });
  }

  get categories(): string[] {
    if (!this.programs) return [];
    // TODO(JII2-187): backend returns sorted categories list
    return sortBy(uniq(this.programs.map((p) => p.category)));
  }

  get facilities(): string[] {
    if (this.config.v2Data) {
      return this.v2Facilities ?? [];
    }

    if (!this.programs) return [];
    // programs available everywhere carry no facilities, so they contribute
    // nothing here — there is no magic value to filter back out
    return sortBy(uniq(this.programs.flatMap((p) => p.facilitiesOffered)));
  }

  get filteredPrograms(): Program[] {
    if (!this.programs) return [];

    return this.programs.filter((program) => {
      // Filter broken programs
      if (
        program.title === "" ||
        (this.config.showCredits &&
          isUndefined(program.numberOfDaysThatCanBeEarned))
      ) {
        return false;
      }

      // Category filter
      if (this.selectedCategory && program.category !== this.selectedCategory) {
        return false;
      }

      // Facility filter
      // When a specific facility is selected, also show programs available everywhere
      if (
        this.selectedFacility &&
        !program.availableAtAllFacilities &&
        !program.facilitiesOffered.includes(this.selectedFacility)
      ) {
        return false;
      }

      // Earn credits filter
      if (this.showOnlyEarnCredits && !program.numberOfDaysThatCanBeEarned) {
        return false;
      }

      // Starred filter
      if (this.showOnlyStarred && !program.isStarred) {
        return false;
      }

      return true;
    });
  }

  get totalProgramsByCategory(): Map<string, number> {
    return rollup(
      this.programs ?? [],
      (v) => v.length,
      (d) => d.category,
    );
  }

  get filteredProgramCount(): number {
    return this.filteredPrograms.length;
  }

  // Actions

  setSelectedCategory(category?: string): void {
    this.selectedCategory = category;
  }

  setSelectedFacility(facility?: string): void {
    this.selectedFacility = facility;
  }

  setShowOnlyEarnCredits(value: boolean): void {
    this.showOnlyEarnCredits = value;
  }

  setShowOnlyStarred(value: boolean): void {
    this.showOnlyStarred = value;
  }

  async toggleStarred(program: Program): Promise<void> {
    if (!this.programs) return;

    const isCurrentlyStarred = program.isStarred;

    // Optimistic update - update the program directly
    program.isStarred = !isCurrentlyStarred;

    try {
      // Persist to backend
      if (this.config.v2Data) {
        await this.apiClient.trpc.resident.programStar.mutate({
          pseudonymizedId: this.residentId,
          programId: program.programId,
          isStarred: !isCurrentlyStarred,
        });
      } else {
        await this.apiClient.trpc.resident.setStarredProgram.mutate({
          pseudonymizedId: this.residentId,
          programId: program.programId,
          title: program.title,
          isStarred: !isCurrentlyStarred,
        });
      }
    } catch (error) {
      // Revert optimistic update on error
      runInAction(() => {
        program.isStarred = isCurrentlyStarred;
      });
      captureException(error);
    }
  }

  setSelectedProgram(program?: Program): void {
    this.selectedProgram = program;
    if (program) {
      this.userStore.segmentClient.trackProgramDetailOpened({
        justiceInvolvedPersonPseudoId: this.resident.pseudonymizedId,
        programId: program.programId,
        title: program.title,
      });
    }
  }

  clearAllFilters(): void {
    this.selectedCategory = undefined;
    this.selectedFacility = undefined;
    this.showOnlyEarnCredits = false;
    this.showOnlyStarred = false;
  }

  get hasActiveFilters(): boolean {
    return (
      !!this.selectedCategory ||
      !!this.selectedFacility ||
      this.showOnlyEarnCredits ||
      this.showOnlyStarred
    );
  }
}
