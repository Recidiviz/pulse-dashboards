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

import { Modal, spacing, typography } from "@recidiviz/design-system";
import { observer } from "mobx-react-lite";
import { rem } from "polished";
import React, { useState } from "react";
import styled from "styled-components";

import { Button, palette } from "~design-system";

import { Opportunity } from "../../WorkflowsStore";
import {
  ClassificationCompletion,
  useCompleteClassification,
} from "./completion";

const ModalHeader = styled.div`
  ${typography.Sans18};
  color: ${palette.pine1};
  margin-bottom: ${rem(spacing.md)};
`;

const ModalDescription = styled.div`
  ${typography.Sans14};
  color: ${palette.pine4};
  margin-bottom: ${rem(spacing.lg)};
`;

const ErrorText = styled.div`
  ${typography.Sans14};
  color: ${palette.signal.error};
  margin-bottom: ${rem(spacing.md)};
`;

const ActionButtonWrapper = styled.div`
  display: flex;
  gap: ${rem(spacing.sm)};
`;

type CompleteClassificationButtonProps = {
  opportunity: Opportunity;
  /** Builds the saved record on Confirm. A throw shows the save error. */
  buildCompletion: () => ClassificationCompletion;
  disabled?: boolean;
};

/**
 * The Complete Classification button and its "Complete classification?"
 * dialog. Confirm saves the form to the Classification module, then marks
 * the opportunity completed. The idempotency key is replaced only after a
 * save succeeds, so a double click, a retry, or reopening the dialog after a
 * failed save saves one copy. The dialog can't close while a save is pending.
 */
export const CompleteClassificationButton = observer(
  function CompleteClassificationButton({
    opportunity,
    buildCompletion,
    disabled = false,
  }: CompleteClassificationButtonProps): React.ReactElement {
    const [isOpen, setIsOpen] = useState(false);
    const [idempotencyKey, setIdempotencyKey] = useState(() =>
      crypto.randomUUID(),
    );
    const completion = useCompleteClassification(opportunity);

    const close = () => {
      if (completion.isPending) return;
      setIsOpen(false);
      completion.reset();
    };

    const confirm = () => {
      if (completion.isPending) return;
      completion.mutate(
        { buildCompletion, idempotencyKey },
        {
          onSuccess: () => {
            setIsOpen(false);
            setIdempotencyKey(crypto.randomUUID());
          },
        },
      );
    };

    return (
      <>
        <Button
          kind="primary"
          disabled={disabled}
          onClick={() => setIsOpen(true)}
        >
          Complete Classification
        </Button>
        <Modal isOpen={isOpen} onRequestClose={close}>
          <ModalHeader>Complete classification?</ModalHeader>
          <ModalDescription>
            Answers lock once you complete, and the classification moves to Past
            classifications.
          </ModalDescription>
          {completion.isError && (
            <ErrorText role="alert">
              The classification could not be saved. Try again.
            </ErrorText>
          )}
          <ActionButtonWrapper>
            <Button
              kind="secondary"
              shape="block"
              disabled={completion.isPending}
              onClick={close}
            >
              Cancel
            </Button>
            <Button
              shape="block"
              disabled={completion.isPending}
              onClick={confirm}
            >
              Confirm
            </Button>
          </ActionButtonWrapper>
        </Modal>
      </>
    );
  },
);
