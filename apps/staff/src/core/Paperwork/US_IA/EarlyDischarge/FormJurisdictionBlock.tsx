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
import { rem } from "polished";
import styled from "styled-components";

import { UsIaEarlyDischargeCharge } from "~datatypes";
import { palette, spacing, typography } from "~design-system";
import { formatDate, pluralize } from "~utils";

import { CharacterCountTextField } from "../../../../components/CharacterCountTextField/CharacterCountTextField";
import { formatWorkflowsDateString } from "../../../../utils";
import {
  narrativeKey,
  UsIaEarlyDischargeForm,
} from "../../../../WorkflowsStore/Opportunity/Forms/UsIaEarlyDischargeForm";
import { UsIaEarlyDischargeStatus } from "../../../../WorkflowsStore/Opportunity/UsIa/UsIaEarlyDischargeOpportunity/types";
import { statusStyles, WorkflowsBadgePill } from "../../../BadgePill/BadgePill";
import { DEFAULT_MAX_CHAR_LENGTH } from "../../../constants";
import { hideWhenPrintingStyle } from "../../../sharedComponents";
import { SecureDetailsContent } from "../../../WorkflowsJusticeInvolvedPersonProfile/styles";
import { useOpportunityFormContext } from "../../OpportunityFormContext";
import { useReactiveInput } from "../../utils";
import { ErrorMessage } from "./ErrorMessage";
import { IconFailureNotice } from "./IconFailureNotice";
import { STATUS_DISPLAY } from "./statusDisplay";
import {
  FieldLabel,
  FieldRow,
  FieldValue,
  ScreenOnly,
  SectionHeader,
  SectionLabel,
  StatusDot,
} from "./styles";
import {
  chargeMetaLine,
  jurisdictionSlug,
  narrativeFieldId,
  officerIdErrorId,
} from "./utils";

// Block and ChargeTableScroller drop their overflow on paper, because clipped
// or scrolling boxes don't continue onto the next printed page.
const Block = styled.section`
  border: 1px solid ${palette.slate10};
  border-radius: ${rem(8)};
  margin-top: ${rem(spacing.lg)};
  overflow: hidden;

  @media print {
    overflow: visible;
  }
`;

const BlockHeader = styled.div`
  display: flex;
  align-items: center;
  gap: ${rem(spacing.sm)};
  padding: ${rem(spacing.sm)} ${rem(spacing.md)};
  background-color: ${palette.slate05};
  border-bottom: 1px solid ${palette.slate10};
`;

const statusAreaBackground = (status: UsIaEarlyDischargeStatus) => {
  if (status === "FAILURE") return statusStyles.RED.backgroundColor;
  if (status === "REVISIONS_REQUESTED")
    return statusStyles.ORANGE.backgroundColor;
  return "transparent";
};

const StatusArea = styled.div<{ $status: UsIaEarlyDischargeStatus }>`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.xs)};
  padding: ${rem(spacing.sm)} ${rem(spacing.md)};
  border-bottom: 1px solid ${palette.slate10};
  background-color: ${({ $status }) => statusAreaBackground($status)};
  ${hideWhenPrintingStyle}
`;

const RevisionsRequestedNote = styled.p.attrs({ className: "fs-exclude" })`
  ${typography.Sans14}
  margin: 0;
  color: ${palette.slate85};
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

const StatusRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${rem(spacing.sm)};
`;

const StatusLine = styled.span<{ $isError?: boolean }>`
  ${typography.Sans14}
  color: ${({ $isError }) =>
    $isError ? palette.signal.error : palette.slate85};
`;

const FailedReportNotice = styled.div.attrs({ className: "fs-exclude" })`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.xs)};
  margin-top: ${rem(spacing.md)};
  padding: ${rem(spacing.sm)};
  border: 1px solid ${statusStyles.RED.borderColor};
  border-radius: ${rem(4)};
  background-color: ${statusStyles.RED.backgroundColor};
  ${hideWhenPrintingStyle}
`;

const BlockBody = styled.div`
  padding: 0 ${rem(spacing.md)} ${rem(spacing.md)};
`;

// Block clips its overflow to keep the header inside its rounded corners, so
// the table scrolls here rather than losing columns when the page is narrow.
const ChargeTableScroller = styled.div`
  overflow-x: auto;

  @media print {
    overflow: visible;
  }
`;

