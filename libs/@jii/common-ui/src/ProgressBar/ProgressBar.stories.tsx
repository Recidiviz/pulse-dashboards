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

import { ProgressBar } from "./ProgressBar";

/**
 * A bar filled to a percent, from 0 to 100.
 */
const meta = {
  title: "Common UI/ProgressBar",
  component: ProgressBar,
  args: { percentDone: 50 },
} satisfies Meta<typeof ProgressBar>;

export default meta;

export const Default: StoryObj<typeof meta> = {};

/**
 * Thinner, with a brighter fill and a quicker transition.
 */
export const Slim: StoryObj<typeof meta> = {
  args: { variant: "slim" },
};
