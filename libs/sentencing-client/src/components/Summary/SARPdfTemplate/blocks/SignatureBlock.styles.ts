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
  column: { flex: 1 },
  signatureLine: {
    height: 20,
    paddingBottom: space[2],
    borderBottomWidth: border.width.thin,
    borderBottomColor: color.text.default,
  },
  signedLine: {
    justifyContent: "flex-end",
    marginBottom: space[4],
  },
  signedText: {
    fontSize: font.size.md,
    lineHeight: font.lineHeight.normal,
  },
  defaultTitle: {
    fontSize: font.size.md,
    fontWeight: font.weight.bold,
    marginTop: space[4],
    marginBottom: space[10],
  },
  submitted: {
    fontSize: font.size.xl,
    fontWeight: font.weight.medium,
  },
  signatories: {
    flexDirection: "row",
    gap: space[24],
    marginTop: space[10],
  },
  dateCreated: {
    marginTop: space[4],
    fontSize: font.size.md,
    fontWeight: font.weight.bold,
  },
});
