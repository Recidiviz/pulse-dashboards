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

import clsx from "clsx";
import OutlineThumbDownIcon from "react-native-heroicons/outline/ThumbDownIcon";
import OutlineThumbUpIcon from "react-native-heroicons/outline/ThumbUpIcon";
import { SvgProps } from "react-native-svg";

import { Button, type ButtonSize } from "./Button";

export type VoteDirection = "UP" | "DOWN";

const ThumbUpIcon = ({ className }: SvgProps) => (
  <OutlineThumbUpIcon className={clsx("size-5 !fill-none", className)} />
);
const ThumbDownIcon = ({ className }: SvgProps) => (
  <OutlineThumbDownIcon className={clsx("size-5 !fill-none", className)} />
);

const VOTE_BUTTONS = {
  UP: {
    Icon: ThumbUpIcon,
    selectedClassName: "!bg-brand-light",
    selectedIconClassName: "!stroke-brand",
  },
  DOWN: {
    Icon: ThumbDownIcon,
    selectedClassName: "!bg-attention-light-secondary",
    selectedIconClassName: "!stroke-attention",
  },
} as const satisfies Record<VoteDirection, unknown>;

type VoteButtonProps = {
  vote: VoteDirection;
  isSelected: boolean;
  onPress: () => void;
  size?: ButtonSize;
  disabled?: boolean;
};

export function VoteButton({
  vote,
  isSelected,
  onPress,
  size,
  disabled,
}: VoteButtonProps) {
  const { Icon, selectedClassName, selectedIconClassName } = VOTE_BUTTONS[vote];

  return (
    <Button
      variant="secondary"
      shape="circle"
      size={size}
      disabled={disabled}
      className={isSelected ? selectedClassName : undefined}
      icon={{
        icon: Icon,
        className: isSelected ? selectedIconClassName : undefined,
      }}
      onPress={onPress}
    />
  );
}
