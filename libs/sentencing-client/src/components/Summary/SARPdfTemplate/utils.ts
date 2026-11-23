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

export const NA = "—";

/**
 * Props that keep punctuation on the same line as the styled word before it,
 * as in "with ROBBERY convictions, using". Spread them onto a Text:
 * <Text {...keepPunctuationWithWord}>.
 *
 * react-pdf allows a hyphenated line break wherever one text style ends and the
 * next begins without a space, so the comma after a bold phrase can wrap onto
 * its own line. Each such break costs hyphenationPenalty (default 600), and the
 * line breaker never breaks at a penalty of 10000, its "infinity" (getNodes and
 * linebreak in @react-pdf/textkit). Text passes hyphenationPenalty through
 * from its props (getContainer in @react-pdf/layout), but react-pdf's prop
 * types leave it out, so this is typed as object: a typed literal would fail
 * the Text prop check.
 */
export const keepPunctuationWithWord: object = { hyphenationPenalty: 10000 };

export const valueOrDash = (x: unknown): string =>
  x === null || x === undefined || x === "" ? NA : String(x);

// Tri-state boolean → human label. Null/undefined renders as em-dash.
export const yesNoOrDash = (b: boolean | null | undefined): string => {
  if (b == null) return NA;
  return b ? "Yes" : "No";
};
