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

/**
 * What the Messages composer is for: a plain message, a response sent with its
 * reason, or work on the open info request (the provider's edit, the CM's reply).
 */
export const COMPOSER_INTENT = {
  NONE: "none",
  REQUEST_INFO: "requestInfo",
  DECLINE: "decline",
  REVOKE: "revoke",
  /** A revoke by the selected home plan, which also closes the case. */
  REVOKE_HOME_PLAN: "revokeHomePlan",
  EDIT_INFO_REQUEST: "editInfoRequest",
  REPLY_INFO_REQUEST: "replyInfoRequest",
  /** Staff: explain a release date change to one provider, or to all of them. */
  RELEASE_DATE: "releaseDate",
} as const;

export type ComposerIntent =
  (typeof COMPOSER_INTENT)[keyof typeof COMPOSER_INTENT];

/** Draft wording; the provider finishes the sentence. */
export const DECLINE_STARTER_TEXT =
  "Unfortunately we are unable to accept this resident because...";

export const REVOKE_STARTER_TEXT =
  "Unfortunately I need to withdraw the approval for this resident because...";

export const RELEASE_DATE_STARTER_TEXT =
  "The estimated release date has been changed for this applicant because...";

export const ALL_PROVIDERS_LABEL = "All providers";

/** Who a release date message goes to, named in the composer banner. */
export const releaseDateRecipientNote = (recipient: string) =>
  `Your message goes to ${recipient}.`;

export const BROADCAST_RECIPIENT_NOTE =
  "Goes to all active providers you sent this application to.";

export const CASE_MANAGER_LABEL = "Case Manager";

/** An edit or reply was asked for, but the request is past the loaded messages. */
export const INFO_REQUEST_ON_OLDER_PAGE_MESSAGE =
  "The info request is further up. Load older messages to find it.";

const REVOKE_MODE = {
  starterText: REVOKE_STARTER_TEXT,
  sendLabel: "Revoke & send",
  title: "You're revoking your conditional approval",
  note: "Your message is sent to the case manager as the reason.",
  tone: "attention",
} as const;

/**
 * Every composer mode but a plain message: its banner, send button and tone.
 * Decline and revoke start from a starter sentence the provider must finish.
 */
export const COMPOSER_MODES = {
  decline: {
    starterText: DECLINE_STARTER_TEXT,
    sendLabel: "Decline & send",
    title: "You're declining this application",
    note: "Your message is sent to the case manager as the reason. This can't be changed later.",
    tone: "attention",
  },
  revoke: REVOKE_MODE,
  // Matches the server's isHomePlanRevoke: this revoke closes the case.
  revokeHomePlan: {
    ...REVOKE_MODE,
    note: "This permanently closes this application. Your message is sent to the case manager as the reason.",
  },
  requestInfo: {
    starterText: null,
    sendLabel: "Request Info",
    title: "You're requesting more information",
    note: "Your message will be sent to the case manager as an info request.",
    tone: "brand",
  },
  editInfoRequest: {
    starterText: null,
    sendLabel: "Save",
    title: "Editing your info request",
    note: null,
    tone: "brand",
  },
  replyInfoRequest: {
    starterText: null,
    sendLabel: "Send reply",
    title: "Replying to info request",
    // The note is the request itself, filled in by the composer.
    note: null,
    tone: "brand",
  },
  releaseDate: {
    starterText: RELEASE_DATE_STARTER_TEXT,
    sendLabel: "Send",
    title: "You have updated the Est. Release Date for this application.",
    // The recipient (one provider or all of them) is filled in by the caller.
    note: null,
    tone: "brand",
  },
} as const;

export type ComposerTone = "none" | "attention" | "brand";

/** The chip on a typed thread's opening message. */
export const MESSAGE_TAG_LABEL = {
  INFO_REQUEST: "Info request",
  REVOKE_REASON: "Approval revoked",
  DECLINE_REASON: "Declined",
} as const;
