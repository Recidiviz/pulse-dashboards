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

import type { Meta, StoryObj } from "@storybook/react";
import { fn } from "storybook/test";

import { CollapsibleSection } from "./CollapsibleSection";

const FILLER_PARAGRAPH =
  "The quick brown fox jumps over the lazy dog. This is placeholder content shown inside the section body.";

const meta = {
  title: "Common UI/CollapsibleSection",
  component: CollapsibleSection,
  argTypes: {
    onToggle: { table: { disable: true } },
    children: { table: { disable: true } },
  },
  args: {
    title: "Section heading",
    badgeLabel: "3",
    defaultOpen: false,
    headerBorder: false,
    onToggle: fn(),
    children: <p>{FILLER_PARAGRAPH}</p>,
  },
} satisfies Meta<typeof CollapsibleSection>;

export default meta;

type Story = StoryObj<typeof meta>;

/**
 * Collapsed by default — the content is hidden until the header is clicked.
 */
export const Collapsed: Story = {};

/**
 * Expanded by default — the content is visible immediately.
 */
export const Expanded: Story = {
  args: {
    defaultOpen: true,
  },
};

/**
 * No badge label is passed — the badge is omitted from the header entirely.
 */
export const WithoutBadge: Story = {
  args: {
    defaultOpen: true,
    badgeLabel: undefined,
  },
};

/**
 * A border appears under the header while the section is open.
 */
export const WithHeaderBorder: Story = {
  args: {
    defaultOpen: true,
    headerBorder: true,
  },
};
