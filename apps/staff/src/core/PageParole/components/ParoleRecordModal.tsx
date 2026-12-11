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

import { spacing, typography } from "@recidiviz/design-system";
import { rem } from "polished";
import { ReactNode, useId } from "react";
import styled from "styled-components";

import { Icon, palette } from "~design-system";

import { DialogModal } from "../../DialogModal";

const StyledDialogModal = styled(DialogModal)<{ $width: number }>`
  .ReactModal__Content {
    max-width: 90vw;
    padding: 0;
    width: ${({ $width }) => rem($width)};
  }
`;

const MODAL_GUTTER = rem(40);

const ModalHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: ${rem(spacing.md)};
  padding: ${MODAL_GUTTER} ${MODAL_GUTTER} 0;
`;

const ModalTitle = styled.h2`
  ${typography.Sans24}
  font-weight: 500;
  color: ${palette.pine1};
  margin: 0;
`;

const CloseButton = styled.button.attrs({ type: "button" })`
  align-items: center;
  background: transparent;
  border: 0;
  color: ${palette.slate60};
  cursor: pointer;
  display: flex;
  padding: 0;
`;

// The modal renders under document.body, outside the case profile's FullStory
// exclusion, so it excludes the record itself.
const ModalBody = styled.div.attrs({ className: "fs-exclude" })`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.lg)};
  padding: ${rem(spacing.xl)} ${MODAL_GUTTER} ${MODAL_GUTTER};
`;

const ModalFooter = styled.div`
  display: flex;
  justify-content: flex-end;
  padding: ${rem(spacing.sm)} ${MODAL_GUTTER};
  border-top: 1px solid ${palette.slate10};
`;

/** Full text of a record whose card clips it to a few lines. */
export const ParoleRecordModalNarrative = styled.div`
  ${typography.Sans14}
  color: ${palette.pine1};
  line-height: 1.6;
  white-space: pre-wrap;
`;

/**
 * The modal that opens the full text of a case profile record, such as a
 * disciplinary report or an offense.
 *
 * @param isOpen - Whether the modal shows.
 * @param title - Heading of the modal.
 * @param onRequestClose - Closes the modal.
 * @param children - Body of the modal. Pass nothing while no record is
 *   selected.
 * @param width - The modal's width in pixels, for a modal that holds more
 *   than one record. Defaults to 768.
 * @param footer - Shows below the body, such as a Close button.
 */
export function ParoleRecordModal({
  isOpen,
  title,
  onRequestClose,
  children,
  width = 768,
  footer,
}: {
  isOpen: boolean;
  title: string;
  onRequestClose: () => void;
  children?: ReactNode;
  width?: number;
  footer?: ReactNode;
}) {
  const titleId = useId();
  return (
    <StyledDialogModal
      isOpen={isOpen}
      onRequestClose={onRequestClose}
      aria={{ labelledby: titleId }}
      $width={width}
    >
      <ModalHeader>
        <ModalTitle id={titleId}>{title}</ModalTitle>
        <CloseButton onClick={onRequestClose} aria-label="Close">
          <Icon kind="Close" size={16} />
        </CloseButton>
      </ModalHeader>
      {Boolean(children) && <ModalBody>{children}</ModalBody>}
      {Boolean(footer) && <ModalFooter>{footer}</ModalFooter>}
    </StyledDialogModal>
  );
}
