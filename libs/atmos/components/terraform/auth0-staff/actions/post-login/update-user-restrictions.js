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

const Analytics = require("analytics-node");
const Sentry = require("@sentry/node");
const { Storage } = require("@google-cloud/storage");

const {
  classifyDenyReason,
  DenyError,
  fetchUserRestrictions,
  getUserEmail,
  isIdahoThClient,
} = require("actions:recidiviz-action-helpers");

/**
 * Handler that will be called during the execution of a PostLogin flow.
 *
 * Rewrites permission-related app_metadata (stateCode, routes, allowedStates,
 * featureVariants, location fields) on every login from the auth bucket /
 * Admin Panel restrictions. Manual edits to those keys in the Auth0 console
 * are silently overwritten at the user's next login. Set
 * app_metadata.skip_sync_permissions to exempt a user, or fix the source data.
 *
 * @param {Event} event - Details about the user and the context in which they are logging in.
 * @param {PostLoginAPI} api - Interface whose methods can be used to change the behavior of the login.
 */
exports.onExecutePostLogin = async (event, api) => {
  // Skip this action for the Idaho TH app
  if (isIdahoThClient(event)) {
    return;
  }

  const analytics = new Analytics(event.secrets.SEGMENT_WRITE_KEY, {
    flushAt: 1,
  });

  Sentry.init({
    dsn: event.secrets.SENTRY_DSN,
    environment: event.secrets.SENTRY_ENV,
  });

  const credentials = JSON.parse(
    event.secrets.GOOGLE_APPLICATION_CREDENTIALS_JSON,
  );

  const storage = new Storage({
    projectId: event.secrets.RECIDIVIZ_AUTH_BUCKET_PROJECT_ID,
    credentials,
  });

  const userEmail = getUserEmail(event);

  const { app_metadata } = event.user;
  let stateCode = app_metadata.state_code?.toLowerCase();

  /** Set LANTERN state code to CSG */
  if (stateCode === "lantern") {
    stateCode = "csg";
    api.user.setAppMetadata("state_code", stateCode);
  }
  const authorizedDomains = ["recidiviz.org", "csg.org"]; // add authorized domains here
  const emailSplit = userEmail?.split("@") || [];
  const userDomain =
    (userEmail?.length ?? 0) > 1 &&
    emailSplit[emailSplit.length - 1].toLowerCase();

  if (userDomain === "recidiviz-test.org" && userEmail.includes("pentest")) {
    api.user.setAppMetadata("forceWorkflowsDemoData", true);
  }

  const DENY_MESSAGE =
    "There was a problem authorizing your account. Please contact feedback@recidiviz.org.";

  if (app_metadata.skip_sync_permissions) {
    return;
  }

  /** Set stateCode in appMetadata for everyone. */
  api.user.setAppMetadata("stateCode", stateCode);

  if (stateCode === "csg") {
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

    /** Set featureVariants to allow CSG access to insights */
    api.user.setAppMetadata("featureVariants", {
      insightsLeadershipPageAllDistricts: {},
      actionStrategies: {
        activeTenants: ["US_MI"],
      },
    });
    return;
  }

  /**
   * Set allowedStateCodes from Recidiviz users and skip adding
   * restrictions for Recidiviz and CSG users
   */
  if (authorizedDomains.includes(userDomain)) {
    if (userDomain === "recidiviz.org") {
      const recidivizAuthBucketName = event.secrets.RECIDIVIZ_AUTH_BUCKET_NAME;
      const jsonFile = await storage
        .bucket(recidivizAuthBucketName)
        .file(`${userEmail}.json`)
        .download();

      const contents = JSON.parse(jsonFile);
      const allowedStates = (contents.allowedStates ?? []).map((sc) =>
        sc.toUpperCase(),
      );
      const isDemoApp =
        event.client.client_id === event.secrets.DEMO_APP_CLIENT_ID;
      // The demo app shows US_OZ to every Recidiviz user, and the Pathways
      // backend rejects US_OZ requests unless allowedStates includes it.
      if (isDemoApp && !allowedStates.includes("US_OZ")) {
        allowedStates.push("US_OZ");
      }
      if (
        !isDemoApp &&
        (allowedStates.length === 0 ||
          (allowedStates.length === 1 && allowedStates[0] === "US_OZ"))
      ) {
        api.access.deny(
          "No access granted to state data. " +
            "Please contact the security team at security@recidiviz.org to make sure your permissions are up-to-date.",
        );
      } else {
        api.user.setAppMetadata("allowedStates", allowedStates);
      }
    }
    return;
  }

  /**
   * Set user restrictions from Admin Panel backend for all users other than Recidiviz and CSG.
   */
  try {
    const restrictions = await fetchUserRestrictions(userEmail);

    if (!restrictions.allowedApps.staff) {
      throw new DenyError(
        "no_staff_app",
        "User does not have access to the staff app.",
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

    const arrayOfLocations =
      (restrictions.allowedSupervisionLocationIds ?? "") === ""
        ? []
        : restrictions.allowedSupervisionLocationIds.split(",");

    /** Add restrictions to app_metadata */
    api.user.setAppMetadata("allowedSupervisionLocationIds", arrayOfLocations);
    api.user.setAppMetadata(
      "allowedSupervisionLocationLevel",
      restrictions.allowedSupervisionLocationLevel,
    );
    api.user.setAppMetadata("routes", restrictions.routes || null);
    api.user.setAppMetadata("stateCode", stateCode);
    api.user.setAppMetadata("userHash", restrictions.userHash);
    api.user.setAppMetadata("pseudonymizedId", restrictions.pseudonymizedId);
    api.user.setAppMetadata("district", restrictions.district);
    api.user.setAppMetadata("externalId", restrictions.externalId);
    api.user.setAppMetadata("featureVariants", restrictions.featureVariants);

    // TODO #3170 Remove these once UserAppMetadata has been transitioned
    api.user.setAppMetadata(
      "allowed_supervision_location_ids",
      arrayOfLocations,
    );
    api.user.setAppMetadata(
      "allowed_supervision_location_level",
      restrictions.allowedSupervisionLocationLevel,
    );
    api.user.setAppMetadata("user_hash", restrictions.userHash);
  } catch (apiError) {
    const denyReason = classifyDenyReason(apiError);
    Sentry.captureException(apiError, {
      fingerprint: ["auth0-post-login-deny", denyReason],
      tags: {
        clientName: event.client && event.client.name,
        clientId: event.client && event.client.client_id,
        denyReason,
        email_domain: userDomain || undefined,
      },
    });

    const { user } = event;

    // We don't care about feature variants for failed logins
    const appMetadataForTracking = {
      ...user.app_metadata,
    };
    delete appMetadataForTracking["featureVariants"];

    analytics.track({
      userId: user.user_id,
      event: "Failed Login",
      properties: {
        ...appMetadataForTracking,
        email: userEmail,
        email_verified: user.email_verified,
        identities: user.identities,
        last_ip: event.request.ip,
        logins_count: event.stats.logins_count,
        name: user.name,
        nickname: user.nickname,
        picture: user.picture,
        updated_at: user.updated_at,
        user_id: user.user_id,
      },
    });

    await Promise.all([analytics.flush(), Sentry.flush(2000)]);
    api.access.deny(DENY_MESSAGE);
  }
};
