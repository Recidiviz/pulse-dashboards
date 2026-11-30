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
import React, {
  Fragment,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
} from "react";

import { usePreviewModalStore } from "../../../datastores/IdahoTHStoreContext";
import type { ThreadMessage } from "../../../interfaces/common";
import { formatMessageDay } from "../../../utils/date";
import {
  INFO_REQUEST_CLOSED_MESSAGE,
  isInfoRequestUnavailableError,
} from "../../../utils/errors/infoRequest.errors";
import { toastError, toastInfo } from "../../../utils/toasts";
import { EmptyState } from "../common/EmptyState";
import { MessageBubble } from "./MessageBubble";
import { MessageComposer } from "./MessageComposer";
import {
  CASE_MANAGER_LABEL,
  COMPOSER_INTENT,
  type ComposerIntent,
  INFO_REQUEST_ON_OLDER_PAGE_MESSAGE,
  releaseDateRecipientNote,
} from "./messages.constants";
import * as Styled from "./MessagesView.styles";

/** The slice of a thread infinite query this view reads; staff and provider queries both fit. */
interface ThreadQuery {
  data?: {
    pages: {
      messages: ThreadMessage[];
      isReadOnly: boolean;
      unreadCount: number;
      fetchedAt: Date;
    }[];
  };
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  isFetchNextPageError: boolean;
  isSuccess: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => Promise<unknown>;
}

export interface SendCallbacks {
  onSuccess: () => void;
  onError: (error: unknown) => void;
}

export type SendMessage = (
  intent: ComposerIntent,
  body: string,
  callbacks: SendCallbacks,
) => void;

interface MessageThreadProps {
  thread: ThreadQuery;
  /** Which side the viewer is on. */
  ownSenderType: ThreadMessage["senderType"];
  /** The other side of the conversation, named in the empty state and composer. */
  counterpartName: string;
  providerName: string;
  isSending: boolean;
  onSend: SendMessage;
  /** `seenAt` is the server time of the page on screen; later messages stay unread. */
  onMarkRead: (seenAt: Date) => void;
  onReply: () => void;
}

