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

const crypto = require("crypto");
const {
  getUserEmail,
  isIdahoThClient,
} = require("actions:recidiviz-action-helpers");

function generateSegmentId(event) {
  const email = Buffer.from(getUserEmail(event), "utf8");
  return crypto.createHash("sha256").update(email).digest("base64");
}

function generateIntercomId(event) {
  const data = Buffer.from(generateSegmentId(event), "utf8");
  return crypto
    .createHmac("sha256", event.secrets.INTERCOM_APP_KEY)
    .update(data)
    .digest("hex");
}

/**
 * Intercom Messenger Security token. Intercom deprecated Identity Verification
 * — the HMAC user hash that generateIntercomId produces — on 2026-08-21 in
 * favour of a JWT signed with the Messenger API secret. The payload's user_id
 * must match the user_id the client sends to the Messenger, which is the
 * segment ID.
 *
 * Intercom scopes these secrets per platform: a token signed with the Web SDK
 * secret is rejected by the iOS and Android SDKs, and vice versa. So we mint
 * one token per platform and let each client pick the one it needs.
 *
 * Emitted alongside intercomId so each Messenger install can migrate on its own
 * schedule; drop generateIntercomId once none of them read the hash.
 */
function signIntercomJwt(event, secretName) {
  // This action runs on every login to the tenant, so it must never throw: a
  // failure here blocks sign-in to every app, which is far worse than an
  // unverified Messenger session. Clients fall back to intercomId when this
  // returns undefined.
  const secret = event.secrets[secretName];
  if (!secret) return undefined;
  try {
    const jwt = require("jsonwebtoken");
    return jwt.sign({ user_id: generateSegmentId(event) }, secret);
  } catch (e) {
    return undefined;
  }
}

/**
 * Handler that will be called during the execution of a PostLogin flow.
 *
 * @param {Event} event - Details about the user and the context in which they are logging in.
 * @param {PostLoginAPI} api - Interface whose methods can be used to change the behavior of the login.
 */
exports.onExecutePostLogin = async (event, api) => {
  // Skip this action for the Idaho TH app
  if (isIdahoThClient(event)) {
    return;
  }

  const namespace = "https://dashboard.recidiviz.org";

  api.idToken.setCustomClaim(
    `${namespace}/user_metadata`,
    event.user.user_metadata,
  );
  api.idToken.setCustomClaim(`${namespace}/app_metadata`, {
    ...event.user.app_metadata,
    segmentId: generateSegmentId(event),
    intercomId: generateIntercomId(event),
    intercomJwt: signIntercomJwt(event, "INTERCOM_WEB_SDK_SECRET_KEY"),
    intercomJwtIos: signIntercomJwt(event, "INTERCOM_IOS_SECRET_KEY"),
    intercomJwtAndroid: signIntercomJwt(event, "INTERCOM_ANDROID_SECRET_KEY"),
    // TODO #3170 Remove these once UserAppMetadata has been transitioned
    segment_id: generateSegmentId(event),
    intercom_id: generateIntercomId(event),
  });
  api.accessToken.setCustomClaim(
    `${namespace}/app_metadata`,
    event.user.app_metadata,
  );
  api.accessToken.setCustomClaim(
    `${namespace}/registration_date`,
    event.user.created_at,
  );
  api.accessToken.setCustomClaim(
    `${namespace}/email_address`,
    getUserEmail(event),
  );
};
