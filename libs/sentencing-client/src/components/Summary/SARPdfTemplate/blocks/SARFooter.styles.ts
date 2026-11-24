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

import { border, color, font, space } from "../tokens";

export const styles = StyleSheet.create({
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    position: "absolute",
    fontSize: font.size.md,
    bottom: 9,
    left: 0,
    right: 0,
    textAlign: "center",
    color: color.text.default,
    borderTopWidth: border.width.regular,
    borderTopColor: color.border.faint,
    paddingTop: space[8],
    paddingLeft: space.pageMargin.x,
    paddingRight: space.pageMargin.x,
  },
  caseText: {
    flex: 1,
    marginRight: space[8],
    // react-pdf only applies textOverflow when maxLines is set.
    maxLines: 1,
    textOverflow: "ellipsis",
    textAlign: "left",
    overflow: "hidden",
    flexWrap: "nowrap",
  },
  // Dynamic (render-callback) nodes don't inherit the Page font during their
  // per-page relayout; without an explicit family this falls back to
  // Helvetica.
  pageNumber: {
    fontFamily: font.family,
    fontSize: font.size.md,
  },
});
