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

// Import pdf.js from here, not from pdfjs-dist. pdf.js's legacy/ build plus our
// polyfills is what lets the viewer run on the Chrome 100 tablets, and the
// polyfills have to load first.
import "./pdfjsPolyfills";
// Includes the invisible OCR text layer, which is what screen readers read
import "pdfjs-dist/legacy/web/pdf_viewer.css";
// Resets pdf_viewer.css's `color-scheme: light dark` on `:root`, which stays loaded after the
// viewer closes and turns any default text color white in dark mode. Must stay below pdf_viewer.css.
import "./pdfjsOverrides.css";

export { polyfillCssRound } from "./pdfjsPolyfills";
export { getDocument, PDFWorker } from "pdfjs-dist/legacy/build/pdf.mjs";
export { EventBus, PDFViewer } from "pdfjs-dist/legacy/web/pdf_viewer.mjs";
