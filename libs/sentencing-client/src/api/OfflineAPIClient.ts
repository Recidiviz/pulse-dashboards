// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2024 Recidiviz, Inc.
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
  FormAttributes,
  MutableSARAttributes,
  SignSARInput,
} from "../components/CaseDetails/types";
import {
  FrequencyOfUse,
  MethodOfUse,
  SubstanceType,
} from "../components/OffenderAssessment/SubstanceUse/constants";
import { SentencingStore } from "../datastores/SentencingStore";
import {
  Case,
  Insight,
  Opportunities,
  SAR,
  SARInsightResponse,
  SARsByClient,
  Staff,
  Supervisor,
} from "./APIClient";

export class OfflineAPIClient {
  private editableInfo: Map<string, unknown> = new Map();

  constructor(public readonly sentencingStore: SentencingStore) {}

  async getStaffInfo(): Promise<Staff> {
    const { StaffInfoFixture } = await import(
      "./offlineFixtures/StaffInfoFixtures"
    );
    return {
      ...StaffInfoFixture,
      hasLoggedIn:
        this.editableInfo.has("hasLoggedIn") ?? StaffInfoFixture.hasLoggedIn,
    };
  }

  async getSupervisorInfo(): Promise<Supervisor> {
    const { StaffInfoFixture } = await import(
      "./offlineFixtures/StaffInfoFixtures"
    );
    return {
      ...StaffInfoFixture,
      externalId: undefined,
      supervisorDashboardStats: undefined,
      districtId: null,
    };
  }

  setIsFirstLogin() {
    this.editableInfo.set("hasLoggedIn", true);
  }

  async getCaseDetails(caseId: string): Promise<Case> {
    const { CaseDetailsFixture } = await import(
      "./offlineFixtures/CaseDetailsFixtures"
    );
    return CaseDetailsFixture?.[caseId];
  }

  updateCaseDetails(caseId: string, updates: FormAttributes) {
    // Get existing info or start a new object
    const info = this.editableInfo.get(caseId) ?? {};
    Object.entries(updates).forEach(([key, value]) => {
      (info as Record<string, unknown>)[key] = value;
    });
    this.editableInfo.set(caseId, info);
  }

  async getCommunityOpportunities(): Promise<Opportunities> {
    return [];
  }

  async getOffenses(): Promise<string[]> {
    return [];
  }

  async getCounties(): Promise<string[]> {
    return [];
  }

  async getInsight(): Promise<Insight> {
    const { InsightFixture } = await import(
      "./offlineFixtures/InsightFixtures"
    );
    return InsightFixture;
  }

  async getSARInsight(): Promise<SARInsightResponse> {
    const { SARInsightFixture } = await import(
      "./offlineFixtures/InsightFixtures"
    );
    return { insight: SARInsightFixture, dataAsOf: new Date() };
  }

  async getSARsByClient(): Promise<SARsByClient> {
    return [];
  }

  async getSARDetails(sarId: string): Promise<SAR> {
    const { SARDetailsFixture } = await import(
      "./offlineFixtures/SARDetailsFixtures"
    );
    return SARDetailsFixture?.[sarId] ?? SARDetailsFixture["default"];
  }

  updateSARDetails(sarID: string, updates: Partial<MutableSARAttributes>) {
    // Get existing info or start a new object
    const info = this.editableInfo.get(sarID) ?? {};
    Object.entries(updates).forEach(([key, value]) => {
      (info as Record<string, unknown>)[key] = value;
    });
    this.editableInfo.set(sarID, info);
  }

  // Offline signatures aren't saved; getSARDetails always returns the fixture.
  async signSAR(_input: SignSARInput) {
    return { signedAt: new Date() };
  }

  // Offline opens aren't logged; there's no activity log to show them in.
  async recordSAROpened(_id: string) {
    return;
  }

  // Offline downloads aren't logged either.
  async recordSARDownloaded(_id: string) {
    return;
  }

  async lockSAR(_id: string) {
    return { lockedAt: new Date(), isManuallyUnlocked: false };
  }

  async unlockSAR(_id: string) {
    return { lockedAt: null, isManuallyUnlocked: true };
  }

  // Employment History CRUD stubs for offline mode
  async createEmploymentHistory(input: {
    sarId: string;
    employerName?: string | null;
    startDate?: Date | null;
    endDate?: Date | null;
    verifiedByReportAuthor?: boolean | null;
  }) {
    return {
      id: `offline-${Date.now()}`,
      createdAt: new Date(),
      employerName: input.employerName ?? null,
      startDate: input.startDate ?? null,
      endDate: input.endDate ?? null,
      verifiedByReportAuthor: input.verifiedByReportAuthor ?? null,
      importedFromDOC: false,
    };
  }

  async updateEmploymentHistory(_input: {
    id: string;
    employerName?: string | null;
    startDate?: Date | null;
    endDate?: Date | null;
    verifiedByReportAuthor?: boolean | null;
  }) {
    // No-op for offline mode
  }

  async deleteEmploymentHistory(_input: { id: string }) {
    // No-op for offline mode
  }

  // Substance Use History CRUD stubs for offline mode
  async createDrugHistory(input: {
    sarId: string;
    substance?: SubstanceType | null;
    ageOfRegularUse?: number | null;
    admitsToCurrentUse?: boolean;
    lastUse?: Date | null;
    heaviestUse?: FrequencyOfUse | null;
    method?: MethodOfUse | null;
  }) {
    return {
      id: `offline-${Date.now()}`,
      admitsToCurrentUse: input.admitsToCurrentUse ?? false,
      substance: input.substance ?? null,
      ageOfRegularUse: input.ageOfRegularUse ?? null,
      lastUse: input.lastUse ?? null,
      heaviestUse: input.heaviestUse ?? null,
      method: input.method ?? null,
    };
  }

  async updateDrugHistory(_input: {
    id: string;
    substance?: SubstanceType | null;
    ageOfRegularUse?: number | null;
    admitsToCurrentUse?: boolean;
    lastUse?: Date | null;
    heaviestUse?: FrequencyOfUse | null;
    method?: MethodOfUse | null;
  }) {
    // No-op for offline mode
  }

  async deleteDrugHistory(_input: { id: string }) {
    // No-op for offline mode
  }

  // Prior Treatment History CRUD stubs for offline mode
  async createPriorTreatmentHistory(input: {
    sarId: string;
    programName?: string | null;
    yearCompleted?: number | null;
    verifiedByReportAuthor?: boolean | null;
  }) {
    return {
      id: `offline-${Date.now()}`,
      programName: input.programName ?? null,
      yearCompleted: input.yearCompleted ?? null,
      verifiedByReportAuthor: input.verifiedByReportAuthor ?? null,
    };
  }

  async updatePriorTreatmentHistory(_input: {
    id: string;
    programName?: string | null;
    yearCompleted?: number | null;
    verifiedByReportAuthor?: boolean | null;
  }) {
    // No-op for offline mode
  }

  async deletePriorTreatmentHistory(_input: { id: string }) {
    // No-op for offline mode
  }
}
