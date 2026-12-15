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

import { maxBy } from "lodash";
import { observer } from "mobx-react-lite";
import styled from "styled-components";

import { pluralize } from "~utils";

import { formatNameFirstLast, formatWorkflowsDate } from "../../../../utils";
import { UsIaEarlyDischargeForm } from "../../../../WorkflowsStore/Opportunity/Forms/UsIaEarlyDischargeForm";
import { WorkflowsBadgePill } from "../../../BadgePill/BadgePill";
import { hideWhenPrintingStyle } from "../../../sharedComponents";
import { useOpportunityFormContext } from "../../OpportunityFormContext";
import { FormJurisdictionBlock } from "./FormJurisdictionBlock";
import {
  FieldLabel,
  FieldRow,
  FieldValue,
  ScreenOnly,
  SectionHeader,
  SectionLabel,
  SelectedCount,
  StepCard,
  StepHeader,
  StepHelpText,
  StepLabel,
  StepTitle,
} from "./styles";

const OrderStepLabel = styled(StepLabel)`
  ${hideWhenPrintingStyle}
`;

const OrderSelectedCount = styled(SelectedCount)`
  ${hideWhenPrintingStyle}
`;

export const FormOrderStep = observer(function FormOrderStep({
  submitAttempted = false,
}: {
  submitAttempted?: boolean;
}) {
  const form = useOpportunityFormContext() as UsIaEarlyDischargeForm;
  const { person, chargesByJurisdiction } = form.opportunity;
  const { selectedChargesByJurisdiction, jurisdictionsSentToIcon } = form;

  // Draft blocks hold the charges going out next; submitted blocks show
  // jurisdictions with nothing left to send. Both keep record order.
  const blocks = [...chargesByJurisdiction.keys()].flatMap((jurisdiction) => {
    const selected = selectedChargesByJurisdiction.get(jurisdiction);
    if (selected)
      return [{ jurisdiction, charges: selected, sentToIcon: false }];
    const submitted = jurisdictionsSentToIcon.get(jurisdiction);
    if (submitted)
      return [{ jurisdiction, charges: submitted, sentToIcon: true }];
    return [];
  });

  // A report with nothing left to send is dated by when it was sent to the
  // supervisor, so a reprint matches the original.
  const submissions = blocks.map(({ charges }) => form.sentSubmission(charges));
  const reportSent = submissions.every(Boolean);
  const reportDate = reportSent
    ? maxBy(
        submissions.map((submission) => submission?.date),
        (date) => date?.getTime(),
      )
    : undefined;

  const headerFields = [
    { label: "Date", value: formatWorkflowsDate(reportDate ?? new Date()) },
    { label: "DOC ID", value: person.displayId },
    { label: "Name", value: formatNameFirstLast(person.fullName) },
  ];

  return (
    <StepCard aria-labelledby="us-ia-ed-order-step-title">
      <StepHeader>
        <div>
          <OrderStepLabel>Step 2</OrderStepLabel>
          <StepTitle id="us-ia-ed-order-step-title">
            Discharge Order Report
          </StepTitle>
        </div>
        {form.hasSelectableCharges && (
          <OrderSelectedCount>
            {pluralize(form.selectedChargeCount, "charge")} selected /{" "}
            {pluralize(selectedChargesByJurisdiction.size, "form")}
          </OrderSelectedCount>
        )}
      </StepHeader>
      {blocks.length === 0 ? (
        <StepHelpText>
          {chargesByJurisdiction.size === 0
            ? "No eligible charges for this client."
            : "No charges selected — select charges above to generate the report."}
        </StepHelpText>
      ) : (
        <>
          <SectionHeader>
            <SectionLabel>Shared header</SectionLabel>
            {!reportSent && (
              <ScreenOnly>
                <WorkflowsBadgePill text="Auto-filled" palette="GREEN" />
              </ScreenOnly>
            )}
          </SectionHeader>
          {headerFields.map(({ label, value }) => (
            <FieldRow key={label}>
              <FieldLabel>{label}</FieldLabel>
              <FieldValue>{value}</FieldValue>
            </FieldRow>
          ))}
          {blocks.map(({ jurisdiction, charges, sentToIcon }) => (
            <FormJurisdictionBlock
              key={jurisdiction}
              jurisdiction={jurisdiction}
              charges={charges}
              submitAttempted={submitAttempted}
              sentToIcon={sentToIcon}
            />
          ))}
        </>
      )}
    </StepCard>
  );
});
