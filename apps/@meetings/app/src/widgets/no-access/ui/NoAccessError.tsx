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

import React from "react";
import { View } from "react-native";

import { Button } from "~@meetings/app/shared/ui/Button";
import { Typography } from "~@meetings/app/shared/ui/Typography";

type NoAccessErrorProps = {
  errorMessage?: string;
  nextAction: () => void;
  nextActionButtonLabel: string;
};

export function NoAccessError({
  errorMessage,
  nextAction,
  nextActionButtonLabel,
}: NoAccessErrorProps) {
  return (
    <View className="flex-1 items-center justify-center px-6">
      <View className="w-full max-w-md rounded-lg bg-white p-8 shadow-sm">
        <Typography className="mb-4 text-center font-libre-baskerville text-3xl font-bold text-gray-900">
          Access Denied
        </Typography>
        <Typography
          variant="body-m-regular"
          className="mb-6 text-center !text-gray-600"
        >
          {errorMessage ??
            "You do not have permission to access the Meetings app. Please contact your administrator to request access."}
        </Typography>
        <Button
          variant="primary"
          className="mb-3 w-80 self-center"
          size="lg"
          onPress={nextAction}
        >
          {nextActionButtonLabel}
        </Button>
      </View>
    </View>
  );
}
