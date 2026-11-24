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

import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma",
  datasource: {
    // Read env vars directly, since env() from prisma/config throws when unset
    // and prisma generate runs without one. The deploy's migrate script sets
    // DATABASE_URL per state; local development falls back to Arizona's.
    url:
      process.env["DATABASE_URL"] ??
      process.env["TIME_CALCULATION__US_AZ_DATABASE_URL"],
  },
});
