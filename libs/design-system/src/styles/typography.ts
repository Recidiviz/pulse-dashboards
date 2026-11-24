// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

import { css, CSSProp } from "styled-components";

const SANS = '"Public Sans", sans-serif';
const SERIF = '"Libre Baskerville", serif';

const LEVEL_STYLES = {
  Sans12: { font: `500 0.75rem/1.2 ${SANS}`, letterSpacing: "-0.01em" },
  Sans14: { font: `500 0.875rem/1.2 ${SANS}`, letterSpacing: "-0.01em" },
  Sans16: { font: `500 1rem/1.2 ${SANS}`, letterSpacing: "-0.01em" },
  Sans18: { font: `500 1.125rem/1.2 ${SANS}`, letterSpacing: "-0.02em" },
  Sans24: { font: `400 1.5rem/1.2 ${SANS}`, letterSpacing: "-0.02em" },
  Serif24: { font: `400 1.5rem/1.2 ${SERIF}`, letterSpacing: "-0.03em" },
  Serif34: { font: `400 2.125rem/1.2 ${SERIF}`, letterSpacing: "-0.04em" },
  Header24: { font: `400 1.5rem/2rem ${SERIF}`, letterSpacing: "-0.04em" },
  Header34: { font: `400 2.125rem/3rem ${SERIF}`, letterSpacing: "-0.04em" },
  Header56: { font: `400 3.5rem/4.5rem ${SERIF}`, letterSpacing: "-0.04em" },
  Header88: { font: `400 5.5rem/6.5rem ${SERIF}`, letterSpacing: "-0.04em" },
  Body12: { font: `500 0.75rem/1.5 ${SANS}`, letterSpacing: "0" },
  Body14: { font: `500 0.875rem/1.5 ${SANS}`, letterSpacing: "0" },
  Body16: { font: `500 1rem/1.7 ${SANS}`, letterSpacing: "0" },
  Body19: { font: `500 1.1875rem/1.7 ${SANS}`, letterSpacing: "0" },
  Body24: { font: `400 1.5rem/1.6 ${SANS}`, letterSpacing: "0" },
  Body32: { font: `400 2rem/1.5 ${SANS}`, letterSpacing: "-0.02em" },
  Body40: { font: `400 2.5rem/1.5 ${SANS}`, letterSpacing: "-0.02em" },
  Body48: { font: `400 3rem/1.4 ${SANS}`, letterSpacing: "-0.02em" },
} as const;

export const TYPOGRAPHY_LEVELS = [
  "Sans12",
  "Sans14",
  "Sans16",
  "Sans18",
  "Sans24",
  "Serif24",
  "Serif34",
  "Header24",
  "Header34",
  "Header56",
  "Header88",
  "Body12",
  "Body14",
  "Body16",
  "Body19",
  "Body24",
  "Body32",
  "Body40",
  "Body48",
] as const satisfies ReadonlyArray<keyof typeof LEVEL_STYLES>;
type TypographyLevel = (typeof TYPOGRAPHY_LEVELS)[number];

export type TypographyStyles = Record<TypographyLevel, CSSProp>;

const PARAGRAPH_SPACING_HEADER = "0.5em";
const PARAGRAPH_SPACING_BODY = "1em";
const LINK_COLOR_BODY = "rgb(0, 108, 103)";
const LIST_STYLE_BODY = "outside";
const LIST_PADDING_BODY = "1.2em";
const LIST_ITEM_SPACING_BODY = "0.5em";

export const typography: TypographyStyles = TYPOGRAPHY_LEVELS.reduce(
  (accumulatedStyles, level) => {
    let additionalStyles = css``;

    if (level.startsWith("Body")) {
      additionalStyles = css`
        margin-bottom: ${PARAGRAPH_SPACING_BODY};

        p {
          margin-bottom: ${PARAGRAPH_SPACING_BODY};
        }

        a {
          color: ${LINK_COLOR_BODY};
          text-decoration: underline;
        }

        ul {
          list-style: ${LIST_STYLE_BODY};
          margin-top: ${PARAGRAPH_SPACING_BODY};
          padding-left: ${LIST_PADDING_BODY};
        }

        li {
          margin: ${LIST_ITEM_SPACING_BODY} 0;
        }

        strong {
          font-weight: 700;
        }
      `;
    }

    if (level.startsWith("Header")) {
      additionalStyles = css`
        margin-bottom: ${PARAGRAPH_SPACING_HEADER};

        a {
          color: ${LINK_COLOR_BODY};
          text-decoration: underline;
        }
      `;
    }

    return {
      ...accumulatedStyles,
      [level]: css`
        font: ${LEVEL_STYLES[level].font};
        letter-spacing: ${LEVEL_STYLES[level].letterSpacing};
        ${additionalStyles}
      `,
    };
  },
  {} as TypographyStyles,
);
