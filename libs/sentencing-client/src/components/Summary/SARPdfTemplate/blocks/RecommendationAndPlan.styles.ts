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

import { border, font, space } from "../tokens";

export const styles = StyleSheet.create({
  homePlan: {
    marginTop: space[6],
    paddingHorizontal: space[16],
    paddingBottom: space[16],
  },
  homePlanFrame: {
    borderWidth: border.width.regular,
    borderRadius: border.radius.sm,
  },
  // This makes sure the title keeps its top padding on a page break, which
  // react-pdf drops from the box.
  homePlanTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    paddingTop: space[16],
  },
  homePlanIcon: { width: 10, height: 10, marginRight: space[6] },
  // fontFamily is explicit because the continued title is drawn by a render
  // callback, which doesn't inherit the page font.
  homePlanTitle: {
    fontFamily: font.family,
    fontSize: font.size.md,
    fontWeight: font.weight.bold,
    marginBottom: space[2],
  },
});
