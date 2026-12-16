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

import { type ReactNode, useEffect } from "react";
import {
  Platform,
  ScrollView,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import XIcon from "react-native-heroicons/outline/XIcon";
import ExclamationCircleIcon from "react-native-heroicons/solid/ExclamationCircleIcon";

import { theme } from "../config";
import Modal from "./Modal";
import { Sheet } from "./Sheet";
import { Typography } from "./Typography";

type FormDialogProps = {
  visible: boolean;
  onClose: () => void;
  /** Called once it has finished closing, so it can be removed. */
  onDismissed?: () => void;
  /** Whether a tap outside or a swipe down closes it. */
  dismissible?: boolean;
  children: ReactNode;
};

export function FormDialog({
  visible,
  onClose,
  onDismissed,
  dismissible = true,
  children,
}: FormDialogProps) {
  const { width } = useWindowDimensions();
  const isModal =
    Platform.OS === "web" && width >= parseInt(theme["screens"]["md"]);

  useEffect(() => {
    if (isModal && !visible) onDismissed?.();
  }, [isModal, visible, onDismissed]);

  const content = <View className="shrink grow">{children}</View>;

  if (isModal) {
    return (
      <Modal
        visible={visible}
        transparent
        onClickOutside={dismissible ? onClose : undefined}
        containerClassName="w-full max-w-[640px]"
      >
        {content}
      </Modal>
    );
  }

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      onDismissed={onDismissed}
      dismissible={dismissible}
      showDragIndicator={dismissible}
      fullHeight={Platform.OS !== "web"}
    >
      {content}
    </Sheet>
  );
}

type FormDialogHeaderProps = {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  onClose?: () => void;
};

export function FormDialogHeader({
  eyebrow,
  title,
  subtitle,
  onClose,
}: FormDialogHeaderProps) {
  return (
    <View className="flex-row items-start gap-3 border-b border-subtle px-6 pb-4 pt-5">
      <View className="flex-1 gap-1">
        {eyebrow && (
          <Typography variant="caption-s-medium" className="!text-brand">
            {eyebrow}
          </Typography>
        )}
        <Typography variant="heading-5">{title}</Typography>
        {subtitle && (
          <Typography variant="caption-s-regular">{subtitle}</Typography>
        )}
      </View>
      {onClose && (
        <TouchableOpacity onPress={onClose}>
          <XIcon className="size-5 stroke-tertiary" />
        </TouchableOpacity>
      )}
    </View>
  );
}

type FormDialogBodyProps = {
  error?: string | null;
  children: ReactNode;
};

export function FormDialogBody({ error, children }: FormDialogBodyProps) {
  return (
    <ScrollView
      className="shrink grow"
      contentContainerClassName="gap-5 px-6 py-5"
      keyboardShouldPersistTaps="handled"
    >
      {error && (
        <View className="flex-row items-start gap-1.5 rounded-lg bg-attention-light p-3">
          <ExclamationCircleIcon className="mt-0.5 size-4 fill-attention" />
          <Typography
            variant="body-s-regular"
            className="flex-1 !text-attention"
          >
            {error}
          </Typography>
        </View>
      )}
      {children}
    </ScrollView>
  );
}

type FormDialogFooterProps = {
  hint?: string;
  children: ReactNode;
};

export function FormDialogFooter({ hint, children }: FormDialogFooterProps) {
  return (
    <View className="flex-row flex-wrap items-center justify-between gap-3 border-t border-subtle px-6 py-4">
      {hint ? (
        <Typography
          variant="caption-s-regular"
          className="min-w-[180px] flex-1"
        >
          {hint}
        </Typography>
      ) : (
        <View />
      )}
      <View className="flex-row gap-2">{children}</View>
    </View>
  );
}
