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

import { FC } from "react";

import { useUsMaTranslations } from "~@jii/translation";

import { useFactSheet } from "../../../../hooks/useFactSheet";
import {
  PageIndicator,
  ScrollContainer,
  Stage,
  Toolbar,
  ZoomButton,
  ZoomControls,
  ZoomLevel,
} from "./FactSheetDocument.styles";
import { usePdfViewer } from "./usePdfViewer";

const MIN_ZOOM = 1;
// The scans are 150 dpi, so zooming further only blurs them
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.25;

export type FactSheetDocumentProps = {
  resourceId: number;
};

export const FactSheetDocument: FC<FactSheetDocumentProps> = ({
  resourceId,
}) => {
  const { t } = useUsMaTranslations();
  const pdfBase64 = useFactSheet(resourceId);
  const { containerRef, pageCount, currentPage, zoom, changeZoom } =
    usePdfViewer(pdfBase64);

  return (
    <>
      <Toolbar>
        <PageIndicator aria-live="polite">
          {pageCount > 0 &&
            t(($) => $.reentry.resources.detail.factSheet.pageIndicator, {
              current: currentPage,
              total: pageCount,
            })}
        </PageIndicator>
        <ZoomControls>
          <ZoomButton
            type="button"
            aria-label={t(($) => $.reentry.resources.detail.factSheet.zoomOut)}
            disabled={zoom <= MIN_ZOOM}
            onClick={() => changeZoom(zoom - ZOOM_STEP)}
          >
            −
          </ZoomButton>
          <ZoomLevel>
            {t(($) => $.reentry.resources.detail.factSheet.zoomLevel, {
              percent: Math.round(zoom * 100),
            })}
          </ZoomLevel>
          <ZoomButton
            type="button"
            aria-label={t(($) => $.reentry.resources.detail.factSheet.zoomIn)}
            disabled={zoom >= MAX_ZOOM}
            onClick={() => changeZoom(zoom + ZOOM_STEP)}
          >
            +
          </ZoomButton>
        </ZoomControls>
      </Toolbar>

      <Stage>
        <ScrollContainer
          ref={containerRef}
          role="region"
          tabIndex={0}
          aria-label={t(($) => $.reentry.resources.detail.factSheet.pagesLabel)}
        >
          <div className="pdfViewer" />
        </ScrollContainer>
      </Stage>
    </>
  );
};
