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

import { ReactNode, useLayoutEffect, useRef, useState } from "react";
import styled from "styled-components";

import { DIMENSIONS_PX } from "./PDFFormGenerator";
import { PrintablePage } from "./styles";

// PrintablePage sizes itself in rem against this root font size.
const REM_BASE_PX = 16;

/**
 * Returns the indexes of the blocks on each page, filling each page with as
 * many whole blocks as fit in pageHeight. A block never splits across pages,
 * so a block taller than pageHeight gets a page to itself and does not fit.
 *
 * For example, heights [300, 300, 300, 100] on a 738px page produce the pages
 * [[0, 1], [2, 3]]. If the block at index 1 keeps with the next one, the same
 * heights produce [[0], [1, 2, 3]], because blocks 1 and 2 no longer fit
 * together on the first page.
 *
 * Args:
 *   blockHeights: The height of each block, in order.
 *   pageHeight: The height available for blocks on one page.
 *   keepWithNext: Whether each block must share a page with the block after
 *     it. A run of such blocks moves to a new page together, unless the run is
 *     taller than pageHeight, in which case it breaks wherever a page fills.
 */
export function calculateElementsPerPage(
  blockHeights: number[],
  pageHeight: number,
  keepWithNext: boolean[] = [],
): number[][] {
  // The height of each block plus the blocks that must follow it on its page.
  const heightsWithFollowers = [...blockHeights];
  for (let index = blockHeights.length - 2; index >= 0; index -= 1) {
    if (keepWithNext[index]) {
      heightsWithFollowers[index] += heightsWithFollowers[index + 1];
    }
  }

  const pages: number[][] = [];
  let usedHeight = 0;

  blockHeights.forEach((height, index) => {
    const currentPage = pages.at(-1);
    // A block that the previous one keeps with it was already counted when
    // its run started, so only its own height can force a break here.
    const neededHeight = keepWithNext[index - 1]
      ? height
      : heightsWithFollowers[index];
    if (!currentPage || usedHeight + neededHeight > pageHeight) {
      pages.push([index]);
      usedHeight = height;
    } else {
      currentPage.push(index);
      usedHeight += height;
    }
  });

  return pages;
}

// Returns the element's layout height, unaffected by any CSS transform that
// scales the form to fit the viewport.
function unscaledHeight(element: HTMLElement): number {
  const rect = element.getBoundingClientRect();
  const scale = element.offsetWidth ? rect.width / element.offsetWidth : 1;
  return rect.height / (scale || 1);
}

function printablePageHeight(): number {
  const rootFontSize = parseFloat(
    getComputedStyle(document.documentElement).fontSize,
  );
  return (
    ((DIMENSIONS_PX.HEIGHT - DIMENSIONS_PX.MARGIN) / REM_BASE_PX) *
    (rootFontSize || REM_BASE_PX)
  );
}

// PrintablePage is a fixed-height flex column, which would otherwise shrink
// its children before their heights are measured.
const Block = styled.div`
  flex-shrink: 0;
`;

const PageFooter = styled(Block)`
  margin-top: auto;
  text-align: right;

  hr {
    border: 0.5px solid black;
    margin: 5px 0;
  }
`;

export type PrintableBlock = {
  key: string;
  content: ReactNode;
  // Keeps this block on the same page as the block after it, so that a heading
  // does not print at the bottom of a page with its content on the next one.
  keepWithNext?: boolean;
};

/**
 * Lays the blocks out over as many fixed-height PrintablePages as they need,
 * and ends each page with a rule and its "Page 1 of 3" number.
 *
 * Each block stays whole, and a block taller than the space between the header
 * and the footer still gets a fixed-height page, which clips the part that
 * does not fit. Give every row of a list that can grow without limit its own
 * block, and use keepWithNext to hold a heading with its first row.
 *
 * Args:
 *   blocks: The content to paginate, in order. Keys must be unique.
 *   pageHeader: Content repeated at the top of every page.
 */
export function PaginatedPrintablePages({
  blocks,
  pageHeader,
}: {
  blocks: PrintableBlock[];
  pageHeader?: ReactNode;
}) {
  const [measuredPages, setMeasuredPages] = useState<number[][]>([]);
  const blockElements = useRef(new Map<string, HTMLElement>());
  const headerElement = useRef<HTMLDivElement>(null);
  const footerElement = useRef<HTMLDivElement>(null);

  // Until the measured layout covers every current block, render them all on
  // one page so that each one is in the DOM to measure.
  const pages =
    measuredPages.flat().length === blocks.length
      ? measuredPages
      : [blocks.map((_, index) => index)];

  // The caller builds a new blocks array on every render, so this measures
  // after each one, which it must because any change to a block's content can
  // change its height. A block's height does not depend on which page it is
  // on, so this settles after one extra render.
  useLayoutEffect(() => {
    const heights = blocks.map(({ key }) => {
      const element = blockElements.current.get(key);
      return element ? unscaledHeight(element) : 0;
    });
    const headerHeight = headerElement.current
      ? unscaledHeight(headerElement.current)
      : 0;
    const footerHeight = footerElement.current
      ? unscaledHeight(footerElement.current)
      : 0;

    const nextPages = calculateElementsPerPage(
      heights,
      printablePageHeight() - headerHeight - footerHeight,
      blocks.map(({ keepWithNext }) => !!keepWithNext),
    );
    if (JSON.stringify(nextPages) !== JSON.stringify(measuredPages)) {
      setMeasuredPages(nextPages);
    }
  }, [blocks, measuredPages]);

  return (
    <>
      {pages.map((page, pageIndex) => (
        <div
          key={page[0] === undefined ? "empty" : blocks[page[0]].key}
          style={{ margin: "10px 0" }}
        >
          <PrintablePage>
            {pageHeader && (
              <Block ref={pageIndex === 0 ? headerElement : undefined}>
                {pageHeader}
              </Block>
            )}
            {page.map((blockIndex) => {
              const { key, content } = blocks[blockIndex];
              return (
                <Block
                  key={key}
                  ref={(element) => {
                    if (element) blockElements.current.set(key, element);
                    else blockElements.current.delete(key);
                  }}
                >
                  {content}
                </Block>
              );
            })}
            <PageFooter ref={pageIndex === 0 ? footerElement : undefined}>
              <hr />
              Page {pageIndex + 1} of {pages.length}
            </PageFooter>
          </PrintablePage>
        </div>
      ))}
    </>
  );
}
