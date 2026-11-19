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

import { observer } from "mobx-react-lite";
import { useState } from "react";

import { formatWorkflowsDate } from "../../../utils/formatStrings";
import { classificationPdfFilename } from "../../Paperwork/US_MI/MiClassification/classificationPdfFilename";
import { summaryFromSnapshot } from "../../Paperwork/US_MI/MiClassification/classificationSummary";
import { OverrideContainer } from "../../Paperwork/US_MI/MiClassification/Screens/OverrideStyle";
import {
  saveClassificationPdf,
  UsMiClassificationPrintPreview,
} from "../../Paperwork/US_MI/MiClassification/Screens/PrintPreview";
import { UsMiClassificationReadOnlyCard } from "../../Paperwork/US_MI/MiClassification/Screens/ReadOnlyCard";
import { UsMiClassificationSummaryBanner } from "../../Paperwork/US_MI/MiClassification/Screens/SummaryBanner";
import type { PastClassificationViewProps } from "../config";

/**
 * A completed Michigan classification shown read-only, as its final screen
 * showed it. Snapshots too old to print show fallback instead.
 */
export const UsMiPastClassification = observer(function UsMiPastClassification({
  form,
  resident,
  fallback,
}: PastClassificationViewProps): React.ReactElement {
  const [downloading, setDownloading] = useState(false);
  const summary = summaryFromSnapshot(form);
  if (!summary) return fallback;

  const completedDate = formatWorkflowsDate(form.completedAt);

  const download = async (element: HTMLElement) => {
    setDownloading(true);
    try {
      await saveClassificationPdf(
        element,
        classificationPdfFilename({
          lastName: resident.fullName.surname ?? "",
          prisonerNumber: resident.displayId,
          formType: summary.formTitle,
          date: form.completedAt,
          isDraft: false,
        }),
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <OverrideContainer>
      <UsMiClassificationReadOnlyCard
        completedDate={completedDate}
        completedBy={form.completedByEmail}
      />
      <UsMiClassificationSummaryBanner summary={summary} final={true} />
      <UsMiClassificationPrintPreview
        summary={summary}
        details={{
          prisonerNumber: resident.displayId,
          prisonerName: resident.displayName,
          assessedDate: completedDate,
          assessedBy: form.completedByEmail,
          workUnit: summary.workUnit,
        }}
        isDraft={false}
        downloading={downloading}
        onDownload={download}
      />
    </OverrideContainer>
  );
});
