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

import type { downloadSARPdf as renderAndDownloadSARPdf } from "./downloadSARPdf";

/**
 * Downloads the SAR as a PDF, loading the PDF renderer only when called.
 *
 * Takes the same arguments as downloadSARPdf in ./downloadSARPdf. The dynamic
 * import puts @react-pdf/renderer, fontkit and the template in their own chunk
 * instead of the staff app's initial download. A static import of them anywhere
 * else would fold them back in, so the root ESLint config blocks one.
 */
export async function downloadSARPdf(
  ...args: Parameters<typeof renderAndDownloadSARPdf>
): Promise<void> {
  const { downloadSARPdf: renderAndDownload } = await import(
    "./downloadSARPdf"
  );
  return renderAndDownload(...args);
}
