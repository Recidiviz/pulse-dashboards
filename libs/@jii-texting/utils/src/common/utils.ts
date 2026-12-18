// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

import { captureException } from "@sentry/node";
import type { i18n } from "i18next";
import { DateTime } from "luxon";
import moment from "moment";
import {
  MessageInstance,
  MessageStatus,
} from "twilio/lib/rest/api/v2010/account/message";

import {
  MessageAttemptStatus,
  MessageType,
  Person,
  PrismaClient,
} from "~@jii-texting/prisma/client";
import {
  ContactDataForMessage,
  ContactWithMessageSeriesAndAttempts,
  MessageAttemptSelect,
  MessageSeriesWithAttemptsAndGroup,
  PersonDataForMessage,
  PersonWithContactsAndMessages,
  PersonWithMessageSeriesAndGroup,
  PersonWithWelcomeMessageSeries,
  ReminderMessageSeriesWithAttempts,
  ScriptAction,
  throttlePromises,
  WelcomeMessageSeriesWithAttempts,
} from "~@jii-texting/utils";
import {
  EARLIEST_LSU_MESSAGE_SEND_UTC_HOURS,
  MAX_RETRY_ATTEMPTS,
  PROMISES_BATCH_SIZE,
  TWILIO_MESSAGE_RETENTION_DAYS,
  US_ID_LSU_LEARN_MORE,
  US_ID_LSU_VISIT_LINK,
  US_TX_EARLIEST_MESSAGE_SEND_UTC_HOURS,
  US_TX_LATEST_MESSAGE_SEND_CT_HOURS,
} from "~@jii-texting/utils/common/constants";
import { TwilioAPIClient } from "~twilio-api";

function messageAttemptSortByCreatedTimestampDesc(
  attemptOne: MessageAttemptSelect,
  attemptTwo: MessageAttemptSelect,
) {
  return (
    attemptTwo.createdTimestamp.getTime() -
    attemptOne.createdTimestamp.getTime()
  );
}

/**
 * Maps the external Twilio MessageStatus to an internal MessageAttemptStatus enum
 *
 * @param twilioStatus the Twilio status to get the internal status for
 * @returns the MessageAttemptStatus
 */
export function mapTwilioStatusToInternalStatus(
  twilioStatus: MessageStatus,
): MessageAttemptStatus {
  // Possible statuses listed here: https://help.twilio.com/articles/223134347-What-are-the-Possible-SMS-and-MMS-Message-Statuses-and-What-do-They-Mean-
  switch (twilioStatus) {
    case "accepted":
    case "scheduled":
    case "queued":
    case "sending":
    case "sent":
      return MessageAttemptStatus.IN_PROGRESS;
    case "failed":
    case "undelivered":
      return MessageAttemptStatus.FAILURE;
    case "delivered":
    case "read":
      return MessageAttemptStatus.SUCCESS;
    default:
      // DISCUSS: Newly added so that we persist the status
      console.log(`Received unexpected status: ${twilioStatus}`);
      return MessageAttemptStatus.UNKNOWN;
  }
}

/**
 * Takes in a MessageSeries[] and a Person and returns a list of flattened MessageAttempt objects
 * ordered by descending createdTimestamp across all of the MessageSeries objects associated with the Person's current phone number.
 *
 * @param messageSeries List of MessageSeries with nested MessageAttempts
 * @param jii A person with a phone number associated with the MessageAttempts
 * @returns The MessageAttempt objects with internal ID, twilioMessageSid, status, and date created, ordered by descending createdTimestamp
 */
export function getOrderedMessageAttemptsForCurrentPhoneNumber(
  messageSeries:
    | MessageSeriesWithAttemptsAndGroup
    | ReminderMessageSeriesWithAttempts
    | WelcomeMessageSeriesWithAttempts,
  jii: PersonDataForMessage,
) {
  return messageSeries.messageAttempts
    .filter((a) => a.phoneNumber === jii.phoneNumber)
    .sort(messageAttemptSortByCreatedTimestampDesc);
}

/**
 * Given a TwilioMessageSid, fetches the MessageInstance from Twilio and updates
 * the corresponding MessageAttempt in the DB with the information from Twilio
 * if the latest status does not match the existing status.
 *
 * @param prisma Prisma Client
 * @param twilio Twilio API Client
 * @param existingStatus The current status of the MessageAttempt
 * @param messageAttemptTwilioSid Twilio MessageSid of the message to fetch
 * @returns Latest status of the message
 */
export async function updateMessageAttempt(
  prisma: PrismaClient,
  twilio: TwilioAPIClient,
  existingStatus: MessageAttemptStatus,
  messageAttemptTwilioSid: string,
  messageType: MessageType,
) {
  // Update the given MessageAttempt with the latest data from Twilio
  const twilioMessageInstance: MessageInstance = await twilio.getMessage(
    messageAttemptTwilioSid,
  );

  const latestStatus = mapTwilioStatusToInternalStatus(
    twilioMessageInstance.status,
  );

  if (latestStatus !== existingStatus) {
    if (messageType === MessageType.ELIGIBILITY_TEXT) {
      await prisma.messageAttempt.update({
        where: {
          twilioMessageSid: messageAttemptTwilioSid,
        },
        data: {
          status: latestStatus,
          lastUpdatedTimestamp: new Date(),
          twilioSentTimestamp: twilioMessageInstance.dateSent,
          errorCode: twilioMessageInstance.errorCode,
          error: twilioMessageInstance.errorMessage,
        },
      });
    } else if (messageType === MessageType.REMINDER_TEXT) {
      await prisma.contactReminderMessageAttempt.update({
        where: {
          twilioMessageSid: messageAttemptTwilioSid,
        },
        data: {
          status: latestStatus,
          lastUpdatedTimestamp: new Date(),
          twilioSentTimestamp: twilioMessageInstance.dateSent,
          errorCode: twilioMessageInstance.errorCode,
          error: twilioMessageInstance.errorMessage,
        },
      });
    } else if (messageType === MessageType.INITIAL_TEXT) {
      await prisma.welcomeMessageAttempt.update({
        where: {
          twilioMessageSid: messageAttemptTwilioSid,
        },
        data: {
          status: latestStatus,
          lastUpdatedTimestamp: new Date(),
          twilioSentTimestamp: twilioMessageInstance.dateSent,
          errorCode: twilioMessageInstance.errorCode,
          error: twilioMessageInstance.errorMessage,
        },
      });
    } else {
      throw new Error(
        `Received unexpected message type in updateMessageAttempt: ${messageType}`,
      );
    }
  }

  return latestStatus;
}

/**
 * Returns additional contact information based on the district provided. This
 * is currently specific to Idaho LSU.
 *
 * @param district The district the recipient of a message is assigned to
 * @returns Text to add for additional contact information in the message body
 */
function getAdditionalContactForIdahoLSU(district: string) {
  const districtIdentifier = district.split(" ")[1];
  switch (districtIdentifier) {
    case "1":
      return "or email D1Connect@idoc.idaho.gov";
    case "2":
      return "or contact a specialist at district2Admin@idoc.idaho.gov";
    case "3":
      return "or a specialist at specialistsd3@idoc.idaho.gov or (208) 454-7601";
    case "4":
      return "or a specialist at d4ppspecialists@idoc.idaho.gov or 208-327-7008";
    case "5":
      return "or a specialist at D5general@idoc.idaho.gov or 208-644-7268";
    case "7":
      return "or a specialist at d7.pp.specialist@idoc.idaho.gov or (208) 701-7130";
    default:
      return undefined;
  }
}

