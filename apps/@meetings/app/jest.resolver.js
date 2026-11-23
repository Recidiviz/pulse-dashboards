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

const nxResolver = require("@nx/jest/plugins/resolver");
const reanimatedResolver = require("react-native-reanimated/jest/resolver");

const appResolver = (request, options) => {
  // Check if we're resolving from the winter directory and request is for runtime
  if (
    options.basedir &&
    options.basedir.includes("expo/src/winter") &&
    request === "./runtime"
  ) {
    // Force resolution to non-native version to avoid runtime.native.ts
    return nxResolver("./runtime.ts", options);
  }

  return nxResolver(request, options);
};

// Reanimated's resolver swaps its native-only internals for the web versions,
// which are the only ones that run under Jest, then falls back to
// options.defaultResolver. That fallback is appResolver, which gets Jest's own
// default back so the nx resolver doesn't call into appResolver again.
module.exports = (request, options) => {
  const jestDefaultResolver = options.defaultResolver;
  return reanimatedResolver(request, {
    ...options,
    defaultResolver: (req, opts) =>
      appResolver(req, { ...opts, defaultResolver: jestDefaultResolver }),
  });
};
