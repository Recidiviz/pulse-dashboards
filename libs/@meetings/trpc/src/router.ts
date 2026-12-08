// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2024 Recidiviz, Inc.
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

import { router } from "~@meetings/trpc/init";
import { demoMeetingsRouter } from "~@meetings/trpc/routes/admin/demo-meetings/demo-meetings.router";
import { flaggedMeetingsRouter } from "~@meetings/trpc/routes/admin/flagged-meetings/flagged-meetings.router";
import { clientRouter } from "~@meetings/trpc/routes/client/client.router";
import { configRouter } from "~@meetings/trpc/routes/config/config.router";
import { firebaseAuthRouter } from "~@meetings/trpc/routes/firebaseAuth/firebaseAuth.router";
import { impersonationRouter } from "~@meetings/trpc/routes/impersonation/impersonation.router";
import { meetingRouter } from "~@meetings/trpc/routes/meeting/meeting.router";
import { metadataRouter } from "~@meetings/trpc/routes/metadata/metadata.router";
import { micCheckRouter } from "~@meetings/trpc/routes/mic-check/mic-check.router";
import { residentRouter } from "~@meetings/trpc/routes/resident/resident.router";
import { userRouter } from "~@meetings/trpc/routes/user/user.router";

const v1Router = router({
  client: clientRouter,
  config: configRouter,
  demoMeetings: demoMeetingsRouter,
  flaggedMeetings: flaggedMeetingsRouter,
  meeting: meetingRouter,
  metadata: metadataRouter,
  micCheck: micCheckRouter,
  resident: residentRouter,
  impersonation: impersonationRouter,
  user: userRouter,
  firebaseAuth: firebaseAuthRouter,
});

export const appRouter = router({
  v1: v1Router,
});

// export type definition of API
export type AppRouter = typeof appRouter;
