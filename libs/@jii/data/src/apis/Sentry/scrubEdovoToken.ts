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

import { cloneDeepWith } from "lodash-es";

/**
 * Matches the token segment of the Edovo landing page URL (see EdovoLandingPage in
 * ~@jii/paths), wherever it appears: a bare path, a full URL, or inside a longer string.
 * A token is a compact JWE: base64url segments joined by dots. This would still "leak"
 * a fake token if you typed in garbage for testing or something like that, but that's not
 * a security concern.
 */
const EDOVO_TOKEN_IN_PATH = /\/edovo\/[\w.-]+/g;

export const SCRUBBED_EDOVO_PATH = "/edovo/[token]";

export function scrubEdovoToken(value: string): string {
  return value.replace(EDOVO_TOKEN_IN_PATH, SCRUBBED_EDOVO_PATH);
}

/**
 * Returns a copy of a Sentry event or breadcrumb with the Edovo token scrubbed from every
 * string in it. The token can land in many fields (request.url, navigation breadcrumbs'
 * from/to, transaction names, span descriptions, error messages), so this walks all of
 * them rather than listing the ones we know about today.
 */
export function scrubEdovoTokenDeep<T>(value: T): T {
  return cloneDeepWith(value, (node) =>
    typeof node === "string"
      ? scrubEdovoToken(node)
      : // returning undefined here doesn't throw the value away,
        // it tells lodash to perform its own default cloning behavior on this node
        undefined,
  );
}