/**
 * Returns the message body for a text to send to JII based on the message type
 * and the group name. This is currently specific to Idaho LSU texting work and should
 * be reworked in #7745.
 *
 * @param givenName The first name of the person we're sending a text to
 * @param poName The full name of the person's supervising officer
 * @param district The district the person is assigned to
 * @param groupName The name of the group the person belongs to. Should match the values in the `group` column of the `jii_to_text` BQ product view
 * @returns The full text to send the person
 */
function getIdahoLSUMessageBody(
  { givenName, poName, district }: PersonDataForMessage,
  messageType: MessageType,
  groupName: string,
) {
  const additionalContactSuffix = getAdditionalContactForIdahoLSU(district);
  const contactAddendum =
    additionalContactSuffix !== undefined ? ` ${additionalContactSuffix}` : "";

  const givenNameToUse =
    givenName.charAt(0).toUpperCase() + givenName.slice(1).toLowerCase();

  const poNameToUse = poName
    .toLowerCase()
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

  let body = "";

  if (messageType === MessageType.INITIAL_TEXT) {
    body += `Hi ${givenNameToUse}, we’re reaching out on behalf of the Idaho Department of Correction (IDOC). You’re now subscribed to receive updates about potential opportunities such as the Limited Supervision Unit (LSU), which offers a lower level of supervision.\n\nWe’ll let you know by texting this number if you meet the criteria for specific programs. Receiving this message does not mean you’re already eligible for any opportunity.\n\nIf you have questions, reach out to ${poNameToUse}.`;
  } else {
    // Otherwise, we're sending a message, where messageType=ELIGIBILITY_TEXT
    if (groupName === "FULLY_ELIGIBLE") {
      body += `Hi ${givenNameToUse}, IDOC records show that you have met most of the requirements to be considered for the Limited Supervision Unit (LSU). LSU is a lower level of supervision with monthly online check-ins for those in good standing (for example, no new misdemeanors).\n\nThis message does not mean that you have already been transferred to LSU. To fully qualify, your PO will need to check that:\n1. You have no active no-contact orders.\n2. You have made payments towards your fines/fees at least 3 months in a row (even small payments count).\n\nYou may also be required to provide your PO with a negative urine analysis test.\n\nIf you believe you meet these conditions or have questions, please contact ${poNameToUse}${contactAddendum}; they can confirm your eligibility and help you apply. Approval for LSU is not guaranteed.`;
      body += US_ID_LSU_LEARN_MORE;
    } else if (groupName === "ELIGIBLE_MISSING_FINES_AND_FEES") {
      body += `Hi ${givenNameToUse}, IDOC records show you meet most requirements but have a remaining step to be considered for the Limited Supervision Unit (LSU). If you make fine/fee payments for 3 months in a row (even small payments count), you may qualify.\n\nLSU is a lower level of supervision with monthly online check-ins for those in good standing (for example, no active no-contact orders, and no new misdemeanors). It reduces your monthly supervision fee from $60 to $40. LSU is optional, and this message does not mean you have already been transferred.\n\nYou can reach out to ${poNameToUse}${contactAddendum} to make payments or with questions about LSU. They must verify that you are in compliance with your conditions of supervision. If you are, they can help you apply.`;
      body += US_ID_LSU_LEARN_MORE;
    } else if (groupName === "MISSING_INCOME_VERIFICATION") {
      body += `Hi ${givenNameToUse}, IDOC records show you may soon be eligible to apply for the Limited Supervision Unit (LSU), a lower level of supervision for those meeting all their required conditions. This message does not mean you are already eligible.\n\nLSU is optional but offers benefits like monthly online check-ins and reduced supervision fees ($40 vs. $60/month).\n\nTo qualify, you’ll need to provide your PO with documents like pay-stubs proving you have full-time employment, are a student, or other income sources like a pension.\n\nYou must also have paid towards your fines/fees at least 3 months in a row (even small payments count).\n\nIf interested, contact ${poNameToUse}${contactAddendum}. They must first confirm your eligibility, then can help you apply.`;
      body += US_ID_LSU_VISIT_LINK;
    } else if (groupName === "MISSING_DA") {
      body += `Hi ${givenNameToUse}, IDOC records show you may soon be eligible to apply for the Limited Supervision Unit (LSU), a lower level of supervision for those meeting all their required conditions. This message does not mean you are already eligible.\n\nLSU is optional but offers benefits like monthly online check-ins and reduced supervision fees ($40 instead of $60/month).\n\nTo qualify, you’ll need to provide your PO with a negative urine analysis test.\n\nAdditionally, you must have paid towards your fines/fees at least 3 months in a row (even small payments count).\n\nIf interested, contact ${poNameToUse}${contactAddendum}. They must verify that you are in compliance with your conditions of supervision. If you are, they can help you apply.`;
      body += US_ID_LSU_VISIT_LINK;
    } else if (groupName === "TWO_MISSING_CRITERIA") {
      body += `Hi ${givenNameToUse}, IDOC records show you may soon be eligible to apply for the Limited Supervision Unit (LSU), a lower level of supervision for those meeting all their required conditions.\n\nLSU is optional but offers benefits like monthly online check-ins and reduced supervision fees ($40 instead of $60/month).\n\nTo qualify, you’ll need to provide your PO with:\n1. Documents like pay-stubs proving you have full-time employment, are a student, or other income sources like a pension, and\n2. A negative urine analysis test.\n\nAdditionally, you must have paid towards your fines/fees at least 3 months in a row (even small payments count).\n\nIf interested, contact ${poNameToUse}${contactAddendum}. They must first confirm your eligibility, then can help you apply.`;
      body += US_ID_LSU_VISIT_LINK;
    } else {
      throw new Error(`Received unexpected group name: ${groupName}`);
    }
  }

  body += `\n\nReply STOP to stop receiving these messages at any time. We’re unable to respond to messages sent to this number.`;

  return body;
}

/**
 * Returns the message body for the welcome text to send to JII.
 *
 * @param givenName The first name of the person we're sending a text to
 * @param poName The full name of the person's supervising officer
 * @param i18n The i18next instance
 * @param preferredLanguage The jii's preferred language (en or es)
 * @returns The full text to send the person
 */
function getWelcomeMessageBody(
  {
    givenName,
    poName: assignedOfficerName,
    poPhoneNumber,
    preferredLanguage,
  }: PersonDataForMessage,
  i18n: i18n,
) {
  let body = "";

  const givenNameToUse =
    givenName.charAt(0).toUpperCase() + givenName.slice(1).toLowerCase();

  const assignedPoNameToUse = assignedOfficerName
    .toLowerCase()
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

  const poPhoneNumberAddendum = poPhoneNumber
    ? ` at ${poPhoneNumber.trim()}`
    : "";

  body += i18n.t("welcomeMessage", {
    givenNameToUse,
    assignedPoNameToUse,
    poPhoneNumberAddendum,
    lng: preferredLanguage,
  });

  return body;
}

