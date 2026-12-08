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
import { ComponentType, ReactNode, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  TouchableOpacity,
  View,
} from "react-native";
import { SvgProps } from "react-native-svg";

import { Typography } from "./Typography";

type ButtonVariant =
  | "primary"
  | "secondary"
  | "tertiary"
  | "destructive"
  | "ghost";

export type ButtonSize = "sm" | "md" | "lg";

type ButtonIconProps = {
  icon: ComponentType<SvgProps>;
  position?: "before" | "after";
  className?: string;
  hoverClassName?: string;
};

type ButtonProps = {
  variant: ButtonVariant;
  children?: ReactNode;
  icon?: ButtonIconProps;
  // "circle" is for icon-only buttons (e.g. thumbs up/down) - children is ignored
  shape?: "pill" | "circle";
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  onPress: () => void;
  className?: string;
};

const PILL_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "px-3 py-2",
  md: "px-5 py-3",
  lg: "px-8 py-4",
};

// The circle's diameter is the icon size plus this padding on each side
const CIRCLE_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "p-2",
  md: "p-3",
  lg: "p-4",
};

const VARIANT_CONTAINER_CLASSES: Record<ButtonVariant, string> = {
  primary: "bg-brand",
  secondary: "bg-secondary",
  tertiary: "border border-subtle bg-transparent",
  destructive: "bg-attention",
  ghost: "bg-transparent",
};

const VARIANT_HOVER_CLASSES: Record<ButtonVariant, string> = {
  primary: "hover:bg-brand-hover",
  secondary: "hover:bg-secondary-hover",
  tertiary: "hover:bg-secondary",
  destructive: "hover:bg-attention-hover",
  ghost: "",
};

const VARIANT_TEXT_CLASSES: Record<ButtonVariant, string> = {
  primary: "font-semibold text-on-brand",
  secondary: "font-medium text-primary",
  tertiary: "font-medium text-primary",
  destructive: "font-semibold text-on-attention",
  ghost: "font-medium text-primary",
};

const VARIANT_ICON_CLASSES: Record<ButtonVariant, string> = {
  primary: "fill-on-brand stroke-on-brand",
  secondary: "fill-tertiary stroke-tertiary",
  tertiary: "fill-tertiary stroke-tertiary",
  destructive: "fill-on-attention stroke-on-attention",
  ghost: "fill-tertiary stroke-tertiary",
};

// Matches the actual hex behind each variant's text/icon color, since
// ActivityIndicator takes a real color, not a className.
const VARIANT_SPINNER_COLOR: Record<ButtonVariant, string> = {
  primary: "#FFFFFF",
  secondary: "#0D2B3A",
  tertiary: "#0D2B3A",
  destructive: "#FFFFFF",
  ghost: "#0D2B3A",
};

type TouchableProps = {
  onPress: () => void;
  disabled: boolean;
  className: string;
  children: ReactNode;
  onHoverIn?: () => void;
  onHoverOut?: () => void;
};

// On web, RNW's TouchableOpacity pins transition-duration inline and breaks
// the hover transition; on native it's the press feedback we want
const Touchable: ComponentType<TouchableProps> =
  Platform.OS === "web" ? Pressable : TouchableOpacity;

export function Button({
  variant,
  children,
  icon,
  shape = "pill",
  size = "sm",
  loading = false,
  disabled = false,
  onPress,
  className,
}: ButtonProps) {
  const Icon = icon?.icon;
  const iconPosition = icon?.position ?? "before";
  const isCircle = shape === "circle";
  const isInactive = disabled || loading;
  const [isHovered, setIsHovered] = useState(false);

  const showIconHover = isHovered && !isInactive && !!icon?.hoverClassName;
  const iconClassName = clsx(
    "web:transition-colors",
    VARIANT_ICON_CLASSES[variant],
    showIconHover ? icon?.hoverClassName : icon?.className,
  );

  return (
    <Touchable
      onPress={onPress}
      disabled={isInactive}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
      className={clsx(
        "cursor-pointer flex-row items-center justify-center rounded-full aria-disabled:cursor-not-allowed aria-disabled:opacity-40",
        "web:select-none web:transition",
        isCircle
          ? CIRCLE_SIZE_CLASSES[size]
          : ["gap-1.5", PILL_SIZE_CLASSES[size]],
        VARIANT_CONTAINER_CLASSES[variant],
        !isInactive && [
          "web:active:opacity-20",
          VARIANT_HOVER_CLASSES[variant],
        ],
        className,
      )}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={VARIANT_SPINNER_COLOR[variant]}
        />
      ) : (
        <View pointerEvents="none" className="flex-row items-center gap-1.5">
          {Icon && iconPosition === "before" && (
            <Icon className={iconClassName} />
          )}
          {children && !isCircle && (
            <Typography
              className={clsx("text-sm", VARIANT_TEXT_CLASSES[variant])}
            >
              {children}
            </Typography>
          )}
          {Icon && iconPosition === "after" && (
            <Icon className={iconClassName} />
          )}
        </View>
      )}
    </Touchable>
  );
}
