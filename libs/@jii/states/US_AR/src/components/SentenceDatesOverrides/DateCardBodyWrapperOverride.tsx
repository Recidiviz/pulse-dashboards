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

import { rem } from "polished";
import { useState } from "react";
import styled from "styled-components";

import {
  BottomSheet,
  GoLink,
  OverlayBody,
  OverlayHeading,
} from "~@jii/common-ui";
import {
  defaultComponents,
  SentenceDatesComponents,
} from "~@jii/sentence-dates";
import { Button, Icon, spacing } from "~design-system";

import { useUsArImportantDatesPresenter } from "../useUsArImportantDatesPresenter";

const OverlayButtons = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: ${rem(spacing.md)};
`;

const OverlayButton = styled(Button)`
  font: inherit;
  display: flex;
  align-items: center;
  column-gap: ${rem(6)};
`;

/**
 * Adds buttons under the eligibility date's description that open bottom sheets
 */
export const DateCardBodyWrapperOverride: SentenceDatesComponents["DateCardBodyWrapper"] =
  ({ children, ...props }) => {
    const { overlays } = useUsArImportantDatesPresenter();
    // which overlay is showing, and whether it is open
    const [overlayIndex, setOverlayIndex] = useState(0);
    const [isOverlayOpen, setIsOverlayOpen] = useState(false);

    const showOverlays = props.datePresenter.id !== "maximumReleaseDate";

    // the overlay the bottom sheet shows. undefined only when overlays is
    const activeOverlay = overlays?.[overlayIndex];

    return (
      <defaultComponents.DateCardBodyWrapper {...props}>
        {children}
        {showOverlays && overlays && activeOverlay && (
          <>
            <OverlayButtons>
              {overlays.map((overlay, index) => (
                <OverlayButton
                  kind="link"
                  key={overlay.id}
                  onClick={() => {
                    setOverlayIndex(index);
                    setIsOverlayOpen(true);
                  }}
                >
                  <span>{overlay.openOverlayLabel}</span>
                  <Icon kind="Arrow" size={16} />
                </OverlayButton>
              ))}
            </OverlayButtons>
            <BottomSheet
              isOpen={isOverlayOpen}
              onRequestClose={() => setIsOverlayOpen(false)}
              ariaLabel={activeOverlay.heading}
            >
              <OverlayHeading>{activeOverlay.heading}</OverlayHeading>
              <OverlayBody>{activeOverlay.body}</OverlayBody>
              {activeOverlay.overlayLinkText && (
                <GoLink to={activeOverlay.overlayLinkUrl}>
                  {activeOverlay.overlayLinkText}
                </GoLink>
              )}
            </BottomSheet>
          </>
        )}
      </defaultComponents.DateCardBodyWrapper>
    );
  };
