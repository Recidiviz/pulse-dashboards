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

const BAR_HEIGHT = 20;
const CAP_WIDTH = 1.5;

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
  average: {
    fontSize: font.size.lg,
    fontWeight: font.weight.bold,
    marginTop: space[10],
    marginBottom: space[16],
  },
  averageValue: { fontWeight: font.weight.medium },
  endpointRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: space[2],
    marginBottom: space[2],
  },
  endpointLabel: { fontSize: font.size.base, color: color.text.muted },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    height: BAR_HEIGHT,
  },
  barFill: {
    height: BAR_HEIGHT,
    backgroundColor: color.bar.fillFaint,
    borderColor: color.text.default,
    borderLeftWidth: CAP_WIDTH,
    borderRightWidth: CAP_WIDTH,
  },
  barRemainder: {
    flex: 1,
    height: BAR_HEIGHT,
    justifyContent: "center",
  },
  barDash: {
    width: "100%",
    borderTopWidth: border.width.regular,
    borderTopColor: color.text.muted,
    borderStyle: "dashed",
  },
  barEndCap: {
    width: CAP_WIDTH,
    height: BAR_HEIGHT,
    backgroundColor: color.text.default,
  },
  barLabels: { flexDirection: "row", marginTop: space[4] },
  filledLabel: {
    fontSize: font.size.base,
    fontWeight: font.weight.bold,
    color: color.text.default,
    textAlign: "right",
  },
  totalLabel: {
    fontSize: font.size.base,
    color: color.text.muted,
    textAlign: "right",
  },
});
