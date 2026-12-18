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

import { PIIStatusPill } from "./PIIStatusPill";

const meta = {
  title: "Shared/Design System/Components/PIIStatusPill",
  component: PIIStatusPill,
  argTypes: {
    masked: { control: "boolean" },
    label: { control: "text" },
  },
} satisfies Meta<typeof PIIStatusPill>;

export default meta;

type PIIStatusPillStory = StoryObj<typeof meta>;

export const Masked: PIIStatusPillStory = {
  args: { masked: true },
};

export const Visible: PIIStatusPillStory = {
  args: { masked: false },
};

export const CustomLabel: PIIStatusPillStory = {
  args: { masked: true, label: "PII partially masked" },
};
