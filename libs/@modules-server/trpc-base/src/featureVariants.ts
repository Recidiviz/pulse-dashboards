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

import { createLogger } from "~server-setup-plugin";

import type { FeatureVariantRecord } from "./types";

const logger = createLogger("modules-server.featureVariants");

/**
 * Returns the list of feature variants that are active at the current moment for a given tenant ID.
 */
export function activeFeatureVariants(
  rawFeatureVariants: Record<string, unknown> | undefined,
  tenantId: string,
  now: Date = new Date(),
): FeatureVariantRecord {
  const active: FeatureVariantRecord = {};

  for (const [name, value] of Object.entries(rawFeatureVariants ?? {})) {
    // Some older tooling writes a bare true instead of {}
    if (value === true) {
      active[name] = true;
      continue;
    }

    if (!value || typeof value !== "object" || Array.isArray(value)) continue;

    if (Object.keys(value).length === 0) {
      active[name] = true;
      continue;
    }

    const { activeDate, activeTenants, variant } = value as {
      // The login token is JSON, so this date arrives as a string
      activeDate?: string;
      variant?: string;
      activeTenants?: string[];
    };

    if (variant !== undefined) {
      logger.warning("Feature variant sets the unsupported variant field", {
        featureVariantName: name,
        featureVariantValue: value,
      });
    }

    if (activeDate && new Date(activeDate) > now) continue;

    if (activeTenants && !activeTenants.includes(tenantId)) continue;

    active[name] = true;
  }

  return active;
}