const ChargeTable = styled.table.attrs({ className: "fs-exclude" })`
  ${typography.Sans14}
  width: 100%;
  text-align: left;
  border-collapse: collapse;
  color: ${palette.pine1};

  th {
    color: ${palette.slate80};
    font-weight: unset;
  }

  th,
  td {
    padding: ${rem(spacing.sm)};
    border-bottom: 1px solid ${palette.slate10};
    vertical-align: top;
  }
`;

const BlockTitle = styled(SecureDetailsContent).attrs({ as: "h3" })`
  margin: 0;
`;

const NarrativeField = styled(CharacterCountTextField).attrs({
  className: "fs-exclude",
})`
  margin-top: ${rem(spacing.md)};
  ${hideWhenPrintingStyle}
`;

const SubmittedNote = styled.p`
  ${typography.Sans12}
  margin: 0;
  color: ${palette.slate80};
  ${hideWhenPrintingStyle}
`;

// A textarea prints only its visible rows, so paper gets the full text instead.
const PrintedNarrative = styled.div.attrs({ className: "fs-exclude" })`
  display: none;
  margin-top: ${rem(spacing.md)};

  @media print {
    display: block;
  }
`;

const PrintedNarrativeText = styled.p`
  ${typography.Sans14}
  margin: ${rem(spacing.xs)} 0 0;
  white-space: pre-wrap;
  color: ${palette.pine1};
`;

const NarrativeErrorMessage = styled(ErrorMessage)`
  margin-top: ${rem(spacing.sm)};
  ${hideWhenPrintingStyle}
`;

const OfficerIdError = styled.div`
  margin-top: ${rem(spacing.sm)};
  ${hideWhenPrintingStyle}
`;

