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

import { Platform, TouchableOpacity } from "react-native";
import DownloadIcon from "react-native-heroicons/solid/DownloadIcon";

import { Typography } from "~@meetings/app/shared/ui/Typography";

const STORE_NAME = Platform.OS === "ios" ? "App Store" : "Play Store";

type StoreUpdateBannerProps = {
  onPress: () => void;
};

export function StoreUpdateBanner({ onPress }: StoreUpdateBannerProps) {
  return (
    <TouchableOpacity
      onPress={onPress}
      className="flex-row items-center justify-center gap-2 bg-brand px-4 py-2.5"
      accessibilityRole="button"
    >
      <DownloadIcon className="size-4 fill-on-brand" />
      <Typography
        variant="body-s-medium"
        className="text-center !text-on-brand"
      >
        {`A new version is available in the ${STORE_NAME} - tap to update`}
      </Typography>
    </TouchableOpacity>
  );
}
