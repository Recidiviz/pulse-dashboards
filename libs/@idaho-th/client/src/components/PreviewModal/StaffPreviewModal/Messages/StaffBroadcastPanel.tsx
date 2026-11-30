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

import { usePreviewModalStore } from "../../../../datastores/IdahoTHStoreContext";
import { usePostStaffBroadcast } from "../../../../hooks/messages";
import {
  ALL_PROVIDERS_LABEL,
  BROADCAST_RECIPIENT_NOTE,
  COMPOSER_INTENT,
  MessageComposer,
  PanelHeader,
} from "../../MessagesView";
import * as Styled from "../../MessagesView/MessagesView.styles";

/**
 * One release date message to every provider still on the case. It has no
 * history of its own: the message lands in each provider's thread.
 */
export const StaffBroadcastPanel: React.FC<{ applicationId: string }> = ({
  applicationId,
}) => {
  const previewModalStore = usePreviewModalStore();
  const postBroadcast = usePostStaffBroadcast();
  // Clearing the intent brings back the inbox, where the sent message shows.
  const close = () => previewModalStore.clearComposerIntent();

  return (
    <>
      <PanelHeader title={ALL_PROVIDERS_LABEL} onBack={close} />
      <Styled.ThreadScroll />
      <MessageComposer
        intent={COMPOSER_INTENT.RELEASE_DATE}
        isSending={postBroadcast.isPending}
        bannerNote={BROADCAST_RECIPIENT_NOTE}
        placeholder="Write a message to all providers"
        onSend={(body) =>
          postBroadcast.mutate({ applicationId, body }, { onSuccess: close })
        }
        onCancel={close}
      />
    </>
  );
};
