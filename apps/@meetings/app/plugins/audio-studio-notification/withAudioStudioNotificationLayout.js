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

const fs = require("fs");
const path = require("path");
const { withDangerousMod } = require("expo/config-plugins");

const LAYOUT_FILE = "notification_recording.xml";

/**
 * Replaces @siteed/audio-studio's Android recording notification layout with
 * the one in this folder.
 *
 * This works by the fact that `withDangerousMod` lets us hook directly into the generated
 * /android folder, where we then copy our custom `notification_recording.xml` layout in as
 * a stand-in for "audio-studio"'s version of the same notification, to fix a bug with
 * the library's android recording notification not displaying right.
 */
module.exports = function withAudioStudioNotificationLayout(config) {
  return withDangerousMod(config, [
    "android",
    async (modConfig) => {
      const layoutDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        "app/src/main/res/layout",
      );
      await fs.promises.mkdir(layoutDir, { recursive: true });
      await fs.promises.copyFile(
        path.join(__dirname, LAYOUT_FILE),
        path.join(layoutDir, LAYOUT_FILE),
      );
      return modConfig;
    },
  ]);
};