/**
 * Returns the message body for a text to send to JII about an upcoming scheduled contact.
 * This is currently specific to Texas.
 *
 * @param givenName The first name of the person we're sending a text to
 * @param contactData Data relating to the contact (externalId, locationType, method, datetime, address, contactingPoName, contactingPoPhoneNumber, reminderType)
 * @param i18n The i18next instance
 * @param preferredLanguage The jii's preferred language (en or es)
 * @returns The full text to send the person
 */
function getTexasReminderMessageBody(
  { givenName, preferredLanguage }: PersonDataForMessage,
  contactData: ContactDataForMessage,
  i18n: i18n,
) {
  let body = "";

  const givenNameToUse =
    givenName.charAt(0).toUpperCase() + givenName.slice(1).toLowerCase();

  const {
    method,
    locationType,
    address,
    datetime,
    contactingPoName,
    contactingPoPhoneNumber,
  } = contactData;

  const officerToContact = contactingPoName
    .toLowerCase()
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

  const officerPhoneNumberAddendum = contactingPoPhoneNumber
    ? i18n.t("officerPhoneNumberAddendum", {
        contactingPoPhoneNumber: contactingPoPhoneNumber.trim(),
        lng: preferredLanguage,
      })
    : "";

  let locationStr = address ?? "Unknown";
  let contactType = i18n.t("defaultContactType", {
    locationType: locationType.toLowerCase(),
    lng: preferredLanguage,
  });
  let mustBeAtHomeCall = "";

  if (locationType === "HOME" && method === "IN_PERSON") {
    locationStr = i18n.t("homeLocation", { lng: preferredLanguage });
    contactType = i18n.t("homeContactType", { lng: preferredLanguage });
  } else if (locationType === "HOME" && method === "VIRTUAL") {
    locationStr = i18n.t("homeOrVirtualLocation", { lng: preferredLanguage });
    contactType = i18n.t("homeContactType", { lng: preferredLanguage });
    mustBeAtHomeCall = i18n.t("mustBeAtHomeCall", { lng: preferredLanguage });
  } else if (locationType === "OFFICE" && method === "IN_PERSON") {
    locationStr =
      address || i18n.t("inPersonLocation", { lng: preferredLanguage });
    contactType = i18n.t("officeContactType", { lng: preferredLanguage });
  } else if (locationType === "OFFICE" && method === "VIRTUAL") {
    locationStr = i18n.t("virtualLocation", { lng: preferredLanguage });
    contactType = i18n.t("officeContactType", { lng: preferredLanguage });
  } else if (locationType === "EMPLOYMENT" && method === "IN_PERSON") {
    locationStr = i18n.t("jobLocation", { lng: preferredLanguage });
    contactType = i18n.t("employmentContactType", { lng: preferredLanguage });
  } else if (locationType === "EMPLOYMENT" && method === "VIRTUAL") {
    locationStr = i18n.t("virtualLocation", { lng: preferredLanguage });
    contactType = i18n.t("employmentContactType", { lng: preferredLanguage });
  } else {
    console.log(`Received unexpected contact type: ${locationType}`);
  }

  const dateStr = new Intl.DateTimeFormat("en-US", {
    dateStyle: "short",
    timeZone: "America/Chicago",
  }).format(datetime);
  const timeStr = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "numeric",
    timeZone: "America/Chicago",
    timeZoneName: "short",
  }).format(datetime);

  body += i18n.t("contactMessage", {
    givenNameToUse,
    contactType,
    mustBeAtHomeCall,
    dateStr,
    timeStr,
    locationStr,
    officerToContact,
    officerPhoneNumberAddendum,
    lng: preferredLanguage,
    interpolation: {
      escapeValue: false,
    },
  });

  return body;
}

/**
 * Creates/sends a message via the TwilioAPIClient and persists the message in the DB.
 * If the messageSeriesId is provided, then create a new MessageAttempt object that
 * will be connected to an existing MessageSeries, where id = messageSeriesId. If
 * the messageSeriesId is not provided, then create a new MessageSeries object with
 * a nested MessageAttempt for the given messageType
 *
 * @param messageType The type of message we're sending
 * @param personMetadata Metadata about the person we're sending a text to
 * @param groupName The name of the group the person belongs to. Should match the values in the `group` column of the `jii_to_text` BQ product view
 * @param groupId The id of the Group that the JII belongs to
 * @param workflowExecutionId The ID of the current Workflow Execution that the message is being sent during
 * @param prisma Prisma Client
 * @param twilio Twilio API Client
 * @param messageSeriesId The id of the MessageSeries to connect the new MessageAttempt to
 */
export async function sendText(
  messageType: MessageType,
  personMetadata: PersonDataForMessage,
  groupName: string,
  groupId: string,
  workflowExecutionId: string,
  prisma: PrismaClient,
  twilio: TwilioAPIClient,
  messageSeriesId?: string,
) {
  const { phoneNumber, stableExternalId, pseudonymizedId } = personMetadata;

  try {
    // TODO(#7745): Get the copy from group table or state-level
    const messageBody = getIdahoLSUMessageBody(
      personMetadata,
      messageType,
      groupName,
    );

    // If it's currently earlier than EARLIEST_LSU_MESSAGE_SEND_UTC_HOURS, schedule send the message for later
    const nowUTC = new Date();
    const nowUTCHour = nowUTC.getUTCHours();

    let sendAt: Date | undefined = undefined;

    // TODO(#8153): Revisit desired time when adding a new state, topic, or group
    if (nowUTCHour < EARLIEST_LSU_MESSAGE_SEND_UTC_HOURS) {
      // Change the Date() by setting the UTC hours to the desired UTC hours for Idaho
      nowUTC.setUTCHours(EARLIEST_LSU_MESSAGE_SEND_UTC_HOURS);
      sendAt = nowUTC;
    }

    // Send message via Twilio client
    // TODO(#7574): Schedule send if the job is running at odd hours
    const {
      body,
      status,
      sid,
      dateCreated,
      dateSent,
      errorMessage,
      errorCode,
    } = await twilio.createMessage(messageBody, phoneNumber, sendAt);

    console.log(
      `Created ${messageType} via Twilio client for ${personMetadata.pseudonymizedId}`,
    );

    const messageStatus = mapTwilioStatusToInternalStatus(status);
    // Note: the timezone we get from Twilio doesn't matter because Prisma converts
    // to UTC under the hood on creation of dates
    if (messageSeriesId) {
      // If the messageSeriesId exists, connect this MessageAttempt to the MessageSeries
      await prisma.messageAttempt.create({
        data: {
          twilioMessageSid: sid,
          body: body,
          phoneNumber: phoneNumber,
          status: messageStatus,
          createdTimestamp: dateCreated,
          twilioSentTimestamp: dateSent,
          lastUpdatedTimestamp: dateCreated,
          workflowExecutionId: workflowExecutionId,
          messageSeriesId: messageSeriesId,
          error: errorMessage,
          errorCode: errorCode,
          ...(sendAt === undefined ? {} : { requestedSendTimestamp: sendAt }),
        },
      });
    } else {
      // If no messageSeriesId is provided, then create a new MessageSeries object
      await prisma.messageSeries.create({
        data: {
          messageType: messageType,
          personExternalId: stableExternalId,
          groupId: groupId,
          messageAttempts: {
            create: [
              {
                twilioMessageSid: sid,
                body: body,
                phoneNumber: phoneNumber,
                status: messageStatus,
                createdTimestamp: dateCreated,
                workflowExecutionId: workflowExecutionId,
                twilioSentTimestamp: dateSent,
                lastUpdatedTimestamp: dateCreated,
                error: errorMessage,
                errorCode: errorCode,
                ...(sendAt === undefined
                  ? {}
                  : { requestedSendTimestamp: sendAt }),
              },
            ],
          },
        },
      });
    }

    console.log(
      `Persisted ${messageType} message in DB for ${personMetadata.pseudonymizedId}`,
    );
    return sid;
  } catch (e) {
    console.log(
      `Encountered error in sending ${messageType} to ${personMetadata.pseudonymizedId}`,
    );
    captureException(`Error in sendText for ${pseudonymizedId}: ${e}`);
    return undefined;
  }
}

