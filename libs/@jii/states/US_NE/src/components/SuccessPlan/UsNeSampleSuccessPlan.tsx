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

import { ExternalLink } from "lucide-react";
import { rem } from "polished";
import { FC, useState } from "react";
import styled from "styled-components";

import { Card, CopyWrapper, SlateCopy } from "~@jii/common-ui";
import { useUsNeTranslations } from "~@jii/translation";
import {
  Modal as BaseModal,
  Serif34,
  spacing,
  typography,
} from "~design-system";
import { palette } from "~design-system";

import { sampleSuccessPlan } from "../../fixtures/sampleSuccessPlan";
import { SuccessPlanPageContainer } from "./PageUsNeSuccessPlan";
import { UsNeSuccessPlanContent } from "./UsNeSuccessPlanContent";

const Modal = styled(BaseModal)`
  .ReactModal__Content {
    width: 540px;
  }
`;

const ModalHeader = styled.header`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.md)};
`;

const SampleCard = styled(Card)`
  background-color: ${palette.marble3};
  border-color: ${palette.slate30Opaque};
`;

const ShowExampleButton = styled.button`
  border: 0;
  padding: 0;
  background-color: unset;

  ${typography.Sans16}
  color: ${palette.signal.links};
`;

export const UsNeSampleSuccessPlan: FC = () => {
  const { t } = useUsNeTranslations();
  const [modalIsOpen, setModalIsOpen] = useState(false);

  const { cta, modal } = t(($) => $.successPlan.example, {
    returnObjects: true,
  });

  return (
    <>
      <SampleCard>
        <CopyWrapper options={{ forceBlock: true }}>{cta.text}</CopyWrapper>
        <ShowExampleButton
          onClick={() => {
            setModalIsOpen(true);
          }}
        >
          {cta.button} <ExternalLink size={16} />
        </ShowExampleButton>
      </SampleCard>

      <Modal isOpen={modalIsOpen} onRequestClose={() => setModalIsOpen(false)}>
        <SuccessPlanPageContainer>
          <ModalHeader>
            <Serif34 as={"h1"}>{modal.heading}</Serif34>
            <SlateCopy>{modal.description}</SlateCopy>
          </ModalHeader>
          <UsNeSuccessPlanContent
            plan={sampleSuccessPlan}
            isInteractive={false}
          />
        </SuccessPlanPageContainer>
      </Modal>
    </>
  );
};
