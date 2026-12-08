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
  ASSEMBLYAI_API_KEY: z.string().min(1, "ASSEMBLYAI_API_KEY is required"),
  AUDIO_RECORDINGS_BUCKET_NAME: z
    .string()
    .min(1, "AUDIO_RECORDINGS_BUCKET_NAME is required"),
  CLOUD_TASKS_PROJECT: z.string().min(1, "CLOUD_TASKS_PROJECT is required"),
  CLOUD_TASKS_LOCATION: z.string().min(1, "CLOUD_TASKS_LOCATION is required"),
  CLOUD_TASKS_SERVICE_ACCOUNT_EMAIL: z
    .string()
    .min(1, "CLOUD_TASKS_SERVICE_ACCOUNT_EMAIL is required"),
  TRANSCRIPTION_TASK_QUEUE_NAME: z
    .string()
    .min(1, "TRANSCRIPTION_TASK_QUEUE_NAME is required"),
  TRANSCRIPTION_TASK_REQUEST_URL: z
    .string()
    .min(1, "TRANSCRIPTION_TASK_REQUEST_URL is required"),
  NODE_ENV: z.string().min(1, "NODE_ENV is required"),
  DEPLOY_ENV: z.string().min(1, "DEPLOY_ENV is required"),
  RECIDIVIZ_DATA_API_URL: z
    .string()
    .min(1, "RECIDIVIZ_DATA_API_URL is required")
    .default(""),
  GOOGLE_APPLICATION_CREDENTIALS_TARGET_AUDIENCE: z
    .string()
    .min(1, "GOOGLE_APPLICATION_CREDENTIALS_TARGET_AUDIENCE is required")
    .default(""),
  TRANSCRIPTION_DISABLED_STATES: z.string().default(""),
  FIREBASE_BACKEND_PROJECT: z.string().optional(),
  FIREBASE_ADMIN_SERVICE_ACCOUNT_EMAIL: z.string().optional(),
  // Label Studio lives outside this project, behind IAP, and only some
  // environments point at an instance.
  LABEL_STUDIO_URL: z.string().url().optional(),
  LABEL_STUDIO_API_TOKEN: z.string().min(1).optional(),
  LABEL_STUDIO_IAP_AUDIENCE: z.string().min(1).optional(),
  LABEL_STUDIO_PROJECT_ID: z.coerce.number().int().positive().optional(),
  LABEL_STUDIO_LLMAJ_TRIAGE_PROJECT_ID: z.coerce
    .number()
    .int()
    .positive()
    .optional(),
  /** Only set outside GCP; on Cloud Run the IAP token comes from ADC. */
  SA_KEY_FILE: z.string().min(1).optional(),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error(
    "Environment variable validation failed:",
    parsedEnv.error.format(),
  );
  process.exit(1); // Terminate the application
}

export default parsedEnv.data;
