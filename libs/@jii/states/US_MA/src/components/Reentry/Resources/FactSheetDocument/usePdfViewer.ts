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

import { useEffect, useRef, useState } from "react";

import {
  EventBus,
  getDocument,
  PDFViewer,
  PDFWorker,
  polyfillCssRound,
} from "./pdfjs";

/**
 * Shows the base64-encoded PDF in pdf.js's viewer, inside the element
 * containerRef is attached to. That element must be absolutely positioned and
 * hold a single <div className="pdfViewer" />. Throws load failures so the
 * nearest error boundary handles them.
 *
 * Only import this from lazy-loaded code, or pdf.js ends up in the main bundle.
 */
export function usePdfViewer(pdfBase64: string) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<PDFViewer>(undefined);

  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [fitScale, setFitScale] = useState(1);
  const [loadError, setLoadError] = useState<unknown>();

  if (loadError) throw loadError;

  // Sets up pdf.js's viewer in the scroll area, loads the PDF into it, and
  // frees both when the modal closes
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    // Starts watching before pdf.js adds any pages, and the cleanup below stops it
    const stopPolyfillingCssRound = polyfillCssRound(container);

    // The viewer adds, scrolls, and draws the pages inside container, and
    // reports what it's doing through eventBus
    const eventBus = new EventBus();
    const viewer = new PDFViewer({
      container,
      eventBus,
      // Turning links in the text into clickable ones needs Chrome 112+ regex
      // syntax, which can't be polyfilled, and fact sheets have no links anyway
      enableAutoLinking: false,
    });
    viewerRef.current = viewer;

    // Fires once the pages are laid out, on page 1: fit page 1 to the screen,
    // remember that scale as 100%, and count the pages
    eventBus.on("pagesinit", () => {
      viewer.currentScaleValue = "page-width";
      setFitScale(viewer.currentScale);
      setPageCount(viewer.pagesCount);
    });
    // Fires as the resident scrolls onto another page
    eventBus.on("pagechanging", ({ pageNumber }: { pageNumber: number }) =>
      setCurrentPage(pageNumber),
    );

    // Parses the PDF in the worker, then hands it to the viewer
    let isCancelled = false;

    // Each document gets its own worker, started from our entry so the polyfills
    // load there too. Sharing one breaks reopening while the last one shuts down.
    const webWorker = new Worker(new URL("./pdfjsWorker.ts", import.meta.url), {
      type: "module",
    });
    const pdfWorker = PDFWorker.create({ port: webWorker });
    const loadingTask = getDocument({
      data: atob(pdfBase64),
      worker: pdfWorker,
    });

    loadingTask.promise.then(
      (pdf) => viewer.setDocument(pdf),
      (error) => {
        if (!isCancelled) setLoadError(error);
      },
    );

    // Runs when the modal closes - shuts down pdf.js's worker and discards the loaded PDF.
    // A cancelled load rejects its promise, and isCancelled keeps that from showing as an error.
    return () => {
      stopPolyfillingCssRound();
      isCancelled = true;
      loadingTask.destroy().finally(() => {
        pdfWorker.destroy();
        webWorker.terminate();
      });
    };
  }, [pdfBase64]);

  // Zooms from the page 1 fit, since "page-width" fits whichever page is
  // showing and a wide brochure page would make zooming in shrink the pages
  const changeZoom = (nextZoom: number) => {
    const viewer = viewerRef.current;
    if (!viewer) return;

    viewer.currentScale = fitScale * nextZoom;
    setZoom(nextZoom);
  };

  return { containerRef, pageCount, currentPage, zoom, changeZoom };
}
