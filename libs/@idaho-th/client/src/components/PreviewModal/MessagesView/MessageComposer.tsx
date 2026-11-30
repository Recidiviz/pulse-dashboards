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

import React, { useEffect, useId, useRef, useState } from "react";

import { THREAD_MESSAGE_MAX_LENGTH } from "~@idaho-th/shared";

import { ActionButton } from "../../common/buttons";
import {
  COMPOSER_INTENT,
  COMPOSER_MODES,
  type ComposerIntent,
} from "./messages.constants";
import * as Styled from "./MessagesView.styles";

const NEAR_LIMIT_RATIO = 0.9;

/**
 * A message can be sent once it has real text. `starterText` is the text the
 * composer opened with (a decline/revoke starter sentence, or the request being
 * edited): sending it unchanged says nothing new, so it must have been edited.
 */
export function isSendable(text: string, starterText: string | null): boolean {
  const trimmed = text.trim();
  return trimmed.length > 0 && trimmed !== starterText?.trim();
}

interface MessageComposerProps {
  /** Remount the composer (via `key`) when the intent changes. */
  intent: ComposerIntent;
  isSending: boolean;
  placeholder: string;
  /** Edit mode: the current request text, which the composer starts from. */
  initialText?: string;
  /** Reply mode: the request being answered, shown as the action banner note. */
  bannerNote?: string;
  onSend: (body: string, onSent: () => void) => void;
  onCancel: () => void;
}

export const MessageComposer: React.FC<MessageComposerProps> = ({
  intent,
  isSending,
  placeholder,
  initialText,
  bannerNote,
  onSend,
  onCancel,
}) => {
  const mode = intent === COMPOSER_INTENT.NONE ? null : COMPOSER_MODES[intent];
  const starterText = mode?.starterText ?? initialText ?? null;
  const tone = mode?.tone ?? "none";
  const note = mode?.note ?? bannerNote;

  const [text, setText] = useState(starterText ?? "");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const counterId = useId();

  // Any intent means the user came here to write: focus, caret after the starter text.
  useEffect(() => {
    const textarea = textareaRef.current;
    if (intent === COMPOSER_INTENT.NONE || !textarea) return;
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  }, [intent]);

  const canSend = !isSending && isSendable(text, starterText);
  const isNearLimit =
    text.length >= THREAD_MESSAGE_MAX_LENGTH * NEAR_LIMIT_RATIO;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSend) return;
    onSend(text.trim(), () => setText(""));
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  return (
    <Styled.Composer
      $tone={tone}
      onSubmit={handleSubmit}
      aria-label="Send a message"
    >
      {mode && (
        <Styled.ActionBanner role="status">
          <Styled.ActionBannerTitle $tone={tone}>
            {mode.title}
          </Styled.ActionBannerTitle>
          {note && (
            <Styled.ActionBannerNote $singleLine={bannerNote != null}>
              {note}
            </Styled.ActionBannerNote>
          )}
        </Styled.ActionBanner>
      )}
      <Styled.TextArea
        ref={textareaRef}
        $tone={tone}
        aria-label="Message"
        aria-describedby={counterId}
        placeholder={placeholder}
        maxLength={THREAD_MESSAGE_MAX_LENGTH}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={handleKeyDown}
        disabled={isSending}
      />
      <Styled.ComposerFooter>
        <Styled.CharacterCount id={counterId} $nearLimit={isNearLimit}>
          {text.length} / {THREAD_MESSAGE_MAX_LENGTH} characters
        </Styled.CharacterCount>
        <Styled.ComposerActions>
          <Styled.SendHint>
            <strong>Shift + Enter</strong> to send
          </Styled.SendHint>
          {mode && (
            <ActionButton
              variant="secondary"
              size="md"
              onClick={onCancel}
              disabled={isSending}
            >
              Cancel
            </ActionButton>
          )}
          <ActionButton
            type="submit"
            size="md"
            variant={tone === "attention" ? "destructive" : "primary"}
            isLoading={isSending}
            disabled={!canSend}
          >
            {mode?.sendLabel ?? "Send"}
          </ActionButton>
        </Styled.ComposerActions>
      </Styled.ComposerFooter>
    </Styled.Composer>
  );
};
