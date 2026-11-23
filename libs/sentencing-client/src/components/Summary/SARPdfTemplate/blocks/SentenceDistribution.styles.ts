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
  card: {
    flexDirection: "row",
    gap: space[16],
    marginTop: space[10],
    backgroundColor: color.surface.section,
    borderWidth: border.width.hairline,
    borderColor: color.rule,
    borderRadius: border.radius.md,
  },
  descriptionColumn: { flex: 0.8, padding: space[10] },
  title: {
    fontSize: font.size.xxl,
    fontWeight: font.weight.bold,
    marginBottom: space[20],
  },
  description: {
    fontSize: font.size.chartText,
    lineHeight: font.lineHeight.normal,
    color: color.text.default,
  },
  chartColumn: {
    flex: 2,
    justifyContent: "center",
    backgroundColor: color.surface.card,
    padding: space[10],
  },
  recordsChip: { position: "absolute", top: 0, right: 0 },
  chartRow: { flexDirection: "row", alignItems: "center", gap: space[10] },
  legend: { flex: 1 },
  legendRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: space[4],
  },
  legendGlyph: { width: 11, height: 11, marginRight: space[6] },
  legendLabel: { flex: 1, fontSize: font.size.chartText },
  legendValue: {
    fontSize: font.size.chartText,
    fontWeight: font.weight.bold,
  },
});
