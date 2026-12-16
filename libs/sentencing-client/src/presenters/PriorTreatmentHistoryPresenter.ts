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

import { makeAutoObservable, runInAction } from "mobx";

import { APIClient, OfflineAPIClient } from "../api";
import {
  CreatePriorTreatmentHistoryInput,
  DOCTreatmentHistory,
  PriorTreatmentHistory,
  TreatmentProgramCategory,
  UpdatePriorTreatmentHistoryInput,
} from "../components/OffenderAssessment/PriorTreatmentHistory/types";
import {
  getReportDOCTreatmentHistories,
  sortCategoriesByProgramCount,
} from "../components/OffenderAssessment/PriorTreatmentHistory/utils";
import { SARDetailsPresenter } from "./SARDetailsPresenter";

/**
 * Presenter for the Prior Treatment History section.
 *
 * Error handling: These methods intentionally propagate errors to the calling
 * component. The modal catches errors and displays user-friendly messages.
 * The exception is a save rejected because the SAR locked, which
 * SARDetailsPresenter.saveUnlessLocked handles by reloading the SAR.
 */
export class PriorTreatmentHistoryPresenter {
  constructor(
    private sarDetailsPresenter: SARDetailsPresenter,
    private apiClient: APIClient | OfflineAPIClient,
  ) {
    makeAutoObservable(this, {}, { autoBind: true });
  }

  get SARData() {
    return this.sarDetailsPresenter.SARData;
  }

  get defendantDeclinedToParticipate(): boolean {
    return this.sarDetailsPresenter.defendantDeclinedToParticipate;
  }

  get reportType(): SARDetailsPresenter["reportType"] {
    return this.sarDetailsPresenter.reportType;
  }

  get isLocked(): SARDetailsPresenter["isLocked"] {
    return this.sarDetailsPresenter.isLocked;
  }

  get isVictimImpactOnly(): SARDetailsPresenter["isVictimImpactOnly"] {
    return this.sarDetailsPresenter.isVictimImpactOnly;
  }

  startReportTypeChange(): void {
    this.sarDetailsPresenter.startReportTypeChange();
  }

  get priorTreatmentHistories(): PriorTreatmentHistory[] {
    return this.SARData?.priorTreatmentHistories ?? [];
  }

  get DOCTreatmentHistories(): DOCTreatmentHistory[] {
    return this.SARData?.client?.DOCTreatmentHistories ?? [];
  }

  /**
   * Returns the DOC treatment histories the report shows, most recently
   * completed first. See getReportDOCTreatmentHistories.
   */
  get filteredDOCTreatmentHistories(): DOCTreatmentHistory[] {
    return getReportDOCTreatmentHistories(
      this.DOCTreatmentHistories,
      this.SARData?.dueDate,
      this.SARData?.lockedAt,
    );
  }

  /**
   * Returns the DOC treatment histories the report shows, grouped by program
   * category.
   */
  get DOCTreatmentHistoriesByCategory(): Partial<
    Record<TreatmentProgramCategory, DOCTreatmentHistory[]>
  > {
    const filtered = this.filteredDOCTreatmentHistories;

    // Group by category dynamically
    const grouped: Partial<
      Record<TreatmentProgramCategory, DOCTreatmentHistory[]>
    > = {};

    filtered.forEach((history) => {
      const { programCategory } = history;
      if (programCategory) {
        const existing = grouped[programCategory] ?? [];
        grouped[programCategory] = [...existing, history];
      }
    });

    return grouped;
  }

  /**
   * DOC histories grouped by category, filtered to non-empty categories only,
   * in sortCategoriesByProgramCount order.
   */
  get DOCTreatmentHistoriesByCategoryEntries(): [
    TreatmentProgramCategory,
    DOCTreatmentHistory[],
  ][] {
    return sortCategoriesByProgramCount(
      (
        Object.entries(this.DOCTreatmentHistoriesByCategory) as [
          TreatmentProgramCategory,
          DOCTreatmentHistory[] | undefined,
        ][]
      ).filter(
        (entry): entry is [TreatmentProgramCategory, DOCTreatmentHistory[]] =>
          entry[1] !== undefined && entry[1].length > 0,
      ),
    );
  }

  async createPriorTreatmentHistory(
    data: CreatePriorTreatmentHistoryInput,
  ): Promise<void> {
    if (!this.SARData) return;

    const sarId = this.SARData.id;
    await this.sarDetailsPresenter.saveUnlessLocked(sarId, async () => {
      const result = await this.apiClient.createPriorTreatmentHistory({
        sarId,
        ...data,
      });
      runInAction(() => {
        if (this.SARData) {
          this.SARData.priorTreatmentHistories = [
            ...this.SARData.priorTreatmentHistories,
            result,
          ];
        }
      });
    });
  }

  async updatePriorTreatmentHistory(
    id: string,
    data: UpdatePriorTreatmentHistoryInput,
  ): Promise<void> {
    if (!this.SARData) return;

    await this.sarDetailsPresenter.saveUnlessLocked(
      this.SARData.id,
      async () => {
        await this.apiClient.updatePriorTreatmentHistory({ id, ...data });
        runInAction(() => {
          if (this.SARData) {
            const index = this.SARData.priorTreatmentHistories.findIndex(
              (e) => e.id === id,
            );
            if (index !== -1) {
              this.SARData.priorTreatmentHistories[index] = {
                ...this.SARData.priorTreatmentHistories[index],
                ...data,
              };
            }
          }
        });
      },
    );
  }

  async deletePriorTreatmentHistory(id: string): Promise<boolean> {
    if (!this.SARData) return false;

    return this.sarDetailsPresenter.saveUnlessLocked(
      this.SARData.id,
      async () => {
        await this.apiClient.deletePriorTreatmentHistory({ id });
        runInAction(() => {
          if (this.SARData) {
            this.SARData.priorTreatmentHistories =
              this.SARData.priorTreatmentHistories.filter((e) => e.id !== id);
          }
        });
      },
    );
  }

  async updatePriorTreatmentHistorySummary(value: string): Promise<void> {
    return this.sarDetailsPresenter.updateStringField(
      "priorTreatmentHistorySummary",
      value,
    );
  }

  markAsEdited(): void {
    this.sarDetailsPresenter.markFieldAsEditedLocally("priorTreatmentHistory");
  }
}
