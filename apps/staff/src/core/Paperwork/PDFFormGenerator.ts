// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2024 Recidiviz, Inc.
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

import { jsPDF } from "jspdf";

export const PDF_DPI = 72;

export const DIMENSIONS_IN = {
  HEIGHT: 11,
  WIDTH: 8.5,
  MARGIN: 0.75,
};

export const DIMENSIONS_PX = {
  HEIGHT: DIMENSIONS_IN.HEIGHT * PDF_DPI,
  WIDTH: DIMENSIONS_IN.WIDTH * PDF_DPI,
  MARGIN: DIMENSIONS_IN.MARGIN * PDF_DPI,
};

// Renders SVG rasters at this multiple of their on-screen size so that they
// stay sharp when the PDF is zoomed or printed.
const SVG_RASTER_SCALE = 4;

/**
 * Returns a PNG data URL of the svg at the given size, or undefined when the
 * browser cannot draw it.
 */
async function rasterizeSvg(
  svg: SVGSVGElement,
  width: number,
  height: number,
): Promise<string | undefined> {
  // A serialized svg loses the styles it inherits from the page, so its size
  // and the color that currentColor resolves to are set on the copy.
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("width", `${width}`);
  copy.setAttribute("height", `${height}`);
  const view = svg.ownerDocument.defaultView ?? window;
  copy.style.color = view.getComputedStyle(svg).color;

  try {
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      new XMLSerializer().serializeToString(copy),
    )}`;
    await image.decode();

    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(width * SVG_RASTER_SCALE);
    canvas.height = Math.ceil(height * SVG_RASTER_SCALE);
    canvas
      .getContext("2d")
      ?.drawImage(image, 0, 0, canvas.width, canvas.height);

    return canvas.toDataURL("image/png");
  } catch {
    return undefined;
  }
}

/**
 * Replaces the svg with a PNG img of the same size, or removes it when it has
 * no size or the browser cannot draw it.
 */
async function replaceSvgWithRaster(svg: SVGSVGElement) {
  const { width, height } = svg.getBoundingClientRect();
  const src =
    width && height ? await rasterizeSvg(svg, width, height) : undefined;
  if (!src) {
    svg.remove();
    return;
  }
  const image = svg.ownerDocument.createElement("img");
  image.src = src;
  image.style.width = `${width}px`;
  image.style.height = `${height}px`;
  svg.replaceWith(image);
}

export const generate = async (
  element: HTMLElement,
  selector: string,
): Promise<jsPDF> => {
  const pages = Array.from(element.querySelectorAll(selector)) as HTMLElement[];

  const pdf = new jsPDF({
    unit: "in",
    format: [DIMENSIONS_IN.WIDTH, DIMENSIONS_IN.HEIGHT],
  });

  let pageIndex = 0;
  for (const page of pages) {
    Array.from(page.querySelectorAll("input")).forEach((input) => {
      input.style.backgroundImage = "";
    });
    const pdfContentAreaWidth = DIMENSIONS_PX.WIDTH - DIMENSIONS_PX.MARGIN;
    const currentPageWidth = page.offsetWidth;
    // The `page` element is assumed to be rendered at 8.5in x 11in. Pinch to zoom alters these inherent dimensions.
    // This causes the PDF contents to overflow the page boundaries, as a result, we scale the canvas proportionally
    const currentViewportScale = pdfContentAreaWidth / currentPageWidth;
    // eslint-disable-next-line no-await-in-loop
    await pdf.html(page, {
      margin: DIMENSIONS_IN.MARGIN / 2,
      y: pageIndex * (DIMENSIONS_IN.HEIGHT - DIMENSIONS_IN.MARGIN),
      autoPaging: "text",
      html2canvas: {
        scale: currentViewportScale / PDF_DPI,
        // jsPDF cannot draw an inline svg. Its renderer stops partway through
        // the page that contains one and leaves every later page blank, so
        // each svg goes into the PDF as a PNG instead. The html2canvas types
        // say onclone returns void, but html2canvas waits for the returned
        // promise before it renders.
        onclone: async (clonedDocument) => {
          // jsPDF renders its own copy of the page inside this container.
          const clonedPage = clonedDocument.querySelector<HTMLElement>(
            ".html2pdf__container",
          );
          if (!clonedPage) return;
          await Promise.all(
            Array.from(clonedPage.querySelectorAll("svg")).map(
              replaceSvgWithRaster,
            ),
          );
        },
      },
    });
    pageIndex += 1;
  }
  const pagesInPdf = pdf.getNumberOfPages();
  // HACK: An additional page may exist due to adding content via html, despite the html fitting within page bounds
  // Remove it to avoid a blank page at the end of the PDF
  if (pagesInPdf > pages.length) {
    pdf.deletePage(pagesInPdf);
  }

  return pdf;
};
