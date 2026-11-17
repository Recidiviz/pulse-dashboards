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

import { FallbackRender } from "@sentry/react";
import { FC, lazy } from "react";

import { useUsMaTranslations } from "~@jii/translation";
import { Button } from "~design-system";

import { SuspenseQueryBoundary } from "../../SuspenseQueryBoundary";
import {
  ErrorMessage,
  ErrorState,
  FileTypeBadge,
  Header,
  Title,
  TitleGroup,
  ViewerModal,
} from "./FactSheetViewer.styles";

// Keeps pdf.js out of the main bundle, so only residents who open a fact sheet download it
const FactSheetDocument = lazy(() =>
  import("../FactSheetDocument/FactSheetDocument").then(
    ({ FactSheetDocument }) => ({ default: FactSheetDocument }),
  ),
);

const FactSheetLoadError: FC<{ resetError: () => void }> = ({ resetError }) => {
  const { t } = useUsMaTranslations();

  return (
    <ErrorState role="alert">
      <ErrorMessage>
        {t(($) => $.reentry.resources.detail.factSheet.loadError)}
      </ErrorMessage>
      <Button kind="secondary" onClick={resetError}>
        {t(($) => $.reentry.resources.detail.factSheet.tryAgain)}
      </Button>
    </ErrorState>
  );
};

const renderLoadError: FallbackRender = ({ resetError }) => (
  <FactSheetLoadError resetError={resetError} />
);

export type FactSheetViewerProps = {
  isOpen: boolean;
  onClose: () => void;
  resourceId: number;
  title: string;
};

export const FactSheetViewer: FC<FactSheetViewerProps> = ({
  isOpen,
  onClose,
  resourceId,
  title,
}) => {
  const { t } = useUsMaTranslations();

  return (
    <ViewerModal isOpen={isOpen} onRequestClose={onClose} contentLabel={title}>
      <Header>
        <TitleGroup>
          <FileTypeBadge>
            {t(($) => $.reentry.resources.detail.factSheet.fileType)}
          </FileTypeBadge>
          <Title>{title}</Title>
        </TitleGroup>
        <Button kind="secondary" onClick={onClose}>
          {t(($) => $.reentry.resources.detail.factSheet.close)}
        </Button>
      </Header>

      <SuspenseQueryBoundary errorFallback={renderLoadError}>
        <FactSheetDocument resourceId={resourceId} />
      </SuspenseQueryBoundary>
    </ViewerModal>
  );
};
