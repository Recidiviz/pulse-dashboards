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

import styled, { css } from "styled-components";

import type { MessageTag } from "../../../interfaces/common";
import {
  badgeBase,
  BodyS1,
  BodyS2,
  borderRadius,
  Caption1,
  Caption2,
  fontFamilies,
  fontSizes,
  fontWeights,
  letterSpacings,
  palette,
  spacing,
} from "../../../styles";
import type { ComposerTone } from "./messages.constants";

const focusRing = css`
  &:focus-visible {
    box-shadow: ${palette.shadow.brand};
    outline: none;
  }
`;

export const PanelRoot = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  width: 100%;
`;

export const HeaderTitleRow = styled.div`
  align-items: center;
  display: flex;
  gap: ${spacing[2]};
  min-width: 0;
`;

export const BackButton = styled.button`
  align-items: center;
  background: none;
  border: none;
  border-radius: ${borderRadius[8]};
  color: ${palette.foreground.primary};
  cursor: pointer;
  display: flex;
  flex: none;
  padding: ${spacing[1]};
  ${focusRing}

  &:hover {
    background: ${palette.state.hover};
  }

  & > svg {
    height: 1.25rem;
    width: 1.25rem;
  }
`;

/* ---------- Inbox ---------- */

export const InboxList = styled.ul`
  display: flex;
  flex-direction: column;
  list-style: none;
  margin: 0;
  overflow-y: auto;
  padding: 0 ${spacing[4]} ${spacing[4]};
`;

export const InboxRow = styled.button`
  align-items: center;
  background: none;
  border: none;
  border-bottom: 1px solid ${palette.border.subtle};
  cursor: pointer;
  display: flex;
  gap: ${spacing[3]};
  padding: ${spacing[3]} ${spacing[2]};
  text-align: left;
  width: 100%;
  ${focusRing}

  &:hover {
    background: ${palette.state.hover};
  }
`;

export const InboxRowText = styled.span`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: ${spacing[0.5]};
  min-width: 0;
`;

export const InboxRowTop = styled.span`
  align-items: baseline;
  display: flex;
  gap: ${spacing[2]};
  justify-content: space-between;
`;

export const InboxProviderName = styled(BodyS2)<{ $unread: boolean }>`
  color: ${palette.foreground.primary};
  font-weight: ${({ $unread }) =>
    $unread ? fontWeights.semiBold : fontWeights.medium};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

export const InboxPreview = styled(BodyS1)<{ $unread: boolean }>`
  color: ${({ $unread }) =>
    $unread ? palette.foreground.primary : palette.foreground.secondary};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

export const Meta = styled(Caption1)`
  color: ${palette.foreground.secondary};
  flex: none;
`;

export const UnreadDot = styled.span`
  background: ${palette.background.brand};
  border-radius: ${borderRadius.round};
  flex: none;
  height: 0.5rem;
  width: 0.5rem;
`;

export const UnreadDotSlot = styled.span`
  display: flex;
  flex: none;
  justify-content: center;
  width: 0.5rem;
`;

/* ---------- Thread ---------- */

export const ThreadScroll = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: ${spacing[4]};
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  padding: ${spacing[2]} ${spacing[4]} ${spacing[4]};
`;

export const LoadOlderButton = styled.button`
  align-self: center;
  background: none;
  border: 1px solid ${palette.border.subtle};
  border-radius: ${borderRadius.round};
  color: ${palette.foreground.brand};
  cursor: pointer;
  font-family: ${fontFamilies.inter};
  font-size: ${fontSizes.caption};
  padding: ${spacing[1]} ${spacing[3]};
  ${focusRing}

  &:hover:not(:disabled) {
    background: ${palette.state.brandHover};
  }

  &:disabled {
    color: ${palette.foreground.secondary};
    cursor: default;
  }
`;

export const MessageList = styled.ol`
  display: flex;
  flex-direction: column;
  gap: ${spacing[4]};
  list-style: none;
  margin: 0;
  padding: 0;
`;

export const MessageItem = styled.li<{ $mine: boolean }>`
  align-items: ${({ $mine }) => ($mine ? "flex-end" : "flex-start")};
  display: flex;
  flex-direction: column;
  gap: ${spacing[1]};
`;

export const MessageMeta = styled.div`
  align-items: baseline;
  display: flex;
  gap: ${spacing[2]};
  padding: 0 ${spacing[1]};
`;

export const SenderName = styled(Caption2)<{ $mine: boolean }>`
  color: ${({ $mine }) =>
    $mine ? palette.foreground.brand : palette.foreground.primary};
`;

/* Time and "Edited" under a bubble, a step smaller than the inbox's meta. */
export const MessageMetaText = styled(Meta)`
  font-size: ${fontSizes.captionS};
  letter-spacing: ${letterSpacings.captionS};
`;

/* The corner nearest the sender is squared off, so a bubble points at its side. */
export const Bubble = styled(BodyS1)<{ $mine: boolean }>`
  background: ${({ $mine }) =>
    $mine ? palette.background.brandLight : palette.background.secondary};
  border: 1px solid
    ${({ $mine }) => ($mine ? palette.misc.pineLit : palette.border.subtle)};
  border-radius: ${borderRadius[12]};
  ${({ $mine }) =>
    $mine
      ? `border-top-right-radius: ${borderRadius[4]};`
      : `border-top-left-radius: ${borderRadius[4]};`}
  color: ${palette.foreground.primary};
  max-width: 80%;
  min-width: 55px;
  overflow-wrap: anywhere;
  padding: ${spacing[2]} ${spacing[3]};
  white-space: pre-wrap;
`;