/** Role-agnostic thread UI; `StaffMessageThread` / `ProviderMessageThread` supply the data and actions. */
export const MessageThread: React.FC<MessageThreadProps> = observer(
  function MessageThread({
    thread,
    ownSenderType,
    counterpartName,
    providerName,
    isSending,
    onSend,
    onMarkRead,
    onReply,
  }) {
    const previewModalStore = usePreviewModalStore();
    const isStaffViewer = ownSenderType === "STAFF";

    const pages = thread.data?.pages ?? [];
    // Pages arrive newest first; the thread reads oldest to newest.
    const messages = pages.flatMap((page) => page.messages).reverse();
    const isReadOnly = pages[0]?.isReadOnly ?? false;
    const unreadCount = pages[0]?.unreadCount ?? 0;
    const fetchedAt = pages[0]?.fetchedAt;
    // Fresh data only: a cached page from an earlier open may be out of date.
    const isFresh = thread.isSuccess && !thread.isFetching;

    // shortcut: found among the loaded pages only. A request older than the
    // newest 50 messages can't be edited or answered until "Load older" reaches
    // it; look it up by id if open requests ever get buried that deep.
    const openRequest = messages.find((message) => message.infoRequest?.isOpen);
    const requestedIntent = previewModalStore.composerIntent;
    // Edit and reply only apply while this thread has a request to act on.
    const canUseRequestedIntent: Partial<Record<ComposerIntent, boolean>> = {
      [COMPOSER_INTENT.EDIT_INFO_REQUEST]: !!openRequest?.infoRequest?.canEdit,
      [COMPOSER_INTENT.REPLY_INFO_REQUEST]:
        !!openRequest?.infoRequest?.canReply,
    };
    const isIntentUnavailable =
      canUseRequestedIntent[requestedIntent] === false;
    const intent = isIntentUnavailable ? COMPOSER_INTENT.NONE : requestedIntent;

    // An edit or reply that can't apply says why once, then drops the intent.
    // With older pages unloaded the request may just be further up (see the
    // shortcut above); otherwise it has closed since the card was shown.
    const isRequestBeyondLoadedPages = !openRequest && thread.hasNextPage;
    const notifyIntentUnavailable = useEffectEvent(() => {
      if (isRequestBeyondLoadedPages) {
        toastInfo(INFO_REQUEST_ON_OLDER_PAGE_MESSAGE);
      } else {
        toastError(INFO_REQUEST_CLOSED_MESSAGE);
      }
      previewModalStore.clearComposerIntent();
    });
    useEffect(() => {
      if (isFresh && isIntentUnavailable) notifyIntentUnavailable();
    }, [isFresh, isIntentUnavailable]);

    // Opening a thread with unread messages is what clears every unread
    // indicator. Wrappers key this component by thread, so a different thread
    // remounts it; each fresh page re-checks with its own `fetchedAt`, and the
    // hooks only refetch when something was marked, so this cannot loop.
    const markRead = useEffectEvent(onMarkRead);
    useEffect(() => {
      if (isFresh && fetchedAt && unreadCount > 0) markRead(fetchedAt);
    }, [isFresh, fetchedAt, unreadCount]);

    // Follow the newest message (first load, a send); loading older ones does not jump.
    const scrollRef = useRef<HTMLDivElement>(null);
    const newestMessageId = messages.at(-1)?.id;
    useLayoutEffect(() => {
      const scroller = scrollRef.current;
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
    }, [newestMessageId]);

    // "Load older" sits at scrollTop 0, where the browser's own scroll anchoring
    // doesn't apply, so the added height is put back by hand.
    const heightBeforeLoadOlder = useRef<number | null>(null);
    const oldestMessageId = messages[0]?.id;
    useLayoutEffect(() => {
      const scroller = scrollRef.current;
      const previousHeight = heightBeforeLoadOlder.current;
      if (!scroller || previousHeight === null) return;
      scroller.scrollTop += scroller.scrollHeight - previousHeight;
      heightBeforeLoadOlder.current = null;
    }, [oldestMessageId]);

    const loadOlder = () => {
      heightBeforeLoadOlder.current = scrollRef.current?.scrollHeight ?? null;
      void thread.fetchNextPage();
    };

    const handleSend = (body: string, onSent: () => void) =>
      onSend(intent, body, {
        onSuccess: () => {
          previewModalStore.clearComposerIntent();
          onSent();
        },
        // The mutation's toast already says why. Dropping the intent before the
        // refetch lands keeps the effect above from adding a second toast.
        onError: (error) => {
          if (isInfoRequestUnavailableError(error)) {
            previewModalStore.clearComposerIntent();
          }
        },
      });

    // Per-intent composer props.
    const initialText =
      intent === COMPOSER_INTENT.EDIT_INFO_REQUEST
        ? openRequest?.body
        : undefined;
    const bannerNotes: Partial<Record<ComposerIntent, string | undefined>> = {
      [COMPOSER_INTENT.REPLY_INFO_REQUEST]: openRequest?.body,
      [COMPOSER_INTENT.RELEASE_DATE]: releaseDateRecipientNote(counterpartName),
    };
    const bannerNote = bannerNotes[intent];
    const placeholder =
      intent === COMPOSER_INTENT.REQUEST_INFO
        ? "What information do you need from the case manager?"
        : `Write a message to ${counterpartName}`;

    return (
      <>
        <Styled.ThreadScroll ref={scrollRef}>
          {thread.hasNextPage && (
            <Styled.LoadOlderButton
              type="button"
              onClick={loadOlder}
              disabled={thread.isFetchingNextPage}
            >
              {thread.isFetchingNextPage && "Loading older messages…"}
              {!thread.isFetchingNextPage &&
                thread.isFetchNextPageError &&
                "Couldn't load older messages. Try again."}
              {!thread.isFetchingNextPage &&
                !thread.isFetchNextPageError &&
                "Load older messages"}
            </Styled.LoadOlderButton>
          )}
          {thread.isLoading && <EmptyState subHeading="Loading messages…" />}
          {/* A failed "Load older" keeps the messages already loaded on screen. */}
          {thread.isError && messages.length === 0 && (
            <EmptyState
              heading="Messages couldn't load"
              subHeading="Close and reopen this application to try again."
            />
          )}
          {thread.isSuccess && messages.length === 0 && (
            <EmptyState
              heading="No messages yet"
              subHeading={`Start the conversation with ${counterpartName}.`}
            />
          )}
          {messages.length > 0 && (
            <Styled.MessageList aria-label={`Messages with ${counterpartName}`}>
              {messages.map((message, index) => {
                const day = formatMessageDay(message.createdAt);
                const previous = messages[index - 1];
                const isNewDay =
                  !previous || formatMessageDay(previous.createdAt) !== day;

                return (
                  <Fragment key={message.id}>
                    {isNewDay && <Styled.DayDivider>{day}</Styled.DayDivider>}
                    <MessageBubble
                      message={message}
                      // Sides, not people: a colleague's message sits on your side.
                      isMine={message.senderType === ownSenderType}
                      senderName={
                        message.senderType === "STAFF"
                          ? CASE_MANAGER_LABEL
                          : providerName
                      }
                      // Providers see "Case Manager" on the CM's messages.
                      showSenderName={!isStaffViewer}
                      // Info-request replies always come from the case manager.
                      replySenderName={CASE_MANAGER_LABEL}
                      isReplyMine={isStaffViewer}
                      onReply={onReply}
                      onEdit={() =>
                        previewModalStore.openMessages(
                          COMPOSER_INTENT.EDIT_INFO_REQUEST,
                        )
                      }
                    />
                  </Fragment>
                );
              })}
            </Styled.MessageList>
          )}
        </Styled.ThreadScroll>
        {!isReadOnly && (
          <MessageComposer
            // Remount on a new mode, or once the request it starts from loads.
            key={`${intent}:${openRequest?.id ?? ""}`}
            intent={intent}
            isSending={isSending}
            initialText={initialText}
            bannerNote={bannerNote}
            placeholder={placeholder}
            onSend={handleSend}
            onCancel={() => previewModalStore.clearComposerIntent()}
          />
        )}
      </>
    );
  },
);
