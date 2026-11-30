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

import {
  PROVIDER_RESPONSE_STATUS_MESSAGE,
  PROVIDER_RESPONSE_TYPE,
  type ProviderResponseType,
} from "~@idaho-th/shared";

import { usePreviewModalStore } from "../../../../datastores/IdahoTHStoreContext";
import {
  useEditProviderInfoRequestMessage,
  useSubmitProviderResponse,
} from "../../../../hooks/housingApplication";
import {
  useMarkProviderThreadRead,
  usePostProviderMessage,
  useProviderThread,
} from "../../../../hooks/messages";
import { toastSuccess } from "../../../../utils/toasts";
import {
  CASE_MANAGER_LABEL,
  COMPOSER_INTENT,
  type ComposerIntent,
  MessageThread,
  type SendMessage,
} from "../../MessagesView";

/** Intents whose send records a provider response along with the message. */
const RESPONSE_BY_INTENT: Partial<
  Record<ComposerIntent, ProviderResponseType>
> = {
  [COMPOSER_INTENT.DECLINE]: PROVIDER_RESPONSE_TYPE.DECLINE,
  [COMPOSER_INTENT.REVOKE]: PROVIDER_RESPONSE_TYPE.REVOKE_CONDITIONAL_APPROVAL,
  [COMPOSER_INTENT.REVOKE_HOME_PLAN]:
    PROVIDER_RESPONSE_TYPE.REVOKE_CONDITIONAL_APPROVAL,
  [COMPOSER_INTENT.REQUEST_INFO]: PROVIDER_RESPONSE_TYPE.INFO_NEEDED,
};

interface ProviderMessageThreadProps {
  applicationId: string;
  /** The caller's own organization. */
  providerName: string;
}

/** A provider's conversation with the case manager. */
export const ProviderMessageThread: React.FC<ProviderMessageThreadProps> =
  observer(function ProviderMessageThread({ applicationId, providerName }) {
    const previewModalStore = usePreviewModalStore();
    const thread = useProviderThread(applicationId, true);
    const markRead = useMarkProviderThreadRead();
    const postMessage = usePostProviderMessage();
    const submitResponse = useSubmitProviderResponse();
    const editInfoRequest = useEditProviderInfoRequestMessage();

    const handleSend: SendMessage = (intent, body, callbacks) => {
      const response = RESPONSE_BY_INTENT[intent];
      if (response) {
        submitResponse.mutate(
          { applicationId, response, message: body },
          {
            ...callbacks,
            onSuccess: () => {
              toastSuccess(PROVIDER_RESPONSE_STATUS_MESSAGE[response]);
              callbacks.onSuccess();
            },
          },
        );
      } else if (intent === COMPOSER_INTENT.EDIT_INFO_REQUEST) {
        editInfoRequest.mutate({ applicationId, message: body }, callbacks);
      } else {
        postMessage.mutate({ applicationId, body }, callbacks);
      }
    };

    return (
      <MessageThread
        thread={thread}
        ownSenderType="PROVIDER"
        counterpartName={CASE_MANAGER_LABEL}
        providerName={providerName}
        isSending={
          postMessage.isPending ||
          submitResponse.isPending ||
          editInfoRequest.isPending
        }
        onSend={handleSend}
        onMarkRead={(seenAt) => markRead.mutate({ applicationId, seenAt })}
        onReply={() =>
          previewModalStore.openMessages(COMPOSER_INTENT.REPLY_INFO_REQUEST)
        }
      />
    );
  });
