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
import { Tab, TabList, TabPanel } from "react-tabs";
import styled from "styled-components";

import { animation, palette, spacing, typography } from "~design-system";

const CORNER_RADIUS = 8;

export const DocumentTabList = styled(TabList)`
  border-bottom: none;
  display: flex;
  flex-wrap: nowrap;
  margin: 0;
  padding: 0;
`;

export const DocumentTab = styled(Tab).attrs<{ selected?: boolean }>(
  ({ selected }) => ({
    selectedClassName: "Tab--selected",
    // react-tabs doesn't set a tabindex on unselected tabs, which impedes
    // native focus behavior and deviates from ARIA recommendations. Setting
    // it ourselves restores the expected behavior of :focus-visible styles.
    tabIndex: selected ? "0" : "-1",
  }),
)`
  ${typography.Sans16}

  background-color: ${palette.white};
  border: 1px solid ${palette.slate20};
  border-bottom: none;
  border-radius: ${rem(CORNER_RADIUS)} ${rem(CORNER_RADIUS)} 0 0;
  color: ${palette.pine2};
  cursor: pointer;
  flex: 1 1 0;
  font-weight: 500;
  list-style: none;
  margin: 0;
  min-width: 0;
  padding: ${rem(12)} ${rem(spacing.md)};
  transition-duration: ${animation.defaultDurationMs}ms;
  transition-property: border-bottom-color, color;

  // this is overriding a global :focus style that we don't want here
  &:focus:not(:focus-visible) {
    outline: none;
  }

  & + & {
    margin-left: -1px;
  }

  &.Tab--selected {
    background-color: ${palette.pine3};
    border-color: ${palette.pine4};
    color: ${palette.white};
    position: relative;
    z-index: 1;
  }
`;

export const DocumentTabPanel = styled(TabPanel).attrs({
  selectedClassName: "TabPanel--selected",
})`
  background-color: ${palette.white};
  border: 1px solid ${palette.slate20};
  border-radius: 0 0 ${rem(CORNER_RADIUS)} ${rem(CORNER_RADIUS)};
  display: none;
  padding: ${rem(spacing.lg)};

  &.TabPanel--selected {
    display: flex;
    flex-direction: column;
    gap: ${rem(spacing.lg)};
  }
`;

export const PanelHeading = styled.h3`
  ${typography.Sans18}

  color: ${palette.pine2};
  font-weight: 700;
  margin: 0;
`;
