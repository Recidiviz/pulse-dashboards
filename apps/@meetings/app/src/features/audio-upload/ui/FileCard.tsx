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
import { ActivityIndicator, View } from "react-native";
import TrashIcon from "react-native-heroicons/outline/TrashIcon";
import XIcon from "react-native-heroicons/outline/XIcon";
import CheckCircleIcon from "react-native-heroicons/solid/CheckCircleIcon";
import ExclamationCircleIcon from "react-native-heroicons/solid/ExclamationCircleIcon";
import { SvgProps } from "react-native-svg";

import { theme } from "~@meetings/app/shared/config";
import { Button } from "~@meetings/app/shared/ui/Button";
import { Typography } from "~@meetings/app/shared/ui/Typography";

import { formatBytes } from "../lib/formatBytes";
import { AudioUploadStatus, FileInfo } from "../model/types";
import { FileIcon } from "./FileIcon";

const RemoveUploadedIcon = ({ className }: SvgProps) => (
  <TrashIcon className={clsx("size-5 !fill-none", className)} />
);
const CancelUploadIcon = ({ className }: SvgProps) => (
  <XIcon className={clsx("size-5 !fill-none", className)} />
);

type FileCardProps = {
  file: FileInfo;
  status: AudioUploadStatus;
  uploadedBytes: number;
  totalBytes: number;
  error: string | null;
  onRemove: () => void;
};

export function FileCard({
  file,
  status,
  uploadedBytes,
  totalBytes,
  error,
  onRemove,
}: FileCardProps) {
  const isUploading = status === "uploading";
  const isCompleted = status === "uploaded";
  const isError = !!error;

  const progressPercent =
    isUploading && totalBytes > 0
      ? Math.round((uploadedBytes / totalBytes) * 100)
      : 0;

  return (
    <View className="mt-4 rounded-xl border border-subtle bg-white px-4 py-3">
      <View className="flex-row items-center gap-4">
        <View className="size-10 items-center justify-center rounded-lg bg-brand-light">
          <FileIcon extension={file.extension} />
        </View>

        <View className="flex-1 gap-1">
          <Typography variant="body-s-medium" numberOfLines={1}>
            {file.name}
          </Typography>

          <View className="flex-row items-center gap-1">
            {isUploading && (
              <View className="flex-row items-center gap-3">
                <Typography variant="caption-s-regular">
                  {formatBytes(uploadedBytes)} / {formatBytes(totalBytes)}
                </Typography>
                <Typography variant="caption-s-regular">•</Typography>
                <View className="flex-row items-center gap-1">
                  <ActivityIndicator
                    size={12}
                    color={theme["colors"]["tertiary"]}
                  />
                  <Typography variant="caption-s-regular">
                    Uploading..
                  </Typography>
                </View>
              </View>
            )}

            {isCompleted && (
              <View className="flex-row items-center gap-3">
                <Typography variant="caption-s-regular">
                  {formatBytes(file.size)}
                </Typography>
                <Typography variant="caption-s-regular">•</Typography>
                <View className="flex-row items-center gap-1">
                  <CheckCircleIcon className="size-4 fill-brand" />
                  <Typography
                    variant="caption-s-regular"
                    className="!text-brand"
                  >
                    Uploaded
                  </Typography>
                </View>
              </View>
            )}

            {isError && (
              <>
                <ExclamationCircleIcon className="size-4 fill-attention" />
                <Typography
                  variant="caption-s-regular"
                  className="!text-attention"
                >
                  Upload failed
                </Typography>
              </>
            )}
          </View>
        </View>

        <Button
          variant="ghost"
          shape="circle"
          icon={{
            icon: isCompleted ? RemoveUploadedIcon : CancelUploadIcon,
            className: "!stroke-primary",
            hoverClassName: "!stroke-secondary",
          }}
          onPress={onRemove}
        />
      </View>

      {isUploading && (
        <View className="mt-2 h-0.5 overflow-hidden rounded-full bg-secondary">
          <View
            className="h-full rounded-full bg-brand transition-[width]"
            style={{ width: `${progressPercent}%` }}
          />
        </View>
      )}
    </View>
  );
}
