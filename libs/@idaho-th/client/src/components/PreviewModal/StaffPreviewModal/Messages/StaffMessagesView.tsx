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
import { useStaffInbox } from "../../../../hooks/messages";
import { useStaffApplicationById } from "../../../../hooks/useApplicationDetail";
import { formatResponseTimestamp } from "../../../../utils/date";
import { EmptyState } from "../../common/EmptyState";
import { COMPOSER_INTENT, PanelHeader } from "../../MessagesView";
import * as Styled from "../../MessagesView/MessagesView.styles";
import { StaffBroadcastPanel } from "./StaffBroadcastPanel";
import { StaffMessageThread } from "./StaffMessageThread";

/** A CM's conversations: one per provider, opened straight away when there is only one. */
const Conversations = observer(function Conversations({
  applicationId,
}: {
  applicationId: string;
}) {
  const previewModalStore = usePreviewModalStore();
  const application = useStaffApplicationById(applicationId, false);
  const isSent = application.data?.sentToProvidersAt != null;
  const inbox = useStaffInbox(applicationId, isSent);
  const entries = inbox.data?.entries ?? [];

  // Same loading and error states as an open thread (see MessageThread).
  let emptyState: React.ReactNode = null;
  if (application.isLoading || (isSent && inbox.isLoading)) {
    emptyState = <EmptyState subHeading="Loading conversations…" />;
  } else if (application.isError || (isSent && inbox.isError)) {
    emptyState = (
      <EmptyState
        heading="Conversations couldn't load"
        subHeading="Close and reopen this application to try again."
      />
    );
  } else if (!isSent || entries.length === 0) {
    emptyState = (
      <EmptyState
        heading="No conversations yet"
        subHeading="Messages open once this application is sent to providers."
      />
    );
  }

  if (emptyState) {
    return (
      <>
        <PanelHeader title="Messages" />
        {emptyState}
      </>
    );
  }

  const selectedId =
    previewModalStore.activeProviderAppIdInMessages ??
    (entries.length === 1 ? entries[0].providerApplicationId : null);
  const selected = entries.find(
    (entry) => entry.providerApplicationId === selectedId,
  );

  if (selected) {
    return (
      <>
        <PanelHeader
          title={selected.providerName}
          onBack={
            entries.length > 1
              ? () => previewModalStore.setActiveProviderAppIdInMessages(null)
              : undefined
          }
        />
        <StaffMessageThread
          key={selected.providerApplicationId}
          applicationId={applicationId}
          providerApplicationId={selected.providerApplicationId}
          providerName={selected.providerName}
        />
      </>
    );
  }

  // A release date message with no thread picked goes to every provider.
  if (previewModalStore.composerIntent === COMPOSER_INTENT.RELEASE_DATE) {
    return <StaffBroadcastPanel applicationId={applicationId} />;
  }

  return (
    <>
      <PanelHeader title="Messages" />
      <Styled.InboxList aria-label="Conversations with providers">
        {entries.map((entry) => {
          const isUnread = entry.unreadCount > 0;
          return (
            <li key={entry.providerApplicationId}>
              <Styled.InboxRow
                type="button"
                aria-label={
                  isUnread
                    ? `${entry.providerName}, ${entry.unreadCount} unread`
                    : entry.providerName
                }
                onClick={() =>
                  previewModalStore.setActiveProviderAppIdInMessages(
                    entry.providerApplicationId,
                  )
                }
              >
                <Styled.UnreadDotSlot>
                  {isUnread && <Styled.UnreadDot />}
                </Styled.UnreadDotSlot>
                <Styled.InboxRowText>
                  <Styled.InboxRowTop>
                    <Styled.InboxProviderName as="span" $unread={isUnread}>
                      {entry.providerName}
                    </Styled.InboxProviderName>
                    {entry.lastMessageAt && (
                      <Styled.Meta>
                        {formatResponseTimestamp(entry.lastMessageAt)}
                      </Styled.Meta>
                    )}
                  </Styled.InboxRowTop>
                  <Styled.InboxPreview as="span" $unread={isUnread}>
                    {entry.lastMessageBody ?? "No messages yet"}
                  </Styled.InboxPreview>
                </Styled.InboxRowText>
              </Styled.InboxRow>
            </li>
          );
        })}
      </Styled.InboxList>
    </>
  );
});

export const StaffMessagesView: React.FC<{
  applicationId: string | undefined;
}> = ({ applicationId }) => {
  if (!applicationId) return null;
  return (
    <Styled.PanelRoot>
      <Conversations applicationId={applicationId} />
    </Styled.PanelRoot>
  );
};
