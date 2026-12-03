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

import { SAR } from "../api";
import { SignatureRole } from "../components/CaseDetails/types";
import { SignatureData } from "../components/Summary/ReportSignature";
import { SARDetailsPresenter } from "./SARDetailsPresenter";

function setSignature(sar: SAR, role: SignatureRole, data: SignatureData) {
  if (role === "Officer") {
    sar.officerSignature = data.signature;
    sar.officerTitle = data.title;
    sar.officerLastSignedAt = data.lastSignedAt;
  } else {
    sar.supervisorSignature = data.signature;
    sar.supervisorTitle = data.title;
    sar.supervisorLastSignedAt = data.lastSignedAt;
  }
}

/**
 * Presenter for a SAR's officer and supervisor signatures: who can sign, the
 * signatures themselves, and saving a new one.
 */
export class SARSignaturePresenter {
  constructor(private sarDetailsPresenter: SARDetailsPresenter) {
    makeAutoObservable(this, {}, { autoBind: true });
  }

  // Delegate to parent for SAR data access
  get SARData() {
    return this.sarDetailsPresenter.SARData;
  }

  get isLocked(): boolean {
    return this.sarDetailsPresenter.isLocked;
  }

  private get sentencingStore() {
    return this.sarDetailsPresenter.sentencingStore;
  }

  get SARIsAssignedToCurrentUser(): boolean {
    const currentUserId =
      this.sentencingStore.staffStore.staffInfo?.pseudonymizedId;
    const assignedId = this.SARData?.staff?.pseudonymizedId;

    if (!currentUserId || !assignedId) return false;
    return currentUserId === assignedId;
  }

  /**
   * True when the current user supervises the district of the PO assigned to
   * this SAR, which is who the server lets sign as supervisor.
   */
  get isAssigneesDistrictSupervisor(): boolean {
    const supervisedDistrictId =
      this.sentencingStore.staffStore.staffInfo?.supervisedDistrictId;
    return (
      !this.SARIsAssignedToCurrentUser &&
      !!supervisedDistrictId &&
      supervisedDistrictId === this.SARData?.staff?.districtId
    );
  }

  get officerSignatureData(): SignatureData {
    return {
      signature: this.SARData?.officerSignature ?? null,
      title: this.SARData?.officerTitle ?? null,
      lastSignedAt: this.SARData?.officerLastSignedAt ?? null,
    };
  }

  get supervisorSignatureData(): SignatureData {
    return {
      signature: this.SARData?.supervisorSignature ?? null,
      title: this.SARData?.supervisorTitle ?? null,
      lastSignedAt: this.SARData?.supervisorLastSignedAt ?? null,
    };
  }

  async signOfficer(signature: string, title: string): Promise<void> {
    await this.sign("Officer", signature, title);
  }

  async signSupervisor(signature: string, title: string): Promise<void> {
    await this.sign("Supervisor", signature, title);
  }

  // Shows the signature right away, then replaces its time with the one the
  // server saved. Puts back the previous signature if the save fails.
  private async sign(
    role: SignatureRole,
    signature: string,
    title: string,
  ): Promise<void> {
    const sarData = this.SARData;
    if (!sarData || this.isLocked) return;

    const previousSignature =
      role === "Officer"
        ? this.officerSignatureData
        : this.supervisorSignatureData;
    runInAction(() =>
      setSignature(sarData, role, {
        signature,
        title,
        lastSignedAt: new Date(),
      }),
    );

    try {
      const saved = await this.sarDetailsPresenter.saveUnlessLocked(
        sarData.id,
        async () => {
          const { signedAt } = await this.sentencingStore.apiClient.signSAR({
            id: sarData.id,
            role,
            signature,
            title,
          });
          runInAction(() =>
            setSignature(sarData, role, {
              signature,
              title,
              lastSignedAt: signedAt,
            }),
          );
        },
      );
      if (!saved) return;
      this.sentencingStore.analyticsStore.trackSARSignatureAdded({
        viewedBy: this.sentencingStore.staffStore.staffInfo?.pseudonymizedId,
        caseId: sarData.id,
        investigationExternalId: sarData.externalId,
        signatureRole: role,
      });
    } catch (e) {
      runInAction(() => setSignature(sarData, role, previousSignature));
      throw e;
    }
  }
}