async function createTwilioMessage(
  twilio: TwilioAPIClient,
  messageBody: string,
  phoneNumber: string,
  earliestSendAtUTCHours?: number,
): Promise<[MessageInstance, Date?]> {
  // If it's currently earlier than earliestSendAtUTCHours, schedule send the message for later
  const nowUTC = new Date();
  const nowUTCHour = nowUTC.getUTCHours();

  let sendAt: Date | undefined = undefined;

  if (earliestSendAtUTCHours && nowUTCHour < earliestSendAtUTCHours) {
    nowUTC.setUTCHours(US_TX_EARLIEST_MESSAGE_SEND_UTC_HOURS);
    sendAt = nowUTC;
  }

  const messageInstance = await twilio.createMessage(
    messageBody,
    phoneNumber,
    sendAt,
  );

  return [messageInstance, sendAt];
}

/**
 * Creates/sends a welcome message via the TwilioAPIClient and persists the message in the
 * WelcomeMessageSeries or WelcomeMessageAttempt tables in the DB.
 * If the messageSeriesId is provided, then create a new WelcomeMessageAttempt object that
 * will be connected to an existing WelcomeMessageSeries, where id = messageSeriesId. If
 * the messageSeriesId is not provided, then create a new WelcomeMessageSeries object with
 * a nested WelcomeMessageAttempt for the given messageType
 *
 * @param personMetadata Metadata about the person we're sending a text to
 * @param workflowExecutionId The ID of the current Workflow Execution that the message is being sent during
 * @param prisma Prisma Client
 * @param twilio Twilio API Client
 * @param i18n The i18next instance
 * @param preferredLanguage The jii's preferred language (en or es)
 * @param messageSeriesId The id of the MessageSeries to connect the new MessageAttempt to
 */
export async function sendWelcomeText(
  personMetadata: PersonDataForMessage,
  workflowExecutionId: string,
  prisma: PrismaClient,
  twilio: TwilioAPIClient,
  i18n: i18n,
  messageSeriesId?: string,
) {
  const { phoneNumber, pseudonymizedId } = personMetadata;

  try {
    const messageBody = getWelcomeMessageBody(personMetadata, i18n);

    const [messageInstance, sendAt] = await createTwilioMessage(
      twilio,
      messageBody,
      phoneNumber,
      US_TX_EARLIEST_MESSAGE_SEND_UTC_HOURS,
    );

    const messageStatus = mapTwilioStatusToInternalStatus(
      messageInstance.status,
    );

    const messageAttemptRecord = {
      twilioMessageSid: messageInstance.sid,
      body: messageInstance.body,
      phoneNumber: phoneNumber,
      status: messageStatus,
      createdTimestamp: messageInstance.dateCreated,
      twilioSentTimestamp: messageInstance.dateSent,
      lastUpdatedTimestamp: messageInstance.dateCreated,
      workflowExecutionId: workflowExecutionId,
      error: messageInstance.errorMessage,
      errorCode: messageInstance.errorCode,
      // The conditional spreading handles the optional 'sendAt' timestamp.
      ...(sendAt === undefined ? {} : { requestedSendTimestamp: sendAt }),
    };

    // Note: the timezone we get from Twilio doesn't matter because Prisma converts
    // to UTC under the hood on creation of dates
    if (messageSeriesId) {
      // If the messageSeriesId exists, connect this MessageAttempt to the MessageSeries
      await prisma.welcomeMessageAttempt.create({
        data: { ...messageAttemptRecord, messageSeriesId: messageSeriesId },
      });
    } else {
      // If no messageSeriesId is provided, then create a new MessageSeries object
      await prisma.welcomeMessageSeries.create({
        data: {
          personExternalId: personMetadata.stableExternalId,
          messageAttempts: {
            create: [messageAttemptRecord],
          },
        },
      });
    }

    console.log(
      `Persisted welcome message in DB for ${personMetadata.pseudonymizedId}`,
    );
    return messageInstance;
  } catch (e) {
    console.log(
      `Encountered error in sending welcome message to ${personMetadata.pseudonymizedId}: ${e}`,
    );
    captureException(`Error in sendText for ${pseudonymizedId}: ${e}`);
    return undefined;
  }
}

/**
 * Creates/sends a welcome message via the TwilioAPIClient and persists the message in the
 * ContactReminderMessageSeries or ContactReminderMessageAttempt tables in the DB.
 * If the messageSeriesId is provided, then create a new ContactReminderMessageAttempt object that
 * will be connected to an existing ContactReminderMessageSeries, where id = messageSeriesId. If
 * the messageSeriesId is not provided, then create a new ContactReminderMessageSeries object with
 * a nested ContactReminderMessageAttempt for the given messageType
 *
 * @param reminderType The type of reminder message we're sending
 * @param personMetadata Metadata about the person we're sending a text to
 * @param workflowExecutionId The ID of the current Workflow Execution that the message is being sent during
 * @param prisma Prisma Client
 * @param twilio Twilio API Client
 * @param contactDataForMessage Metadata about the scheduled contact that the reminder is being sent for
 * @param i18n The i18next instance
 * @param messageSeriesId The id of the MessageSeries to connect the new MessageAttempt to
 */
export async function sendReminderText(
  reminderType: string,
  personMetadata: PersonDataForMessage,
  workflowExecutionId: string,
  prisma: PrismaClient,
  twilio: TwilioAPIClient,
  contactDataForMessage: ContactDataForMessage,
  i18n: i18n,
  messageSeriesId?: string,
) {
  const { phoneNumber, stableExternalId, pseudonymizedId } = personMetadata;

  try {
    const messageBody = getTexasReminderMessageBody(
      personMetadata,
      contactDataForMessage,
      i18n,
    );

    const [messageInstance, sendAt] = await createTwilioMessage(
      twilio,
      messageBody,
      phoneNumber,
      US_TX_EARLIEST_MESSAGE_SEND_UTC_HOURS,
    );

    const messageStatus = mapTwilioStatusToInternalStatus(
      messageInstance.status,
    );

    const messageAttemptRecord = {
      twilioMessageSid: messageInstance.sid,
      body: messageInstance.body,
      phoneNumber: phoneNumber,
      status: messageStatus,
      createdTimestamp: messageInstance.dateCreated,
      twilioSentTimestamp: messageInstance.dateSent,
      lastUpdatedTimestamp: messageInstance.dateCreated,
      workflowExecutionId: workflowExecutionId,
      error: messageInstance.errorMessage,
      errorCode: messageInstance.errorCode,
      // The conditional spreading handles the optional 'sendAt' timestamp.
      ...(sendAt === undefined ? {} : { requestedSendTimestamp: sendAt }),
    };

    // Note: the timezone we get from Twilio doesn't matter because Prisma converts
    // to UTC under the hood on creation of dates
    if (messageSeriesId) {
      // If the messageSeriesId exists, connect this MessageAttempt to the MessageSeries
      await prisma.contactReminderMessageAttempt.create({
        data: {
          ...messageAttemptRecord,
          messageSeriesId: messageSeriesId,
        },
      });
    } else {
      // If no messageSeriesId is provided, then create a new MessageSeries object
      await prisma.contactReminderMessageSeries.create({
        data: {
          reminderType: reminderType,
          contactId: contactDataForMessage.externalId,
          personExternalId: stableExternalId,
          messageAttempts: {
            create: [messageAttemptRecord],
          },
        },
      });
    }

    console.log(
      `Persisted ${reminderType} message in DB for ${personMetadata.pseudonymizedId}`,
    );
    return messageInstance;
  } catch (e) {
    console.log(
      `Encountered error in sending ${reminderType} to ${personMetadata.pseudonymizedId}`,
    );
    captureException(`Error in sendText for ${pseudonymizedId}: ${e}`);
    return undefined;
  }
}

