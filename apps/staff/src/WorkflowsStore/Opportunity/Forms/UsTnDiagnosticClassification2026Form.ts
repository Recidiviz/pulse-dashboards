// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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
  deriveDcafFormData,
  prefillDcafFormData,
  stripTrusteeReworkPrefills,
  trusteeFormVersionStamp,
  UsTnInitialClassification2026DraftData,
} from "~datatypes";

import { prefilledCoverSheetData } from "../../../core/Paperwork/US_TN/CustodyReclassification/utils";
import { OpportunityFormComponentName } from "../../../core/WorkflowsLayouts";
import { UsTnInitialClassification2026Opportunity } from "../UsTn";
import { FormBase } from "./FormBase";

export class UsTnDiagnosticClassification2026Form extends FormBase<
  UsTnInitialClassification2026DraftData,
  UsTnInitialClassification2026Opportunity
> {
  get navigateToFormText(): string {
    return this.opportunity.isSubmitted
      ? "Review paperwork"
      : "Auto-fill paperwork";
  }

  get formContents(): OpportunityFormComponentName {
    return "FormUsTnDiagnosticClassification2026";
  }

  prefilledDataTransformer() {
    const {
      opportunity,
      opportunity: {
        person,
        record: { formInformation },
      },
    } = this;

    const dcafData = prefillDcafFormData(formInformation);

    const coverData = prefilledCoverSheetData(
      person,
      opportunity.type,
      formInformation,
    );

    const merged = { ...formInformation, ...coverData, ...dcafData };

    return this.rootStore.userStore.activeFeatureVariants.trusteeChecklistRework
      ? merged
      : stripTrusteeReworkPrefills(merged);
  }

  /** Records which trustee checklist the editor saw, which the CAF export has no other way to detect. */
  get draftDataStamp(): Record<string, string> {
    return trusteeFormVersionStamp(
      !!this.rootStore.userStore.activeFeatureVariants.trusteeChecklistRework,
    );
  }

  get derivedData() {
    return deriveDcafFormData(this.formData);
  }

  get formTemplateData() {
    const { person, formData, derivedData } = this;

    const now = new Date();

    return {
      ...formData,
      ...derivedData,
      omsId: person.externalId,
      downloadDate: now.toLocaleDateString(),
      downloadTime: now.toLocaleTimeString(),
    };
  }
}
