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

import { View } from "@react-pdf/renderer";
import React, { type MutableRefObject, useRef } from "react";

import type { PdfStyle } from "../SARPdfTemplate.types";
import { KeepWithNext } from "./KeepWithNext";

/**
 * A section that starts each page it runs onto with continuedHeading. heading
 * is the section's opening block, kept on the same page as the start of
 * children, the content that can run onto later pages. frameStyle, if given,
 * is a border drawn around the part of the section on each page, starting
 * with the page the heading lands on.
 *
 * react-pdf copies a fixed child onto every page its parent View spans and
 * calls its render callback with that page's number. A marker rendered with
 * heading records the page the heading lands on, so the continued heading's
 * copy on that page renders nothing. This relies on react-pdf calling render
 * callbacks in tree order, so the marker stays ahead of the continued heading.
 * ContinuableSection.test.tsx checks the result against a real multi-page
 * render.
 *
 * continuedHeading is drawn by a render callback, which skips React. Build it
 * from react-pdf primitives and function components without hooks, with:
 * - single style objects, not style arrays
 * - an explicit fontFamily, since it doesn't inherit the page font
 * - no Svg viewBox, since react-pdf applies viewBox in a step that skips it
 */
export const ContinuableSection: React.FC<{
  heading: React.ReactNode;
  continuedHeading: React.ReactElement;
  frameStyle?: PdfStyle;
  /**
   * How much of children must fit on the page below the heading. If less
   * room is left, the heading moves to the next page, so it doesn't end a
   * page with nothing under it. Defaults to space.headingMinPresence, a few
   * lines of text.
   *
   * If children start with their own heading, such as a subheading or a
   * banner, the default can leave the section heading alone at the bottom of
   * a page. Move that heading into the heading prop, or set this to
   * space.headingBeforeHeadingMinPresence.
   *
   * Set it here, not inside the heading prop. react-pdf never checks a
   * minPresenceAhead inside the heading prop, because the heading block
   * can't split.
   */
  minPresenceAhead?: number;
  style?: PdfStyle;
  children?: React.ReactNode;
}> = ({
  heading,
  continuedHeading,
  frameStyle,
  minPresenceAhead,
  style = {},
  children,
}) => {
  const startPage = useRef<number | null>(null);

  const fillParent = {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
  } as const;

  return (
    <View style={style}>
      <KeepWithNext minPresenceAhead={minPresenceAhead}>
        <StartMarker startPage={startPage} />
        {heading}
      </KeepWithNext>
      {/* This makes sure each page's part of the section gets a closed border,
          and no empty border is left behind, on a page break. The frame is a
          fixed overlay so that it repeats on every page, because react-pdf
          drops the borders of a split View at the break. It skips pages before
          the heading's, which hold only KeepWithNext's empty View when the
          heading moves, and comes after StartMarker so the marker has run for
          the page first. */}
      {frameStyle ? (
        <View
          fixed
          style={fillParent}
          render={({ pageNumber }) =>
            startPage.current !== null && pageNumber >= startPage.current ? (
              <View style={{ ...fillParent, ...frameStyle }} />
            ) : null
          }
        />
      ) : null}
      <View
        fixed
        render={({ pageNumber }) =>
          startPage.current !== null && pageNumber > startPage.current
            ? continuedHeading
            : null
        }
      />
      {children}
    </View>
  );
};

const StartMarker: React.FC<{
  startPage: MutableRefObject<number | null>;
}> = ({ startPage }) => (
  <View
    render={({ pageNumber }) => {
      startPage.current = pageNumber;
      return null;
    }}
  />
);