/**
 * Returns True if we have sent the max number of attempts for a MessageSeries
 * and the latest attempt has status=FAILURE, which implies
 * the other MessageAttempts are also failures
 *
 * @param messageSeries A MessageSeries object for a given JII
 * @returns True if all associated MessageAttempts in the series have failed
 */
function allTextAttemptsForSeriesFailed(
  messageSeries: MessageSeriesWithAttemptsAndGroup,
) {
  const messageAttempts = messageSeries.messageAttempts.sort(
    messageAttemptSortByCreatedTimestampDesc,
  );

  // Note, messageAttempts includes attempts with any status (Success, Failure, etc)
  if (
    messageAttempts.length >= MAX_RETRY_ATTEMPTS &&
    messageAttempts[0].status === MessageAttemptStatus.FAILURE
  ) {
    return true;
  }

  return false;
}

/**
 * Returns the action taken given the provided input when the latest message
 * sent is an initial text.
 *
 * @param prisma Prisma client used to query the DB
 * @param twilio Twilio client used to send messages
 * @param workflowExecutionId WorkflowExecution id to associate message attempts with
 * @param personMetadata Information needed when sending a text to a given person
 * @param groupName Name of the person's current group
 * @param groupId Id of the person's current group
 * @param latestMessageAttemptStatus Status of the latest MessageAttempt that was sent to this person
 * @param shouldRetry Whether or not the message should be retried
 * @param dryRun Whether or not to make request to Twilio
 * @param latestMessageSeriesId If provided, the MessageSeries that any new MessageAttempts should be associated with
 * @returns ScriptAction that is taken for this person
 */
async function handleLatestMessageTypeIsInitialText(
  prisma: PrismaClient,
  twilio: TwilioAPIClient,
  workflowExecutionId: string,
  personMetadata: PersonDataForMessage,
  groupName: string,
  groupId: string,
  latestMessageAttemptStatus: MessageAttemptStatus,
  shouldRetry: boolean,
  dryRun = true,
  latestMessageSeriesId?: string,
): Promise<ScriptAction> {
  const { pseudonymizedId } = personMetadata;
  console.log(
    `Processing handleLatestMessageTypeIsInitialText for ${pseudonymizedId}`,
  );
  // If the last message we sent was a sucessfully delivered initial text,
  // then send an eligibility text.
  if (latestMessageAttemptStatus === MessageAttemptStatus.SUCCESS) {
    if (dryRun) {
      console.log(`Skipped sending eligibility message for ${pseudonymizedId}`);
      return ScriptAction.ELIGIBILITY_MESSAGE_SENT;
    }

    const message = await sendText(
      MessageType.ELIGIBILITY_TEXT,
      personMetadata,
      groupName,
      groupId,
      workflowExecutionId,
      prisma,
      twilio,
    );

    console.log(
      `Executed sendText logic for eligibility text to ${pseudonymizedId}`,
    );

    if (message) {
      return ScriptAction.ELIGIBILITY_MESSAGE_SENT;
    } else {
      return ScriptAction.ERROR;
    }
  }

  // Retry the message and add an attempt to the existing series by
  // passing the latestMessageSeriesId to sendText
  if (
    latestMessageAttemptStatus === MessageAttemptStatus.FAILURE &&
    shouldRetry
  ) {
    if (dryRun) {
      console.log(`Skipped resending initial message for ${pseudonymizedId}`);
      return ScriptAction.INITIAL_MESSAGE_SENT;
    }

    const message = await sendText(
      MessageType.INITIAL_TEXT,
      personMetadata,
      groupName,
      groupId,
      workflowExecutionId,
      prisma,
      twilio,
      latestMessageSeriesId,
    );

    console.log(
      `Executed sendText logic for resending initial text to ${pseudonymizedId}`,
    );

    if (message) {
      return ScriptAction.INITIAL_MESSAGE_SENT;
    } else {
      return ScriptAction.ERROR;
    }
  }

  return ScriptAction.NOOP;
}

/**
 * Returns the action taken given the provided input when the latest message
 * sent is an eligibility text.
 *
 * @param prisma Prisma client used to query the DB
 * @param twilio Twilio client used to send messages
 * @param workflowExecutionId WorkflowExecution id to associate message attempts with
 * @param personMetadata Information needed when sending a text to a given person
 * @param currentGroupName Name of the person's current group
 * @param currentGroupId Id of the person's current group
 * @param previousGroupId Id of the group that the person was in when the latest MessageAttempt was sent
 * @param latestMessageAttemptStatus Status of the latest MessageAttempt that was sent to this person
 * @param shouldRetry Whether or not the message should be retried
 * @param dryRun Whether or not to make request to Twilio
 * @param latestMessageSeriesId If provided, the MessageSeries that any new MessageAttempts should be associated with
 * @returns ScriptAction that is taken for this person
 */
