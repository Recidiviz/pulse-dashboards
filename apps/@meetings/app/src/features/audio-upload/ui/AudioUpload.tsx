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

import { useMemo, useState } from "react";
import { Platform } from "react-native";
import { useWindowDimensions } from "react-native";

import { theme } from "~@meetings/app/shared/config";

import { useAudioUploadStore } from "../model/store";
import type { RawFileInfo } from "../model/types";
import { useAudioUpload } from "../model/useAudioUpload";
import { useTrackAudioUploadEvent } from "../model/useTrackAudioUploadEvent";
import { AudioUploadModal } from "./AudioUploadModal";
import { AudioUploadSheet } from "./AudioUploadSheet";
import { DiscardUploadModal } from "./DiscardUploadModal";
import { UploadErrorModal } from "./UploadErrorModal";
import { UploadSuccessModal } from "./UploadSuccessModal";

export function AudioUpload() {
  const { width } = useWindowDimensions();
  const audioUpload = useAudioUpload();
  const status = useAudioUploadStore((s) => s.status);
  const dialog = useAudioUploadStore((s) => s.dialog);
  const [isSheetOnScreen, setIsSheetOnScreen] = useState(false);
  const trackUploadEvent = useTrackAudioUploadEvent();
  const { addFile, removeFile, confirmUpload, requestCancel } = audioUpload;

  // Kept stable across renders: AudioUploadSheet opens the file picker from an
  // effect that depends on these, so a new identity would open a second picker.
  const contentHandlers = useMemo(
    () => ({
      onAddFile: (file: RawFileInfo) => {
        trackUploadEvent("audio_upload_file_added", {
          mimeType: file.mimeType,
          fileSizeBytes: file.size,
        });
        return addFile(file);
      },
      onRemoveFile: () => {
        trackUploadEvent("audio_upload_file_removed");
        return removeFile();
      },
      onConfirm: () => {
        trackUploadEvent("audio_upload_confirmed");
        return confirmUpload();
      },
      onCancel: () => {
        trackUploadEvent("audio_upload_cancel_pressed", { status });
        return requestCancel();
      },
    }),
    [
      trackUploadEvent,
      status,
      addFile,
      removeFile,
      confirmUpload,
      requestCancel,
    ],
  );

  if (!status) return null;

  const mdBreakpoint = parseInt(theme["screens"]["md"]);

  const isWeb = Platform.OS === "web";
  const isDialogVisible = dialog !== null;

  const isUploadModalVisible =
    isWeb && !isDialogVisible && width >= mdBreakpoint;
  const isBottomSheetVisible = isWeb ? width < mdBreakpoint : true;
  // iOS won't present a dialog while the sheet is still animating out.
  const visibleDialog = isSheetOnScreen ? null : dialog;

  return (
    <>
      {isUploadModalVisible && <AudioUploadModal {...contentHandlers} />}

      {isBottomSheetVisible && (
        <AudioUploadSheet
          {...contentHandlers}
          onScreenChange={setIsSheetOnScreen}
        />
      )}

      {visibleDialog === "cancel" && (
        <DiscardUploadModal
          onContinue={() => {
            trackUploadEvent("audio_upload_discard_cancelled");
            audioUpload.continueUpload();
          }}
          onDiscard={() => {
            trackUploadEvent("audio_upload_discarded");
            return audioUpload.discardUpload();
          }}
        />
      )}

      {visibleDialog === "error" && (
        <UploadErrorModal
          onClose={() => {
            trackUploadEvent("audio_upload_error_closed");
            return audioUpload.discardUpload();
          }}
          onRetry={() => {
            trackUploadEvent("audio_upload_error_retried");
            return audioUpload.confirmUpload();
          }}
        />
      )}

      {visibleDialog === "success" && (
        <UploadSuccessModal onClose={audioUpload.closeModal} />
      )}
    </>
  );
}
