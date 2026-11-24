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

import { Path, Svg } from "@react-pdf/renderer";
import React from "react";

import { color } from "../../tokens";

// The house outline on a 24 x 24 grid.
const HOUSE_POINTS = [
  [3, 12],
  [12, 3],
  [21, 12],
  [19, 12],
  [19, 21],
  [14, 21],
  [14, 14],
  [10, 14],
  [10, 21],
  [5, 21],
  [5, 12],
];
const GRID_SIZE = 24;

/**
 * House icon. The path is scaled to the icon's size instead of using a
 * viewBox, because react-pdf applies viewBox in a layout step that skips
 * content drawn by a render callback, such as the "Home Plan (continued)"
 * heading; there the icon would draw at full grid size and be clipped.
 */
export const HomeIcon = ({
  height = 10,
  width = 10,
}: {
  height?: number;
  width?: number;
}) => {
  const d = `${HOUSE_POINTS.map(
    ([x, y], i) =>
      `${i === 0 ? "M" : "L"}${(x * width) / GRID_SIZE} ${(y * height) / GRID_SIZE}`,
  ).join(" ")} Z`;
  return (
    <Svg width={width} height={height} style={{ width, height }}>
      <Path d={d} fill={color.text.default} />
    </Svg>
  );
};