async function handleLatestMessageTypeIsEligibilityText(
  prisma: PrismaClient,
  twilio: TwilioAPIClient,
  workflowExecutionId: string,
  personMetadata: PersonDataForMessage,
  currentGroupName: string,
  currentGroupId: string,
  previousGroupId: string,
  latestMessageAttemptStatus: MessageAttemptStatus,
  shouldRetry: boolean,
  daysSinceLastMessageAttempt: number,
  dryRun = true,
  latestMessageSeriesId?: string,
): Promise<ScriptAction> {
  const { pseudonymizedId } = personMetadata;
  console.log(
    `Processing handleLatestMessageTypeIsEligibilityText for ${pseudonymizedId}`,
  );
  // If the latest eligibility text succeeded, but the person's group is different,
  // then send a new eligibility text
  if (
    latestMessageAttemptStatus === MessageAttemptStatus.SUCCESS &&
    (currentGroupId !== previousGroupId || daysSinceLastMessageAttempt >= 90)
  ) {
    if (dryRun) {
      console.log(
        `Skipped sending eligibility message for new group for ${pseudonymizedId}`,
      );
      return ScriptAction.ELIGIBILITY_MESSAGE_SENT;
    }

    const message = await sendText(
      MessageType.ELIGIBILITY_TEXT,
      personMetadata,
      currentGroupName,
      currentGroupId,
      workflowExecutionId,
      prisma,
      twilio,
    );

    console.log(
      `Executed sendText logic for sending eligibility text for new group to ${pseudonymizedId}`,
    );

    if (message) {
      return ScriptAction.ELIGIBILITY_MESSAGE_SENT;
    } else {
      return ScriptAction.ERROR;
    }
  }

  // Retry the message and add an attempt to the existing series by
  // passing the latestMessageSeriesId to sendText
  if (
    latestMessageAttemptStatus === MessageAttemptStatus.FAILURE &&
    shouldRetry
  ) {
    if (dryRun) {
      console.log(`Skipped resending initial message for ${pseudonymizedId}`);
      return ScriptAction.ELIGIBILITY_MESSAGE_SENT;
    }

    const message = await sendText(
      MessageType.ELIGIBILITY_TEXT,
      personMetadata,
      currentGroupName,
      currentGroupId,
      workflowExecutionId,
      prisma,
      twilio,
      latestMessageSeriesId,
    );

    console.log(
      `Executed sendText logic for resending eligibility text to ${pseudonymizedId}`,
    );

    if (message) {
      return ScriptAction.ELIGIBILITY_MESSAGE_SENT;
    } else {
      return ScriptAction.ERROR;
    }
  }

  return ScriptAction.NOOP;
}

/**
 * Returns True if the person has opted-out from receiving messages
 *
 * @param jii The person in question
 * @returns True if the lastOptOutDate is set on the person
 */
function personHasOptedOut(jii: Person) {
  return jii.lastOptOutDate != null;
}
/**
 * Returns the difference in days between dateOne and dateTwo.
 * This will be done like dateOne minus dateTwo, so dateOne < dateTwo, then the result will be negative
 *
 * @param dateOne
 * @param dateTwo
 * @returns number of days between the two dates
 */
function diffInDays(dateOne: Date, dateTwo: Date) {
  return moment(dateOne).diff(moment(dateTwo), "days");
}

/**
 * Process the given JII for the given group to determine what action we need to take
 * for this JII, e.g. send an initial or eligibility text, or neither. If `dryRun=true`,
 * then we should not persist any information to the DB nor make requests to Twilio.
 *
 * @param jii The JII that we want to figure out how to process
 * @param workflowExecutionId The ID of the current Workflow Execution that the message is being sent during
 * @param prisma Prisma Client
 * @param twilio Twilio API Client
 */
export async function processIndividualJiiEligibilityTexts(
  jii: PersonWithMessageSeriesAndGroup,
  workflowExecutionId: string,
  dryRun: boolean,
  prisma: PrismaClient,
  twilio: TwilioAPIClient,
): Promise<ScriptAction> {
  // TODO(#7573): Reevaluate when JII can be in multiple topics
  // Assumes that we only have one topic/group pairing per JII
  const currentGroup = jii.groups[0];
  console.log(
    `Processing ${jii.pseudonymizedId} in ${currentGroup.groupName} where dryRun is ${dryRun}`,
  );

  const personMetadata: PersonDataForMessage = {
    givenName: jii.givenName,
    phoneNumber: jii.phoneNumber,
    stableExternalId: jii.stableExternalId,
    poName: jii.poName,
    poPhoneNumber: jii.poPhoneNumber,
    district: jii.district,
    pseudonymizedId: jii.pseudonymizedId,
    preferredLanguage: jii.preferredLanguage,
  };

  if (personHasOptedOut(jii)) return ScriptAction.SKIPPED;

  // Get the relevant MessageSeries objects for the given group
  // TODO(#7573): Reevaluate when there are multiple topics/state, e.g. do we need to filter by group?
  const messageSeriesList = jii.messageSeries;

  // Get the latest MessageSeries (if it exists) and the latestMessageAttempt of that series
  let latestSeriesForCurrentPhoneNumber;
  if (messageSeriesList) {
    latestSeriesForCurrentPhoneNumber = messageSeriesList
      .map((series) => {
        // Get the latest attempt for each series
        const orderedMessageAttempts =
          getOrderedMessageAttemptsForCurrentPhoneNumber(series, jii);
        const latestMessageAttempt = orderedMessageAttempts[0];

        return { series: series, latestAttemptForSeries: latestMessageAttempt };
      })
      .filter((s) => s.latestAttemptForSeries !== undefined)
      .sort(
        ({ latestAttemptForSeries: a }, { latestAttemptForSeries: b }) =>
          b.createdTimestamp.getTime() - a.createdTimestamp.getTime(),
      )[0];
  }

  // If there are no MessageSeries entries, or there are MessageSeries entries for an old phone number, send an initial text.
  // TODO(#7573): Reevaluate when there are multiple topics/state, e.g. will the topics share an initial text or will there be different ones?
  if (
    !messageSeriesList.length ||
    latestSeriesForCurrentPhoneNumber === undefined
  ) {
    if (dryRun) {
      // Don't send requests to Twilio on a dry run, but omit the action that would've been taken
      console.log(`Skipped sending initial message for ${jii.pseudonymizedId}`);
      return ScriptAction.INITIAL_MESSAGE_SENT;
    }

    // TODO(#7636): Check if topic/group are active
    const message = await sendText(
      MessageType.INITIAL_TEXT,
      personMetadata,
      currentGroup.groupName,
      currentGroup.id,
      workflowExecutionId,
      prisma,
      twilio,
    );

    console.log(
      `Executed sendText logic for sending initial text to ${jii.pseudonymizedId}`,
    );

    if (message) {
      return ScriptAction.INITIAL_MESSAGE_SENT;
    } else {
      return ScriptAction.ERROR;
    }
  }

  const {
    series: latestMessageSeries,
    latestAttemptForSeries: latestMessageAttempt,
  } = latestSeriesForCurrentPhoneNumber;

  const {
    group: { id: latestMessageGroupId },
    messageType: latestMessageType,
  } = latestMessageSeries;

  const daysSinceLatestMessageAttempt = diffInDays(
    new Date(),
    latestMessageAttempt.createdTimestamp,
  );

  if (
    allTextAttemptsForSeriesFailed(latestMessageSeries) ||
    (latestMessageType === MessageType.ELIGIBILITY_TEXT &&
      latestMessageGroupId === currentGroup.id &&
      latestMessageAttempt.status === MessageAttemptStatus.SUCCESS &&
      daysSinceLatestMessageAttempt >= 0 &&
      daysSinceLatestMessageAttempt < 90)
  )
    return ScriptAction.SKIPPED;

  let updatedMessageAttemptStatus: MessageAttemptStatus;
  if (dryRun) {
    updatedMessageAttemptStatus = latestMessageAttempt.status;
  } else {
    try {
      // Update status for the latest message attempt by querying Twilio
      updatedMessageAttemptStatus = await updateMessageAttempt(
        prisma,
        twilio,
        latestMessageAttempt.status,
        latestMessageAttempt.twilioMessageSid,
        MessageType.ELIGIBILITY_TEXT,
      );
    } catch (error) {
      console.log(
        `Encountered error updating latest message status for ${jii.pseudonymizedId}`,
      );
      captureException(
        `Error in sendText for ${jii.pseudonymizedId}: ${error}`,
      );
      return ScriptAction.ERROR;
    }
  }

  const shouldRetry =
    latestMessageSeries.messageAttempts.length < MAX_RETRY_ATTEMPTS;

  if (latestMessageType === MessageType.INITIAL_TEXT) {
    return await handleLatestMessageTypeIsInitialText(
      prisma,
      twilio,
      workflowExecutionId,
      personMetadata,
      currentGroup.groupName,
      currentGroup.id,
      updatedMessageAttemptStatus,
      shouldRetry,
      dryRun,
      latestMessageSeries.id,
    );
  }

  if (latestMessageType === MessageType.ELIGIBILITY_TEXT) {
    return await handleLatestMessageTypeIsEligibilityText(
      prisma,
      twilio,
      workflowExecutionId,
      personMetadata,
      currentGroup.groupName,
      currentGroup.id,
      latestMessageGroupId,
      updatedMessageAttemptStatus,
      shouldRetry,
      daysSinceLatestMessageAttempt,
      dryRun,
      latestMessageSeries.id,
    );
  }

  return ScriptAction.NOOP;
}

