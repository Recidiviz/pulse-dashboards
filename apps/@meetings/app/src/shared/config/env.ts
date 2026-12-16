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

import { z } from "zod";

const envSchema = z.object({
  EXPO_PUBLIC_AUTH0_AUDIENCE: z
    .string()
    .min(1, "EXPO_PUBLIC_AUTH0_AUDIENCE is required"),
  EXPO_PUBLIC_AUTH0_CLIENT_ID: z
    .string()
    .min(1, "EXPO_PUBLIC_AUTH0_CLIENT_ID is required"),
  EXPO_PUBLIC_AUTH0_DOMAIN: z
    .string()
    .min(1, "EXPO_PUBLIC_AUTH0_DOMAIN is required"),
  EXPO_PUBLIC_LOCAL_MODE: z.coerce.boolean().default(false),
  EXPO_PUBLIC_SENTRY_DSN: z
    .string()
    .min(1, "EXPO_PUBLIC_SENTRY_DSN is required"),
  EXPO_PUBLIC_SENTRY_WEB_DSN: z
    .string()
    .min(1, "EXPO_PUBLIC_SENTRY_WEB_DSN is required"),
  EXPO_PUBLIC_SENTRY_ENV: z.string().default("development"),
  EXPO_PUBLIC_SENTRY_RELEASE: z.string().optional(),
  EXPO_PUBLIC_SERVER_URL: z.string().default("http://localhost:3002"),
  EXPO_PUBLIC_JII_API_URL: z.string().default("http://localhost:4210/api/trpc"),
  EXPO_PUBLIC_FIREBASE_PROJECT_ID: z.string().optional(),
  EXPO_PUBLIC_FIREBASE_API_KEY: z.string().optional(),
  EXPO_PUBLIC_DEPLOY_ENV: z.string().default("development"),
  EXPO_PUBLIC_TRANSCRIPTION_ENABLED_STATES: z.string().default(""),
  EXPO_PUBLIC_INTERCOM_APP_ID: z.string().optional(),
  EXPO_PUBLIC_INTERCOM_IOS_API_KEY: z.string().optional(),
  EXPO_PUBLIC_INTERCOM_ANDROID_API_KEY: z.string().optional(),
  // Case triage (the Recidiviz dashboard API) base URL and Auth0 audience, for
  // OMS writeback. Builds without them cannot write notes to an OMS.
  EXPO_PUBLIC_CASE_TRIAGE_API_URL: z.string().optional(),
  EXPO_PUBLIC_CASE_TRIAGE_AUDIENCE: z.string().optional(),
});

const envObj = {
  EXPO_PUBLIC_AUTH0_AUDIENCE: process.env["EXPO_PUBLIC_AUTH0_AUDIENCE"],
  EXPO_PUBLIC_AUTH0_CLIENT_ID: process.env["EXPO_PUBLIC_AUTH0_CLIENT_ID"],
  EXPO_PUBLIC_AUTH0_DOMAIN: process.env["EXPO_PUBLIC_AUTH0_DOMAIN"],
  EXPO_PUBLIC_LOCAL_MODE: process.env["EXPO_PUBLIC_LOCAL_MODE"],
  EXPO_PUBLIC_SENTRY_DSN: process.env["EXPO_PUBLIC_SENTRY_DSN"],
  EXPO_PUBLIC_SENTRY_WEB_DSN: process.env["EXPO_PUBLIC_SENTRY_WEB_DSN"],
  EXPO_PUBLIC_SENTRY_ENV: process.env["EXPO_PUBLIC_SENTRY_ENV"],
  EXPO_PUBLIC_SENTRY_RELEASE: process.env["EXPO_PUBLIC_SENTRY_RELEASE"],
  EXPO_PUBLIC_SERVER_URL: process.env["EXPO_PUBLIC_SERVER_URL"],
  EXPO_PUBLIC_JII_API_URL: process.env["EXPO_PUBLIC_JII_API_URL"],
  EXPO_PUBLIC_FIREBASE_PROJECT_ID:
    process.env["EXPO_PUBLIC_FIREBASE_PROJECT_ID"],
  EXPO_PUBLIC_FIREBASE_API_KEY: process.env["EXPO_PUBLIC_FIREBASE_API_KEY"],
  EXPO_PUBLIC_DEPLOY_ENV: process.env["EXPO_PUBLIC_DEPLOY_ENV"],
  EXPO_PUBLIC_TRANSCRIPTION_ENABLED_STATES:
    process.env["EXPO_PUBLIC_TRANSCRIPTION_ENABLED_STATES"],
  EXPO_PUBLIC_INTERCOM_APP_ID: process.env["EXPO_PUBLIC_INTERCOM_APP_ID"],
  EXPO_PUBLIC_INTERCOM_IOS_API_KEY:
    process.env["EXPO_PUBLIC_INTERCOM_IOS_API_KEY"],
  EXPO_PUBLIC_INTERCOM_ANDROID_API_KEY:
    process.env["EXPO_PUBLIC_INTERCOM_ANDROID_API_KEY"],
  EXPO_PUBLIC_CASE_TRIAGE_API_URL:
    process.env["EXPO_PUBLIC_CASE_TRIAGE_API_URL"],
  EXPO_PUBLIC_CASE_TRIAGE_AUDIENCE:
    process.env["EXPO_PUBLIC_CASE_TRIAGE_AUDIENCE"],
};

export const env = envSchema.parse(envObj);
