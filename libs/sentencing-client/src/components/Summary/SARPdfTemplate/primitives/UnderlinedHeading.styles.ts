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
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    paddingBottom: space[4],
    marginBottom: space[6],
    borderBottomWidth: border.width.regular,
    borderBottomColor: color.text.default,
  },
  title: {
    // Set explicitly because ContinuedHeading renders this from a render
    // callback, and those nodes don't inherit the Page font.
    fontFamily: font.family,
    fontSize: font.size.md,
    fontWeight: font.weight.bold,
    textTransform: "uppercase",
    letterSpacing: font.letterSpacing.wide,
  },
  meta: {
    fontSize: font.size.base,
    fontWeight: font.weight.medium,
    color: color.text.default,
  },
});