export async function processContact(
  jii: PersonDataForMessage,
  contact: ContactWithMessageSeriesAndAttempts,
  personMetadata: PersonDataForMessage,
  workflowExecutionId: string,
  prisma: PrismaClient,
  twilio: TwilioAPIClient,
  dryRun: boolean,
  i18n: i18n,
): Promise<ScriptAction> {
  const contactDataForMessage: ContactDataForMessage = {
    externalId: contact.externalId,
    locationType: contact.locationType,
    address: contact.address,
    datetime: contact.datetime,
    contactingPoName: contact.contactingPoName,
    contactingPoPhoneNumber: contact.contactingPoPhoneNumber,
    reminderType: contact.reminderType,
    method: contact.method,
  };

  if (contact.reminderType === null) {
    captureException(
      `Tried to send reminder message for contact on ${contact.datetime} without reminder type`,
    );
    return ScriptAction.ERROR;
  }

  const reminderMessageSeries = contact.messageSeries.find(
    (series) => series.reminderType === contact.reminderType,
  );

  let orderedMessageAttempts = [];
  let latestMessageAttempt = undefined;
  if (reminderMessageSeries !== undefined) {
    orderedMessageAttempts = getOrderedMessageAttemptsForCurrentPhoneNumber(
      reminderMessageSeries,
      jii,
    );
    latestMessageAttempt = orderedMessageAttempts[0];
  }

  // If we've never sent a reminder message to this person, or we did so with an old phone number,
  // attempt to send a reminder text
  if (
    reminderMessageSeries === undefined ||
    latestMessageAttempt === undefined
  ) {
    if (dryRun) {
      return ScriptAction.REMINDER_TEXT_SENT;
    } else {
      const message = await sendReminderText(
        contact.reminderType,
        personMetadata,
        workflowExecutionId,
        prisma,
        twilio,
        contactDataForMessage,
        i18n,
        reminderMessageSeries ? reminderMessageSeries.id : undefined,
      );

      console.log(
        `Executed sendReminderText logic for sending reminder text to ${jii.pseudonymizedId}`,
      );

      if (message) {
        return ScriptAction.REMINDER_TEXT_SENT;
      } else {
        return ScriptAction.ERROR;
      }
    }
  }

  const updatedMessageAttemptStatus = latestMessageAttempt.status;

  // Retry the message and add an attempt to the existing series by
  // passing the latestMessageSeriesId to sendText
  if (
    updatedMessageAttemptStatus === MessageAttemptStatus.FAILURE &&
    orderedMessageAttempts.length < MAX_RETRY_ATTEMPTS
  ) {
    if (dryRun) {
      console.log(
        `Skipped resending initial message for ${jii.pseudonymizedId}`,
      );
      return ScriptAction.REMINDER_TEXT_SENT;
    }

    const message = await sendReminderText(
      contact.reminderType,
      personMetadata,
      workflowExecutionId,
      prisma,
      twilio,
      contactDataForMessage,
      i18n,
      reminderMessageSeries.id,
    );

    console.log(
      `Executed sendText logic for resending eligibility text to ${jii.pseudonymizedId}`,
    );

    if (message) {
      return ScriptAction.REMINDER_TEXT_SENT;
    } else {
      return ScriptAction.ERROR;
    }
  }

  return ScriptAction.NOOP;
}

export async function processWelcomeText(
  jii: PersonWithWelcomeMessageSeries,
  personMetadata: PersonDataForMessage,
  workflowExecutionId: string,
  dryRun: boolean,
  prisma: PrismaClient,
  twilio: TwilioAPIClient,
  i18n: i18n,
) {
  const initialMessageSeries = jii.welcomeMessageSeries;

  let latestInitialMessageAttempt;
  if (initialMessageSeries !== null) {
    latestInitialMessageAttempt =
      getOrderedMessageAttemptsForCurrentPhoneNumber(
        initialMessageSeries,
        jii,
      )[0];
  }

  // If we've never sent a welcome message to this person, or we did so with an old phone number,
  // attempt to send a welcome text
  if (
    initialMessageSeries === null ||
    latestInitialMessageAttempt === undefined
  ) {
    if (dryRun) {
      // Don't send requests to Twilio on a dry run, but omit the action that would've been taken
      console.log(`Skipped sending initial message for ${jii.pseudonymizedId}`);
      return ScriptAction.INITIAL_MESSAGE_SENT;
    }

    const message = await sendWelcomeText(
      personMetadata,
      workflowExecutionId,
      prisma,
      twilio,
      i18n,
      initialMessageSeries ? initialMessageSeries.id : undefined,
    );

    console.log(
      `Executed sendText logic for sending initial text to ${jii.pseudonymizedId}`,
    );

    if (message) {
      return ScriptAction.INITIAL_MESSAGE_SENT;
    } else {
      return ScriptAction.ERROR;
    }
  }

  if (
    latestInitialMessageAttempt.status === MessageAttemptStatus.SUCCESS &&
    !jii.receivedWelcomeText
  ) {
    await prisma.person.update({
      where: {
        stableExternalId: jii.stableExternalId,
      },
      data: {
        receivedWelcomeText: true,
      },
    });

    return ScriptAction.NOOP;
  }

  if (
    (initialMessageSeries.messageAttempts.filter(
      (a) => a.phoneNumber === jii.phoneNumber,
    ).length >= MAX_RETRY_ATTEMPTS &&
      latestInitialMessageAttempt.status === MessageAttemptStatus.FAILURE) ||
    latestInitialMessageAttempt.status === MessageAttemptStatus.SUCCESS
  ) {
    return ScriptAction.SKIPPED;
  }

  const latestInitialMessageAttemptStatus = latestInitialMessageAttempt.status;

  if (
    latestInitialMessageAttemptStatus === MessageAttemptStatus.IN_PROGRESS ||
    latestInitialMessageAttemptStatus === MessageAttemptStatus.UNKNOWN
  ) {
    return ScriptAction.SKIPPED;
  }

  if (latestInitialMessageAttemptStatus === MessageAttemptStatus.FAILURE) {
    if (dryRun) {
      console.log(
        `Skipped resending initial message for ${jii.pseudonymizedId}`,
      );
      return ScriptAction.INITIAL_MESSAGE_SENT;
    }

    const message = await sendWelcomeText(
      personMetadata,
      workflowExecutionId,
      prisma,
      twilio,
      i18n,
      initialMessageSeries.id,
    );

    console.log(
      `Executed sendText logic for resending initial text to ${jii.pseudonymizedId}`,
    );

    if (message) {
      return ScriptAction.INITIAL_MESSAGE_SENT;
    } else {
      return ScriptAction.ERROR;
    }
  }

  return ScriptAction.NOOP;
}

