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

import * as Sentry from "@sentry/react";
import { observer } from "mobx-react-lite";
import toast from "react-hot-toast";

import { Button, palette, StepDot } from "~design-system";

import { useFeatureVariants } from "../../../../../components/StoreProvider";
import { formatWorkflowsDate } from "../../../../../utils";
import { CompleteClassificationButton } from "../../../../PastClassifications/CompleteClassificationButton";
import { PAST_CLASSIFICATIONS_TITLE } from "../../../../PastClassifications/copy";
import { buildUsMiCompletion } from "../../../../PastClassifications/us_mi/buildUsMiCompletion";
import { useOpportunityFormContext } from "../../../OpportunityFormContext";
import { classificationPdfFilename } from "../classificationPdfFilename";
import {
  summaryFromForm,
  UsMiClassificationForm,
} from "../classificationSummary";
import { FormStages } from "../FormUsMiClassification";
import { FormFooter } from "../Styles";
import { ClassificationText, OverrideContainer } from "./OverrideStyle";
import {
  AfterCompleteHeading,
  AfterCompleteList,
  CardHr,
  CompletionCard,
  CompletionCardBody,
  CompletionCardHeader,
  CompletionCardText,
  StepList,
  StepRow,
} from "./PreviewStyle";
import {
  saveClassificationPdf,
  UsMiClassificationPrintPreview,
} from "./PrintPreview";
import { UsMiClassificationReadOnlyCard } from "./ReadOnlyCard";
import { UsMiClassificationSummaryBanner } from "./SummaryBanner";

export const UsMiClassificationPreviewScreen = observer(
  function UsMiClassificationPreviewScreen({
    onChangeNavigation,
  }: {
    onChangeNavigation: (page: FormStages) => void;
  }) {
    const today = formatWorkflowsDate(new Date());
    const form = useOpportunityFormContext() as UsMiClassificationForm;

    const { usMiCanFinalizeClassification } = useFeatureVariants();
    const summary = summaryFromForm(form);

    const readOnly = form.opportunity.isCompleted;

    const residentName = (
      <span className="fs-exclude">{form.person.displayName}</span>
    );

    const steps = [
      {
        id: "coms-complete",
        text: "Every field on the classification screen is filled in, up to the True Security Level field.",
      },
      {
        id: "security-level-match",
        text: "The True Security Level matches the one selected in this tool.",
      },
      {
        id: "departure-d12",
        text: 'The Departure Reason is "Classification Pilot Based Departure."',
      },
      {
        id: "actual-level-match",
        text: "The Actual Placement Level matches the one entered in this tool.",
      },
      {
        id: "waiver-reason-match",
        text: "The Waiver Reason matches this tool. Either both have the same reason, or both are blank.",
      },
      {
        id: "supervisor-approval",
        text: "The classification has been submitted for supervisor approval in COMS.",
      },
    ];

    const completedUpdate = form.opportunity.updates?.completed?.update;
    // date is null until Firestore resolves the serverTimestamp() written on
    // finalize, so the line briefly shows no date right after finalizing.
    const completedDate = completedUpdate?.date
      ? formatWorkflowsDate(completedUpdate.date.toDate())
      : undefined;

    const downloadForm = async (element: HTMLElement) => {
      form.markDownloading();
      try {
        const saved = await saveClassificationPdf(
          element,
          classificationPdfFilename({
            lastName: form.person.fullName.surname ?? "",
            prisonerNumber: form.person.displayId,
            formType: form.formTitle,
            date: completedUpdate?.date?.toDate() ?? new Date(),
            isDraft: !readOnly,
          }),
        );
        if (saved && readOnly) await form.recordSuccessfulDownload();
      } catch (e) {
        Sentry.captureException(e);
        toast.error("Error downloading the classification form.", {
          position: "bottom-left",
        });
      } finally {
        form.formIsDownloading = false;
      }
    };

    return (
      <OverrideContainer>
        {readOnly && (
          <UsMiClassificationReadOnlyCard
            completedDate={completedDate}
            completedBy={completedUpdate?.by}
          />
        )}
        <CompletionCard>
          <CompletionCardHeader>
            <ClassificationText
              $fontWeight={600}
              $color={palette.text.primary}
              $fontSize={18}
            >
              {form.formTitle} Classification Summary
            </ClassificationText>
            {usMiCanFinalizeClassification && (
              <CompleteClassificationButton
                opportunity={form.opportunity}
                buildCompletion={() => buildUsMiCompletion(form)}
                disabled={readOnly || form.remainingFields > 0}
              />
            )}
          </CompletionCardHeader>
          <CardHr />
          <CompletionCardBody>
            <ClassificationText
              $fontWeight={500}
              $color={palette.text.primary}
              $fontSize={16}
            >
              Before{" "}
              {usMiCanFinalizeClassification
                ? "finalizing"
                : "submitting for supervisor approval"}
              , confirm that the corresponding non-pilot classification screen
              has been entered in COMS
            </ClassificationText>
            <CompletionCardText>In COMS, confirm:</CompletionCardText>
            <StepList>
              {steps.map((step, index) => (
                <StepRow key={step.id}>
                  <StepDot
                    $isCompleted={true}
                    $isCurrent={false}
                    $compact={false}
                    $accentColor={palette.pine3}
                  >
                    {index + 1}
                  </StepDot>
                  <ClassificationText as="span" $padding="0 0 0 5px">
                    {step.text}
                  </ClassificationText>
                </StepRow>
              ))}
            </StepList>
            <AfterCompleteHeading>
              After{" "}
              {usMiCanFinalizeClassification
                ? "you finalize"
                : "your supervisor finalizes"}
            </AfterCompleteHeading>
            <AfterCompleteList>
              <li>Answers and overrides are locked.</li>
              <li>
                This classification moves to {PAST_CLASSIFICATIONS_TITLE} on{" "}
                {residentName}’s profile.
              </li>
              <li>
                You can still download the form from{" "}
                {PAST_CLASSIFICATIONS_TITLE} at any time.
              </li>
            </AfterCompleteList>
          </CompletionCardBody>
        </CompletionCard>
        <UsMiClassificationSummaryBanner summary={summary} final={true} />
        <UsMiClassificationPrintPreview
          summary={summary}
          details={{
            prisonerNumber: form.person.displayId,
            prisonerName: form.person.displayName,
            assessedDate: completedDate ?? today,
            assessedBy: completedUpdate?.by ?? form.currentUserId,
            workUnit: form.person.unitId,
          }}
          isDraft={!readOnly}
          downloading={form.formIsDownloading}
          onDownload={downloadForm}
        />
        <FormFooter>
          <Button
            type="button"
            kind="secondary"
            onClick={() => onChangeNavigation("OVERRIDE")}
            disabled={readOnly}
          >
            Back
          </Button>
        </FormFooter>
      </OverrideContainer>
    );
  },
);