const Signatures = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: ${rem(spacing.lg)};
`;

const SignatureRole = FieldLabel;

const BLANK = "—";

const NARRATIVE_LABEL =
  "Progress of Supervision / Restitution Status / Recommendations";

type SignatureProps = {
  signer: string;
  name?: string;
  title?: string;
  autoFilled?: boolean;
};

function Signature({ signer, name, title, autoFilled }: SignatureProps) {
  return (
    <div>
      <SectionHeader>
        <SignatureRole>{signer}</SignatureRole>
        {autoFilled && name && (
          <ScreenOnly>
            <WorkflowsBadgePill text="Auto-filled" palette="GREEN" />
          </ScreenOnly>
        )}
      </SectionHeader>
      <FieldRow>
        <FieldLabel>Name</FieldLabel>
        <FieldValue>{name || BLANK}</FieldValue>
      </FieldRow>
      <FieldRow>
        <FieldLabel>Title</FieldLabel>
        <FieldValue>{title || BLANK}</FieldValue>
      </FieldRow>
    </div>
  );
}

type FormJurisdictionBlockProps = {
  jurisdiction: string;
  charges: UsIaEarlyDischargeCharge[];
  submitAttempted?: boolean;
  /** The block shows a jurisdiction already sent to ICON. */
  sentToIcon?: boolean;
};

export const FormJurisdictionBlock = observer(function FormJurisdictionBlock({
  jurisdiction,
  charges,
  submitAttempted = false,
  sentToIcon = false,
}: FormJurisdictionBlockProps) {
  const form = useOpportunityFormContext() as UsIaEarlyDischargeForm;
  const [narrative, , setNarrative] = useReactiveInput<HTMLTextAreaElement>(
    narrativeKey(jurisdiction),
    form,
  );

  // Once the block's charges are sent, it's signed by whoever sent them.
  // Until then, the viewer would be the one to sign it.
  const submission = form.sentSubmission(charges);
  const officer = submission
    ? submission.officerDetails
    : form.currentOfficerDetails;
  const approver = form.approval(charges)?.supervisorDetails;
  // Until it's approved, a block in review is a draft its approver will sign.
  const draftSigner =
    form.opportunity.canApproveReport &&
    form.opportunity.chargesInReviewByJurisdiction.has(jurisdiction)
      ? form.currentApproverDetails
      : undefined;
  const supervisor = approver ?? draftSigner;

  const headerLabel =
    charges.length === 1
      ? chargeMetaLine(charges[0])
      : `${jurisdiction} · ${pluralize(charges.length, "charge")}`;

  const slug = jurisdictionSlug(jurisdiction);
  const narrativeText = String(narrative ?? "");
  // While the report is in review, only a viewer who can approve it edits its
  // narratives. Every draft block is in review then, since only charges in
  // review are selected.
  const readOnly =
    sentToIcon ||
    (form.opportunity.hasChargesInSupervisorReview &&
      !form.opportunity.canApproveReport);
  const showNarrativeError =
    !readOnly && submitAttempted && !narrativeText.trim();
  const narrativeErrorId = `${narrativeFieldId(jurisdiction)}-error`;
  // Approval sends the signer's officer ID to ICON, and the writeback rejects
  // a report without one.
  const showOfficerIdError =
    !readOnly && !submission && submitAttempted && !officer.externalId;

  // A block sent to ICON shows ICON's most recent answer, which matches the
  // narrative it holds; an unknown status still wins so it's never hidden. A
  // draft block reports on its whole jurisdiction.
  const sentToIconStatus = () => {
    const shown = form.opportunity.statusOfCharges(charges);
    if (shown.status === "UNKNOWN") return shown;
    return form.opportunity.latestIconCharge(jurisdiction)?.details ?? shown;
  };
  const {
    status,
    date,
    errorMessage,
    revisionsRequestedBy,
    revisionsRequestedNote,
  } = sentToIcon
    ? sentToIconStatus()
    : form.opportunity.jurisdictionStatus(jurisdiction);
  const display = STATUS_DISPLAY[status];
  const statusLine = display.line({
    date: date && formatDate(date, "MMM d, yyyy"),
    supervisorName: form.supervisorName(submission?.officerDetails.externalId),
    revisionsRequestedBy,
  });
  // A draft's narrative still holds the text of the jurisdiction's most
  // recent submission, so warn before it's edited when ICON rejected that one.
  // Once the officer submits again, the text belongs to the report in review,
  // so the warning no longer applies.
  const latestOutcome =
    sentToIcon || form.opportunity.hasChargesInSupervisorReview
      ? undefined
      : form.opportunity.latestIconCharge(jurisdiction)?.details;
  const latestFailure =
    latestOutcome?.status === "FAILURE" ? latestOutcome : undefined;

  // A block sent to ICON whose jurisdiction still has a charge that could be
  // sent shares its narrative field with the draft, so the text may have been
  // edited since it was submitted.
  const narrativeMayHaveChanged =
    sentToIcon &&
    (form.opportunity.chargesByJurisdiction.get(jurisdiction) ?? []).some(
      ({ chargeExternalId }) =>
        form.opportunity.isChargeSendable(chargeExternalId),
    );
  let submittedNote: string | undefined;
  // On a sent block, an unknown status doesn't show the submission went out,
  // so it gets no note. During review the narrative was sent to the
  // supervisor whatever the other charges' statuses.
  if (readOnly && (!sentToIcon || status !== "UNKNOWN")) {
    submittedNote = narrativeMayHaveChanged
      ? "Narrative text may have changed since submission."
      : "Submitted as written. Not editable at this stage.";
  }
  const showSubmittedNote = !!submittedNote;
  const submittedNoteId = `narrative-${slug}-submitted-note`;
  const failedNoticeId = `narrative-${slug}-failed-notice`;
  const revisionsNoteId = `narrative-${slug}-revisions-note`;
  // Screen readers read the error, the supervisor's note, and the submitted
  // note or warning with the narrative, since a keyboard user tabs past them
  // into the field. A block shows the submitted note or the warning, not
  // both, and only a draft block shows the error.
  const narrativeDescriptionIds = [
    showNarrativeError && narrativeErrorId,
    revisionsRequestedNote && revisionsNoteId,
    showSubmittedNote ? submittedNoteId : latestFailure && failedNoticeId,
  ].filter(Boolean);
  const narrativeDescribedBy = narrativeDescriptionIds.join(" ") || undefined;

  return (
    <Block
      id={`jurisdiction-${slug}`}
      aria-labelledby={`jurisdiction-${slug}-label`}
    >
      <BlockHeader>
        <StatusDot $color={display.dotColor} />
        <BlockTitle id={`jurisdiction-${slug}-label`}>{headerLabel}</BlockTitle>
      </BlockHeader>
      {status !== "ELIGIBLE" && (
        <StatusArea data-testid="jurisdiction-status" $status={status}>
          <StatusRow>
            {display.pill && (
              <WorkflowsBadgePill
                text={display.pill.text}
                palette={display.pill.palette}
              />
            )}
            {statusLine && (
              <StatusLine className="fs-exclude" $isError={display.lineIsError}>
                {statusLine}
              </StatusLine>
            )}
          </StatusRow>
          {status === "FAILURE" && (
            <IconFailureNotice errorMessage={errorMessage} />
          )}
          {revisionsRequestedNote && (
            <RevisionsRequestedNote id={revisionsNoteId}>
              “{revisionsRequestedNote}”
            </RevisionsRequestedNote>
          )}
        </StatusArea>
      )}
      <BlockBody>
        <ChargeTableScroller
          role="group"
          aria-label={`${jurisdiction} charges`}
          tabIndex={0}
        >
          <ChargeTable>
            <thead>
              <tr>
                <th scope="col">Jurisdiction</th>
                <th scope="col">Cause number</th>
                <th scope="col">Charge</th>
                <th scope="col">Count</th>
                <th scope="col">Class</th>
                <th scope="col">TDD/SDD</th>
              </tr>
            </thead>
            <tbody>
              {charges.map((charge) => (
                <tr key={charge.chargeExternalId}>
                  <td>{charge.jurisdiction}</td>
                  <td>{charge.causeNumber}</td>
                  <td>{charge.description}</td>
                  <td>{charge.counts}</td>
                  <td>{charge.classificationTypeRawText}</td>
                  <td>
                    {formatWorkflowsDateString(charge.tdd || charge.sdd, BLANK)}
                  </td>
                </tr>
              ))}
            </tbody>
          </ChargeTable>
        </ChargeTableScroller>
        {latestFailure && (
          <FailedReportNotice id={failedNoticeId}>
            <IconFailureNotice
              message={`${jurisdiction}'s last report failed in ICON and needs to be entered by hand. Editing this narrative discards the text from that report.`}
              errorMessage={latestFailure.errorMessage}
            />
          </FailedReportNotice>
        )}
        <NarrativeField
          id={narrativeFieldId(jurisdiction)}
          label={NARRATIVE_LABEL}
          value={narrativeText}
          onChange={readOnly ? () => undefined : setNarrative}
          readOnly={readOnly}
          minLength={1}
          maxLength={DEFAULT_MAX_CHAR_LENGTH}
          showRequired={!readOnly}
          showCountBottomRight
          ariaInvalid={showNarrativeError}
          ariaDescribedBy={narrativeDescribedBy}
        />
        {showNarrativeError && (
          <NarrativeErrorMessage id={narrativeErrorId}>
            Narrative required for {jurisdiction}
          </NarrativeErrorMessage>
        )}
        {showSubmittedNote && (
          <SubmittedNote id={submittedNoteId}>{submittedNote}</SubmittedNote>
        )}
        <PrintedNarrative>
          <FieldLabel>{NARRATIVE_LABEL}</FieldLabel>
          <PrintedNarrativeText>{narrativeText || BLANK}</PrintedNarrativeText>
        </PrintedNarrative>
        <SectionHeader>
          <SectionLabel>Signatures</SectionLabel>
        </SectionHeader>
        <Signatures>
          <Signature
            signer="Officer"
            name={officer.name}
            title={officer.title}
            autoFilled={!submission}
          />
          <Signature
            signer="Supervisor"
            name={supervisor?.name}
            title={supervisor?.title}
            autoFilled={!approver}
          />
        </Signatures>
        {showOfficerIdError && (
          <OfficerIdError id={officerIdErrorId(jurisdiction)} tabIndex={-1}>
            <ErrorMessage>
              Your account is missing an officer ID, so this report can't be
              submitted. Email{" "}
              <a href="mailto:feedback@recidiviz.org">feedback@recidiviz.org</a>{" "}
              and we'll fix it.
            </ErrorMessage>
          </OfficerIdError>
        )}
      </BlockBody>
    </Block>
  );
});
