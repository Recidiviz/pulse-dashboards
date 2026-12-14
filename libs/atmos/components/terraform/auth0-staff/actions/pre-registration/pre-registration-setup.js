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

const Sentry = require("@sentry/node");
const { Storage } = require("@google-cloud/storage");

const {
  classifyDenyReason,
  DenyError,
  fetchUserRestrictions,
  getUserEmail,
  isIdahoThClient,
} = require("actions:recidiviz-action-helpers");

const IDAHO_TH_PASSWORDLESS_CONNECTION = "email";

/**
 * Handler that will be called during the execution of a PreUserRegistration flow.
 *
 * @param {Event} event - Details about the context and user that is attempting to register.
 * @param {PreUserRegistrationAPI} api - Interface whose methods can be used to change the behavior of the signup.
 */
exports.onExecutePreUserRegistration = async (event, api) => {
  // Providers on the Idaho TH app are gated by
  // idaho-th-deny-unprovisioned-provider. Auth0 runs every action in the
  // trigger, so skip staff roster / domain logic for that passwordless path
  // only — Idaho TH staff registrations should still run through this action.
  const connectionName = (event.connection?.name || "").trim();
  if (
    isIdahoThClient(event) &&
    connectionName === IDAHO_TH_PASSWORDLESS_CONNECTION
  ) {
    return;
  }

  // Init before any branch below reports to Sentry, or captures are dropped on
  // an unbound hub.
  Sentry.init({
    dsn: event.secrets.SENTRY_DSN,
    environment: event.secrets.SENTRY_ENV,
  });

  /**
   * This hook allows custom code to prevent creation of a user in the
   * database or to add custom app_metadata or user_metadata to a
   * newly created user.
   *
   * This hook will do three things:
   * 1. Add permissions for csg and recidiviz users
   * 2. Fetch permissions fom the backend for state users
   * 3. Ensure the registering user's domain is allowed for the returned state
   *
   */

  const allowedDomainsForState = {
    US_AR: ["arkansas.gov", "doc.arkansas.gov"],
    US_AZ: ["azadc.gov", "corecivic.com", "geogroup.com"],
    US_CA: ["cdcr.ca.gov"],
    US_CO: ["doc.state.co.us", "state.co.us", "coag.gov"],
    US_IA: ["iowa.gov"],
    US_ID: ["idoc.idaho.gov", "copp.idaho.gov"],
    US_MI: ["michigan.gov"],
    US_MO: ["doc.mo.gov"],
    US_NC: ["ncdps.gov", "dac.nc.gov"],
    US_ND: ["nd.gov"],
    US_NY: ["doccs.ny.gov"],
    US_NE: ["nebraska.gov"],
    US_NV: ["doc.nv.gov"],
    US_OR: ["doc.oregon.gov", "clackamas.us", "deschutes.org"],
    US_PA: ["pa.gov"],
    US_TN: ["tn.gov", "corecivic.com"],
    US_TX: ["tdcj.texas.gov"],
    US_UT: ["utah.gov"],
  };

  const credentials = JSON.parse(
    event.secrets.GOOGLE_APPLICATION_CREDENTIALS_JSON,
  );

  const storage = new Storage({
    projectId: event.secrets.RECIDIVIZ_AUTH_BUCKET_PROJECT_ID,
    credentials,
  });

  const clientMessage =
    "There was a problem registering your account. Please contact feedback@recidiviz.org.";

  /** Extract domain for registration **/
  const userEmail = getUserEmail(event);
  const emailSplit = (userEmail && userEmail.split("@")) ?? [""];
  const userDomain = emailSplit[emailSplit.length - 1].toLowerCase();

  /** 1. Special-case Recidiviz and CSG users **/
  // Set state_code for CSG users
  if (userDomain === "csg.org") {
    api.user.setAppMetadata("stateCode", "CSG");
    // TODO #3170 Remove this once UserAppMetadata has been transitioned
    api.user.setAppMetadata("state_code", "CSG");
    /** Set route permissions */
    api.user.setAppMetadata("routes", {
      system_libertyToPrison: true,
      system_prison: true,
      system_prisonToSupervision: true,
      system_supervision: true,
      system_supervisionToLiberty: true,
      system_supervisionToPrison: true,
      insights: true,
      "insights_supervision_supervisors-list": true,
      lantern: true,
    });
    api.user.setAppMetadata("featureVariants", {
      insightsLeadershipPageAllDistricts: {},
      actionStrategies: {
        activeTenants: ["US_MI"],
      },
    });
    return;
  }

  // Set state_code for Recidiviz users
  if (
    userDomain === "recidiviz.org" &&
    !event.user?.app_metadata?.recidiviz_tester
  ) {
    /** Get Recidiviz user's allowed states */
    const recidivizAuthBucketName = event.secrets.RECIDIVIZ_AUTH_BUCKET_NAME;
    const jsonFile = await storage
      .bucket(recidivizAuthBucketName)
      .file(`${userEmail}.json`)
      .download();

    const contents = JSON.parse(jsonFile);
    const allowedStates = (contents.allowedStates ?? []).map((sc) =>
      sc.toUpperCase(),
    );
    api.user.setAppMetadata("allowedStates", allowedStates);
    api.user.setAppMetadata("stateCode", "recidiviz");
    // TODO #3170 Remove this once UserAppMetadata has been transitioned
    api.user.setAppMetadata("state_code", "recidiviz");
    return;
  }

  /** 2. All other users, request metadata and permissions from the auth
   * endpoint and update app metadata **/
  try {
    const restrictions = await fetchUserRestrictions(userEmail);

    if (!restrictions.allowedApps.staff) {
      throw new DenyError(
        "no_staff_app",
        `Email ${userEmail} is not allowed to register for the staff app.`,
      );
    }

    // If a user has no routes but is in our roster, treat them as if they weren't in the roster at
    // all. This can happen when a state is on roster sync and a user exists in the synced roster,
    // but the data doesn't show them as being supervision line staff or a supervision supervisor.
    // In that case, they will have a role of "unknown" and no permissions.
    const hasNoPermissions =
      !restrictions.routes || Object.keys(restrictions.routes).length === 0;

    if (hasNoPermissions) {
      throw new DenyError("no_permissions", "User has no permissions");
    }

    const { stateCode } = restrictions;

    /** 3. Ensure that the returned state is allowed for the given domain.
     * Prevent registration if not. **/
    if (
      userDomain !== "recidiviz-test.org" &&
      !allowedDomainsForState[stateCode].includes(userDomain)
    ) {
      throw new DenyError(
        "domain_mismatch",
        `Email ${userEmail} not allowed to register for state ${stateCode}`,
      );
    }

    api.user.setAppMetadata("stateCode", restrictions.stateCode);
    // TODO #3170 Remove this once UserAppMetadata has been transitioned
    api.user.setAppMetadata("state_code", restrictions.stateCode);
    api.user.setAppMetadata(
      "allowedSupervisionLocationIds",
      !restrictions.allowedSupervisionLocationIds
        ? []
        : restrictions.allowedSupervisionLocationIds.split(","),
    );
    api.user.setAppMetadata(
      "allowedSupervisionLocationLevel",
      restrictions.allowedSupervisionLocationLevel,
    );
    api.user.setAppMetadata("routes", restrictions.routes || null);
    api.user.setAppMetadata("userHash", restrictions.userHash);
    api.user.setAppMetadata("district", restrictions.district);
    api.user.setAppMetadata("externalId", restrictions.externalId);
    api.user.setAppMetadata("pseudonymizedId", restrictions.pseudonymizedId);
    api.user.setAppMetadata("featureVariants", restrictions.featureVariants);

    // TODO #3170 Remove these once UserAppMetadata has been transitioned
    api.user.setAppMetadata("user_hash", restrictions.userHash);
    api.user.setAppMetadata(
      "allowed_supervision_location_ids",
      !restrictions.allowedSupervisionLocationIds
        ? []
        : restrictions.allowedSupervisionLocationIds.split(","),
    );
    api.user.setAppMetadata(
      "allowed_supervision_location_level",
      restrictions.allowedSupervisionLocationLevel,
    );

    return;
  } catch (apiError) {
    Sentry.captureMessage(
      `Error while registering new user for email ${userEmail}.`,
    );
    const denyReason = classifyDenyReason(apiError);
    Sentry.captureException(apiError, {
      fingerprint: ["auth0-pre-registration", denyReason],
      tags: {
        clientName: event.client && event.client.name,
        clientId: event.client && event.client.client_id,
        denyReason,
        email_domain: userDomain || undefined,
      },
    });
    api.access.deny(apiError.message, clientMessage);
    return;
  }
};
