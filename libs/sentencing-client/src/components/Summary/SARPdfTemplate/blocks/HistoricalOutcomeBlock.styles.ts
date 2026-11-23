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

/** Height of one line of disclaimer text (a `Paragraph`), so the flag can
 * center on the first line. */
const DISCLAIMER_LINE_HEIGHT = font.size.base * font.lineHeight.tight;

export const styles = StyleSheet.create({
  bold: { fontWeight: font.weight.bold },
  keyFinding: { marginTop: space[8] },
  keyFindingHeading: { fontSize: font.size.xl },
  chipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space[4],
    marginTop: space[4],
    marginBottom: space[8],
  },
  chip: { maxWidth: "100%" },
  disclaimerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space[4],
  },
  disclaimerFlag: {
    height: DISCLAIMER_LINE_HEIGHT,
    justifyContent: "center",
  },
  disclaimerText: { flex: 1, marginBottom: 0 },
  footnote: {
    fontSize: font.size.base,
    fontWeight: font.weight.semibold,
    color: color.text.default,
    lineHeight: font.lineHeight.tight,
    marginTop: space[6],
  },
  calculatorText: {
    fontSize: font.size.base,
    marginTop: space[8],
    color: color.text.default,
  },
  calculatorLink: {
    color: color.text.default,
    fontWeight: font.weight.semibold,
  },
});
