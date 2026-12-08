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

import { AssemblyAI } from "assemblyai";

import env from "~@meetings/trpc/env";
import { auth0Procedure, router } from "~@meetings/trpc/init";
import { createStreamingTokenOutputSchema } from "~@meetings/trpc/routes/mic-check/mic-check.schema";

// How long the client has to open the streaming socket with a fresh token.
const STREAMING_TOKEN_TTL_SECONDS = 60;
// Caps how long one mic check can stream, so a tab left open doesn't run up
// AssemblyAI usage.
const STREAMING_MAX_SESSION_SECONDS = 10 * 60;

function getAssemblyAIClient() {
  return new AssemblyAI({ apiKey: env.ASSEMBLYAI_API_KEY });
}

/**
 * Endpoints for the Microphone Test screen's live transcript, which lets staff
 * confirm their microphone is picking up speech. Nothing here is stored: the
 * app streams audio straight to AssemblyAI with a short-lived token.
 */
export const micCheckRouter = router({
  createStreamingToken: auth0Procedure
    .output(createStreamingTokenOutputSchema)
    .mutation(async () => {
      const token = await getAssemblyAIClient().streaming.createTemporaryToken({
        expires_in_seconds: STREAMING_TOKEN_TTL_SECONDS,
        max_session_duration_seconds: STREAMING_MAX_SESSION_SECONDS,
      });
      return { token };
    }),
});