export async function processIndividualJiiContactReminders(
  jii: PersonWithContactsAndMessages,
  workflowExecutionId: string,
  dryRun: boolean,
  prisma: PrismaClient,
  twilio: TwilioAPIClient,
  i18n: i18n,
): Promise<ScriptAction[]> {
  console.log(
    `Processing ${jii.pseudonymizedId} with ${jii.contacts.length} contacts where dryRun is ${dryRun}`,
  );

  const personMetadata: PersonDataForMessage = {
    givenName: jii.givenName,
    phoneNumber: jii.phoneNumber,
    stableExternalId: jii.stableExternalId,
    poName: jii.poName,
    poPhoneNumber: jii.poPhoneNumber,
    district: jii.district,
    pseudonymizedId: jii.pseudonymizedId,
    preferredLanguage: jii.preferredLanguage,
  };

  if (personHasOptedOut(jii)) return [ScriptAction.SKIPPED];

  // If the hours of the current time in the CT timezone is equal to or after US_TX_LATEST_MESSAGE_SEND_CT_HOURS, skip the processing
  if (
    DateTime.now().setZone("America/Chicago").hour >=
    US_TX_LATEST_MESSAGE_SEND_CT_HOURS
  ) {
    return [ScriptAction.SKIPPED];
  }

  if (!jii.receivedWelcomeText) {
    const result = await processWelcomeText(
      jii,
      personMetadata,
      workflowExecutionId,
      dryRun,
      prisma,
      twilio,
      i18n,
    );

    if (result !== ScriptAction.NOOP) {
      return [result];
    }
  }

  if (jii.contacts.length === 0) return [ScriptAction.SKIPPED];

  const allContactActions = jii.contacts.map(async (contact) => {
    const result = await processContact(
      personMetadata,
      contact,
      personMetadata,
      workflowExecutionId,
      prisma,
      twilio,
      dryRun,
      i18n,
    );

    return result;
  });

  const uniqueActions = new Set(await Promise.all(allContactActions));

  return [...uniqueActions];
}

export async function updateMessageStatuses(
  prisma: PrismaClient,
  twilio: TwilioAPIClient,
) {
  // Twilio no longer has older messages, so fetching them would always fail
  // and drag down the success ratio checked below.
  const oldestFetchableTimestamp = DateTime.now()
    .minus({ days: TWILIO_MESSAGE_RETENTION_DAYS })
    .toJSDate();

  const welcomeMessages = await prisma.welcomeMessageAttempt.findMany({
    where: {
      status: MessageAttemptStatus.IN_PROGRESS,
      createdTimestamp: { gte: oldestFetchableTimestamp },
    },
    select: {
      twilioMessageSid: true,
      status: true,
    },
  });

  const reminderMessages = await prisma.contactReminderMessageAttempt.findMany({
    where: {
      status: MessageAttemptStatus.IN_PROGRESS,
      createdTimestamp: { gte: oldestFetchableTimestamp },
    },
    select: {
      twilioMessageSid: true,
      status: true,
    },
  });

  const allMessagesToUpdate = [
    {
      type: MessageType.INITIAL_TEXT,
      messages: welcomeMessages,
    },
    {
      type: MessageType.REMINDER_TEXT,
      messages: reminderMessages,
    },
  ];

  const numMessagesToUpdate = welcomeMessages.length + reminderMessages.length;
  console.log(
    `Found ${numMessagesToUpdate} messages where status is IN_PROGRESS`,
  );

  let numUpdatedMessages = 0;

  const updatePromiseFns = allMessagesToUpdate.flatMap(({ type, messages }) =>
    messages.map((attempt) => async () => {
      try {
        await updateMessageAttempt(
          prisma,
          twilio,
          attempt.status,
          attempt.twilioMessageSid,
          type,
        );

        numUpdatedMessages++;
      } catch (e) {
        console.log(
          `Error when updating message with twilio id: ${attempt.twilioMessageSid}. ${e}`,
        );
        captureException(`Failed to update the status of message: ${e}`);
      }
    }),
  );

  // TODO(#10425): Rather than batching promises, consider scoping out how to do batched writes
  await throttlePromises(updatePromiseFns, PROMISES_BATCH_SIZE);

  console.log(
    `Updated ${numUpdatedMessages} messages out of ${numMessagesToUpdate} in-progress messages`,
  );

  if (numUpdatedMessages / numMessagesToUpdate < 0.75) {
    captureException(`Less than 75% of messages were successfully updated`);
    throw new Error(
      `Less than 75% of in-progress messages were successfully updated`,
    );
  }
}

export async function auditNumMessagesAttemptedChangeRatio(
  prismaClient: PrismaClient,
  currentWorkflowExecutionId: string,
): Promise<number | null> {
  const currentExecution =
    await prismaClient.workflowExecution.findUniqueOrThrow({
      where: { id: currentWorkflowExecutionId },
      select: {
        workflowExecutionTime: true,
        _count: {
          select: {
            messageAttempts: true,
            welcomeMessageAttempt: true,
            contactReminderMessageAttempts: true,
          },
        },
      },
    });

  const {
    workflowExecutionTime: currentWorkflowExecutionTime,
    _count: currentCounts,
  } = currentExecution;

  const currentNumMessagesAttempted =
    currentCounts.messageAttempts +
    currentCounts.welcomeMessageAttempt +
    currentCounts.contactReminderMessageAttempts;

  console.log(
    `Attempted to send ${currentNumMessagesAttempted} messages in current execution ${currentWorkflowExecutionId}`,
  );

  const precedingExecution = await prismaClient.workflowExecution.findFirst({
    where: {
      workflowExecutionTime: { lt: currentWorkflowExecutionTime },
    },
    orderBy: { workflowExecutionTime: "desc" },
    select: {
      id: true,
      workflowExecutionTime: true,
      _count: {
        select: {
          messageAttempts: true,
          welcomeMessageAttempt: true,
          contactReminderMessageAttempts: true,
        },
      },
    },
    take: 1,
  });

  if (!precedingExecution) {
    return null;
  }

  const { _count: prevCounts } = precedingExecution;

  const precedingExecutionNumMessagesAttempted =
    prevCounts.messageAttempts +
    prevCounts.welcomeMessageAttempt +
    prevCounts.contactReminderMessageAttempts;

  console.log(
    `Attempted to send ${precedingExecutionNumMessagesAttempted} messages in previous execution ${precedingExecution.id} on ${precedingExecution.workflowExecutionTime}`,
  );

  if (precedingExecutionNumMessagesAttempted === 0) {
    return null;
  }

  const changeRatio =
    Math.abs(
      currentNumMessagesAttempted - precedingExecutionNumMessagesAttempted,
    ) / precedingExecutionNumMessagesAttempted;

  if (changeRatio && changeRatio > 0.5) {
    captureException(
      `Percent change of ${changeRatio * 100}% found between current execution ${currentWorkflowExecutionId} and preceding execution ${precedingExecution}`,
    );
  }

  return changeRatio;
}