/* Read by screen readers, not shown. */
export const VisuallyHidden = styled.span`
  clip-path: inset(50%);
  height: 1px;
  overflow: hidden;
  position: absolute;
  white-space: nowrap;
  width: 1px;
`;

/* Centered day label between messages from different days. */
export const DayDivider = styled.li`
  align-self: center;
  background: ${palette.background.secondary};
  border-radius: ${borderRadius.round};
  color: ${palette.foreground.secondary};
  font-family: ${fontFamilies.inter};
  font-size: ${fontSizes.caption};
  letter-spacing: ${letterSpacings.caption};
  padding: ${spacing[0.5]} ${spacing[3]};
`;

const TAG_CHIP_COLORS: Record<MessageTag, string> = {
  INFO_REQUEST: `background: ${palette.misc.catskillWhite}; color: ${palette.misc.seaBlue};`,
  REVOKE_REASON: `background: ${palette.background.attentionLight}; color: ${palette.foreground.attention};`,
  DECLINE_REASON: `background: ${palette.background.attentionLight}; color: ${palette.foreground.attention};`,
};

export const TagChip = styled.span<{ $tag: MessageTag }>`
  ${badgeBase}
  border-radius: ${borderRadius[4]};
  font-size: ${fontSizes.caption};
  padding: 0 ${spacing[1.5]};
  ${({ $tag }) => TAG_CHIP_COLORS[$tag]}
`;

/* A visible, labelled action under a message: Reply, Edit, "1 reply". */
export const MessageActionButton = styled.button`
  align-items: center;
  background: none;
  border: none;
  border-radius: ${borderRadius[4]};
  color: ${palette.foreground.brand};
  cursor: pointer;
  display: inline-flex;
  font-family: ${fontFamilies.inter};
  font-size: ${fontSizes.caption};
  font-weight: ${fontWeights.medium};
  gap: ${spacing[1]};
  padding: ${spacing[0.5]} ${spacing[1]};
  ${focusRing}

  &:hover {
    background: ${palette.state.brandHover};
  }
`;

export const MessageActions = styled.div`
  align-items: center;
  display: flex;
  gap: ${spacing[2]};
`;

/* The CM's reply, nested under the request it answers. */
export const ReplyThread = styled.div`
  border-left: 2px solid ${palette.border.subtle};
  display: flex;
  flex-direction: column;
  gap: ${spacing[1]};
  max-width: 80%;
  padding-left: ${spacing[3]};
`;

/* ---------- Composer ---------- */

const COMPOSER_TONES: Record<
  ComposerTone,
  { background: string; border: string; title: string; field: string }
> = {
  none: {
    background: palette.background.primary,
    border: palette.border.subtle,
    title: palette.foreground.primary,
    field: palette.border.subtle,
  },
  attention: {
    background: palette.background.attentionLight,
    border: palette.background.attentionLightSecondary,
    title: palette.foreground.attention,
    field: palette.border.attention,
  },
  brand: {
    background: palette.background.brandLight,
    border: palette.misc.pineLit,
    title: palette.foreground.brand,
    field: palette.border.subtle,
  },
};

export const Composer = styled.form<{ $tone: ComposerTone }>`
  background: ${({ $tone }) => COMPOSER_TONES[$tone].background};
  border-top: 1px solid ${({ $tone }) => COMPOSER_TONES[$tone].border};
  display: flex;
  flex: none;
  flex-direction: column;
  gap: ${spacing[2]};
  padding: ${spacing[3]} ${spacing[4]} ${spacing[4]};
`;

export const ActionBanner = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${spacing[0.5]};
`;

export const ActionBannerTitle = styled(BodyS2)<{ $tone: ComposerTone }>`
  color: ${({ $tone }) => COMPOSER_TONES[$tone].title};
`;

export const ActionBannerNote = styled(Caption1)<{ $singleLine: boolean }>`
  color: ${palette.foreground.primary};
  ${({ $singleLine }) =>
    $singleLine &&
    css`
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    `}
`;

export const TextArea = styled.textarea<{ $tone: ComposerTone }>`
  background: ${palette.background.primary};
  border: 1px solid ${({ $tone }) => COMPOSER_TONES[$tone].field};
  border-radius: ${borderRadius[8]};
  box-sizing: border-box;
  color: ${palette.foreground.primary};
  font-family: ${fontFamilies.inter};
  font-size: ${fontSizes.bodyS};
  letter-spacing: ${letterSpacings.bodyS};
  min-height: 4.5rem;
  max-height: 10rem;
  outline: none;
  padding: ${spacing[2]} ${spacing[3]};
  resize: vertical;
  width: 100%;

  &::placeholder {
    color: ${palette.foreground.tertiary};
  }

  &:focus {
    border-color: ${({ $tone }) =>
      $tone === "attention" ? palette.border.attention : palette.border.brand};
    box-shadow: ${palette.shadow.brand};
  }

  &:disabled {
    background: ${palette.background.secondary};
  }
`;

export const ComposerFooter = styled.div`
  align-items: center;
  display: flex;
  gap: ${spacing[2]};
  justify-content: space-between;
`;

export const ComposerActions = styled.div`
  align-items: center;
  display: flex;
  gap: ${spacing[2]};
`;

export const CharacterCount = styled(Caption1)<{ $nearLimit: boolean }>`
  color: ${({ $nearLimit }) =>
    $nearLimit ? palette.foreground.attention : palette.foreground.secondary};
`;

export const SendHint = styled(Caption1)`
  color: ${palette.foreground.secondary};
`;
