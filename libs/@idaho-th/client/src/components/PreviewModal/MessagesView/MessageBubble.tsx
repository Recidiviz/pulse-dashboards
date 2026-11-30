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

import React, { useState } from "react";

import type { ThreadMessage } from "../../../interfaces/common";
import { formatMessageTime } from "../../../utils/date";
import PencilIcon from "../../assets/pencil.svg?react";
import ReplyIcon from "../../assets/tabler-icon-corner-down-right.svg?react";
import { MESSAGE_TAG_LABEL } from "./messages.constants";
import * as Styled from "./MessagesView.styles";

interface MessageBodyProps {
  message: Pick<ThreadMessage, "body" | "createdAt" | "editedAt"> &
    Partial<Pick<ThreadMessage, "tag">>;
  senderName: string;
  /** Shows the other side's name; your own never shows. Hidden names are
   * still read out to screen readers. */
  showSenderName: boolean;
  isMine: boolean;
}

/** Who sent it (if shown) and its tag, the text, then when it was sent. */
const MessageBody: React.FC<MessageBodyProps> = ({
  message,
  senderName,
  showSenderName,
  isMine,
}) => {
  const isNameShown = showSenderName && !isMine;

  return (
    <>
      {(isNameShown || message.tag) && (
        <Styled.MessageMeta>
          {isNameShown && (
            <Styled.SenderName $mine={isMine}>{senderName}</Styled.SenderName>
          )}
          {message.tag && (
            <Styled.TagChip $tag={message.tag}>
              {MESSAGE_TAG_LABEL[message.tag]}
            </Styled.TagChip>
          )}
        </Styled.MessageMeta>
      )}
      <Styled.Bubble $mine={isMine}>
        {!isNameShown && (
          <Styled.VisuallyHidden>{senderName}: </Styled.VisuallyHidden>
        )}
        {message.body}
      </Styled.Bubble>
      <Styled.MessageMeta>
        <Styled.MessageMetaText
          as="time"
          dateTime={message.createdAt.toISOString()}
        >
          {formatMessageTime(message.createdAt)}
        </Styled.MessageMetaText>
        {message.editedAt && (
          <Styled.MessageMetaText>Edited</Styled.MessageMetaText>
        )}
      </Styled.MessageMeta>
    </>
  );
};

interface MessageBubbleProps {
  message: ThreadMessage;
  senderName: string;
  showSenderName: boolean;
  isMine: boolean;
  /** Names the side a nested reply comes from (always the CM). */
  replySenderName: string;
  isReplyMine: boolean;
  onReply: () => void;
  onEdit: () => void;
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  senderName,
  showSenderName,
  isMine,
  replySenderName,
  isReplyMine,
  onReply,
  onEdit,
}) => {
  const { infoRequest } = message;
  const reply = infoRequest?.reply ?? null;
  // Open whenever a reply exists, including one that arrives after mount,
  // until the reader toggles it.
  const [replyToggled, setReplyToggled] = useState<boolean | null>(null);
  const isReplyOpen = replyToggled ?? reply != null;

  return (
    <Styled.MessageItem $mine={isMine}>
      <MessageBody
        message={message}
        senderName={senderName}
        showSenderName={showSenderName}
        isMine={isMine}
      />
      {(infoRequest?.canReply || infoRequest?.canEdit || reply) && (
        <Styled.MessageActions>
          {infoRequest?.canReply && (
            <Styled.MessageActionButton type="button" onClick={onReply}>
              <ReplyIcon aria-hidden />
              Reply
            </Styled.MessageActionButton>
          )}
          {infoRequest?.canEdit && (
            <Styled.MessageActionButton type="button" onClick={onEdit}>
              <PencilIcon aria-hidden />
              Edit
            </Styled.MessageActionButton>
          )}
          {reply && (
            <Styled.MessageActionButton
              type="button"
              aria-expanded={isReplyOpen}
              onClick={() => setReplyToggled(!isReplyOpen)}
            >
              1 reply
            </Styled.MessageActionButton>
          )}
        </Styled.MessageActions>
      )}
      {reply && isReplyOpen && (
        <Styled.ReplyThread>
          <MessageBody
            message={reply}
            senderName={replySenderName}
            showSenderName={showSenderName}
            isMine={isReplyMine}
          />
        </Styled.ReplyThread>
      )}
    </Styled.MessageItem>
  );
};
