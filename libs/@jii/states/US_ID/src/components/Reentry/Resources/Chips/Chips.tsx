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

import { FC, ReactNode, Ref } from "react";

import { Icon } from "~design-system";

import { ChipButton, ChipLabel, RemovableChipButton } from "./Chips.styles";

export const Chip: FC<{ children: ReactNode }> = ({ children }) => (
  <ChipLabel>{children}</ChipLabel>
);

type ToggleChipProps = {
  children: ReactNode;
  selected: boolean;
  onClick: () => void;
};

export const ToggleChip: FC<ToggleChipProps> = ({
  children,
  selected,
  onClick,
}) => (
  <ChipButton
    type="button"
    $selected={selected}
    aria-pressed={selected}
    onClick={onClick}
  >
    {children}
  </ChipButton>
);

type RemovableChipProps = {
  children: ReactNode;
  removeLabel: string;
  onRemove: () => void;
  ref?: Ref<HTMLButtonElement>;
};

export const RemovableChip: FC<RemovableChipProps> = ({
  children,
  removeLabel,
  onRemove,
  ref,
}) => (
  <RemovableChipButton
    ref={ref}
    type="button"
    aria-label={removeLabel}
    onClick={onRemove}
  >
    {children}
    <Icon kind="Close" size={10} />
  </RemovableChipButton>
);
