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
import { useState } from "react";
import styled from "styled-components";

import { ParoleBoardReport } from "~datatypes";
import { Button, palette, spacing, typography } from "~design-system";

import RedExclamationPoint from "../../../../assets/static/images/redExcalamation.svg?react";
import {
  ParoleFactLabel,
  ParoleFactStack,
  ParoleSectionCard,
  ParoleSectionTitle,
  ParoleSmallFactValue,
} from "../ParoleCaseProfileStyles";
import { formatDateLong } from "../shared";
import { AUTOSAVE_FAILED_MESSAGE } from "./report/constants";
import { ReportMissingValue } from "./report/ReportMissingValue";

const SignButton = styled(Button).attrs({ shape: "block" })`
  && {
    max-width: ${rem(100)};
    padding: 0 ${rem(spacing.lg)};
  }
`;

const SignatureFieldStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.sm)};
  max-width: ${rem(310)};
`;

const SignatureInputWrapper = styled.div`
  position: relative;
`;

const SignSectionInput = styled.input<{ $invalid: boolean }>`
  width: 100%;
  padding: ${rem(spacing.sm)};
  padding-right: ${({ $invalid }) =>
    rem($invalid ? spacing.sm + spacing.md + spacing.xs : spacing.sm)};
`;

const RequiredIcon = styled(RedExclamationPoint)`
  position: absolute;
  top: 50%;
  right: ${rem(spacing.sm)};
  width: ${rem(16)};
  height: ${rem(16)};
  transform: translateY(-50%);
  pointer-events: none;
`;

const RequiredText = styled.div`
  ${typography.Sans12}
  font-weight: 600;
  line-height: ${rem(16)};
  color: ${palette.signal.warning};
`;

const Label = styled.label`
  ${typography.Sans16}
  color: ${palette.slate85};
  margin-bottom: 0;
`;

const ErrorText = styled.div`
  ${typography.Sans12}
  color: ${palette.signal.error};
`;

/**
 * One of the Signature card's text boxes, with its label above it. While the
 * field is required and empty, the box shows an error icon and the message
 * below it.
 *
 * @param id - The box's id, which the label points at.
 * @param label - The field's visible label.
 * @param value - The box's text.
 * @param placeholder - Shows in the empty box.
 * @param requiredMessage - Shows below the box while the field is required
 *   and empty, such as "Signature required".
 * @param onChange - Receives the text as the PHI types.
 */
function SignatureField({
  id,
  label,
  value,
  placeholder,
  requiredMessage,
  onChange,
}: {
  id: string;
  label: string;
  value: string | undefined;
  placeholder: string;
  requiredMessage: string | undefined;
  onChange: (value: string) => void;
}) {
  const messageId = `${id}-required`;
  return (
    <SignatureFieldStack>
      <Label htmlFor={id}>{label}</Label>
      <SignatureInputWrapper>
        <SignSectionInput
          id={id}
          type="text"
          placeholder={placeholder}
          maxLength={100}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={requiredMessage ? true : undefined}
          aria-describedby={requiredMessage ? messageId : undefined}
          $invalid={!!requiredMessage}
        />
        {requiredMessage && <RequiredIcon aria-hidden />}
      </SignatureInputWrapper>
      {requiredMessage && (
        <RequiredText id={messageId}>{requiredMessage}</RequiredText>
      )}
    </SignatureFieldStack>
  );
}

/**
 * The review page's Signature card, where the PHI types their name and title
 * and signs the report. It starts from the report's saved signature, with
 * Title starting as "PHI", and shows the date the report was signed under the
 * name. Until the PHI signs, Missing shows under the heading, and an empty
 * box shows an error icon and a message below it.
 *
 * @param signature - The report's saved signature, or undefined before the
 *   PHI signs.
 * @param nameMissing - Whether the required-fields check reports the
 *   signature's name missing.
 * @param titleMissing - Whether the check reports the signature's title
 *   missing.
 * @param onSign - Saves the trimmed name and title as the report's
 *   signature.
 */
export const UsIdSignatureCard = observer(function UsIdSignatureCard({
  signature,
  nameMissing,
  titleMissing,
  onSign,
}: {
  signature: ParoleBoardReport["signature"] | undefined;
  nameMissing: boolean;
  titleMissing: boolean;
  onSign: (name: string, title: string) => Promise<void>;
}) {
  const [signSaveState, setSignSaveState] = useState<
    "PENDING" | "FAIL" | undefined
  >(undefined);
  const [name, setName] = useState<string | undefined>(signature?.name);
  const [title, setTitle] = useState<string | undefined>(
    signature?.title ?? "PHI",
  );

  // Firestore sends a Timestamp, and tests and offline fixtures a Date.
  const signedAt = signature?.signedAt;
  const dateSigned =
    signedAt && (signedAt instanceof Date ? signedAt : signedAt.toDate());
  const cannotSign = !name?.trim() || !title?.trim();

  const handleSign = async () => {
    if (cannotSign || name === undefined || title === undefined) return;
    setSignSaveState("PENDING");
    try {
      await onSign(name.trim(), title.trim());
      setSignSaveState(undefined);
    } catch {
      setSignSaveState("FAIL");
    }
  };

  return (
    <ParoleSectionCard>
      <ParoleSectionTitle>Signature</ParoleSectionTitle>
      {(nameMissing || titleMissing) && <ReportMissingValue />}
      <SignatureField
        id="signature-name"
        label="Investigator Signature"
        placeholder="Type your full name"
        value={name}
        onChange={setName}
        requiredMessage={
          nameMissing && !name?.trim() ? "Signature required" : undefined
        }
      />
      {dateSigned && (
        <ParoleFactStack>
          <ParoleFactLabel>Date signed</ParoleFactLabel>
          <ParoleSmallFactValue>
            {formatDateLong(dateSigned)}
          </ParoleSmallFactValue>
        </ParoleFactStack>
      )}
      <SignatureField
        id="signature-title"
        label="Title"
        placeholder="PHI"
        value={title}
        onChange={setTitle}
        requiredMessage={
          titleMissing && !title?.trim() ? "Title required" : undefined
        }
      />
      <SignButton
        onClick={handleSign}
        disabled={cannotSign || signSaveState === "PENDING"}
      >
        Sign
      </SignButton>
      {signSaveState === "FAIL" && (
        <ErrorText role="alert">{AUTOSAVE_FAILED_MESSAGE}</ErrorText>
      )}
    </ParoleSectionCard>
  );
});
