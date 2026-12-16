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

import { StyleSheet } from "@react-pdf/renderer";

import { color, font, space } from "../tokens";

export const styles = StyleSheet.create({
  tileRow: {
    flexDirection: "row",
    gap: space[8],
    marginTop: space[6],
  },
  tile: {
    flex: 1,
    backgroundColor: color.surface.section,
    paddingVertical: space[8],
    paddingHorizontal: space[10],
  },
  /** Empty space after a short last row's tiles; see DOCTileRow. */
  tilePad: {
    flex: 1,
  },
  tileTitle: {
    fontSize: font.size.md,
    fontWeight: font.weight.bold,
    marginBottom: space[6],
  },
  tileEntry: {
    marginBottom: space[6],
    fontSize: font.size.base,
  },
  tileOverflow: {
    fontSize: font.size.base,
    fontStyle: "italic",
  },
  verificationNote: {
    fontSize: font.size.base,
    marginTop: space[2],
  },
});
