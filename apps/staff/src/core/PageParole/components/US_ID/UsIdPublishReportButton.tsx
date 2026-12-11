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
import { rem } from "polished";
import { useId, useState } from "react";
import styled from "styled-components";

import { Button, Icon, palette, spacing, typography } from "~design-system";

import { DialogModal } from "../../../DialogModal";

const MODAL_GUTTER = rem(40);

const Controls = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: ${rem(spacing.xs)};
`;

const PublishButton = styled(Button).attrs({ shape: "block" })`
  && {
    min-width: ${rem(108)};
    min-height: ${rem(40)};
    padding: 0 ${rem(spacing.lg)};
  }
`;

const ErrorText = styled.div`
  ${typography.Sans12}
  color: ${palette.signal.error};
`;

const StyledDialogModal = styled(DialogModal)`
  .ReactModal__Content {
    width: ${rem(480)};
    max-width: 90vw;
    padding: 0;
    border-radius: ${rem(4)};
  }
`;

const ModalHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding: ${MODAL_GUTTER} ${MODAL_GUTTER} 0;
`;

const ModalTitle = styled.h2`
  ${typography.Sans24}
  font-weight: 500;
  color: ${palette.pine1};
  margin: 0;
`;

const CloseButton = styled.button.attrs({ type: "button" })`
  display: flex;
  padding: 0;
  border: 0;
  background: transparent;
  color: ${palette.slate60};
  cursor: pointer;
`;

const ModalBody = styled.p`
  ${typography.Sans16}
  color: ${palette.slate85};
  margin: 0;
  padding: ${rem(spacing.lg)} ${MODAL_GUTTER} ${MODAL_GUTTER};
`;

const ModalFooter = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: ${rem(spacing.md)};
  padding: ${rem(spacing.sm)} ${MODAL_GUTTER};
  border-top: 1px solid ${palette.slate10};
`;

const CancelButton = styled(Button).attrs({ kind: "borderless" })`
  && {
    color: ${palette.slate70};
  }
`;

export const PUBLISH_FAILED_MESSAGE =
  "We couldn’t publish the report. Try again.";

type Step = "START" | "CONFIRMING" | "PUBLISHING" | "FAILED";

/**
 * The review page's Publish Report button. It asks the PHI to confirm in a
 * dialog first, because a published report can't be edited again, and shows
 * an error under the button if publishing fails, reporting the failure to
 * Sentry. Once the report is published, the profile shows it read-only,
 * which takes the button away.
 *
 * @param disabled - Whether the report can't be published yet, because it's
 *   missing a required field or the PHI's signature.
 * @param onPublish - Publishes the report.
 */
export function UsIdPublishReportButton({
  disabled,
  onPublish,
}: {
  disabled: boolean;
  onPublish: () => Promise<void>;
}) {
  const [step, setStep] = useState<Step>("START");
  const titleId = useId();
  const publishing = step === "PUBLISHING";

  const publish = async () => {
    setStep("PUBLISHING");
    try {
      await onPublish();
      // When FirestoreStore skips the write, as for an impersonator in
      // production, the report stays in progress and the button stays, so
      // the dialog closes rather than waiting.
      setStep("START");
    } catch (error) {
      captureException(error);
      setStep("FAILED");
    }
  };
  const cancel = () => {
    if (!publishing) setStep("START");
  };

  return (
    <Controls>
      <PublishButton
        disabled={disabled || publishing}
        onClick={() => setStep("CONFIRMING")}
      >
        Publish Report
      </PublishButton>
      {step === "FAILED" && (
        <ErrorText role="alert">{PUBLISH_FAILED_MESSAGE}</ErrorText>
      )}
      <StyledDialogModal
        isOpen={step === "CONFIRMING" || publishing}
        onRequestClose={cancel}
        aria={{ labelledby: titleId }}
      >
        <ModalHeader>
          <ModalTitle id={titleId}>Publish this report?</ModalTitle>
          <CloseButton
            onClick={cancel}
            aria-label="Close"
            disabled={publishing}
          >
            <Icon kind="Close" size={16} />
          </CloseButton>
        </ModalHeader>
        <ModalBody>
          Commissioners will be able to read it, and it can’t be edited once
          it’s published.
        </ModalBody>
        <ModalFooter>
          <CancelButton onClick={cancel} disabled={publishing}>
            Cancel
          </CancelButton>
          <PublishButton
            onClick={publish}
            disabled={publishing}
            waiting={publishing}
          >
            Publish
          </PublishButton>
        </ModalFooter>
      </StyledDialogModal>
    </Controls>
  );
}
