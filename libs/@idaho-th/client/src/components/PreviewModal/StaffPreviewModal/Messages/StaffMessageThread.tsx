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

import { observer } from "mobx-react-lite";
import React from "react";

import { usePreviewModalStore } from "../../../../datastores/IdahoTHStoreContext";
import { usePostStaffInfoReply } from "../../../../hooks/housingApplication";
import {
  useMarkStaffThreadRead,
  usePostStaffMessage,
  useStaffThread,
} from "../../../../hooks/messages";
import {
  COMPOSER_INTENT,
  MessageThread,
  type SendMessage,
} from "../../MessagesView";

interface StaffMessageThreadProps {
  applicationId: string;
  providerApplicationId: string;
  providerName: string;
}

/** A case manager's conversation with one provider. */
export const StaffMessageThread: React.FC<StaffMessageThreadProps> = observer(
  function StaffMessageThread({
    applicationId,
    providerApplicationId,
    providerName,
  }) {
    const previewModalStore = usePreviewModalStore();
    const thread = useStaffThread(applicationId, providerApplicationId, true);
    const markRead = useMarkStaffThreadRead();
    const postMessage = usePostStaffMessage();
    const replyToInfoRequest = usePostStaffInfoReply();
    const ids = { applicationId, providerApplicationId };

    const handleSend: SendMessage = (intent, body, callbacks) => {
      if (intent === COMPOSER_INTENT.REPLY_INFO_REQUEST) {
        replyToInfoRequest.mutate({ ...ids, message: body }, callbacks);
      } else {
        postMessage.mutate({ ...ids, body }, callbacks);
      }
    };

    return (
      <MessageThread
        thread={thread}
        ownSenderType="STAFF"
        counterpartName={providerName}
        providerName={providerName}
        isSending={postMessage.isPending || replyToInfoRequest.isPending}
        onSend={handleSend}
        onMarkRead={(seenAt) => markRead.mutate({ ...ids, seenAt })}
        onReply={() =>
          previewModalStore.openMessages(
            COMPOSER_INTENT.REPLY_INFO_REQUEST,
            providerApplicationId,
          )
        }
      />
    );
  },
);
