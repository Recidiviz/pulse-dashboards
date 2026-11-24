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

// @vitest-environment node

import {
  Document,
  type DocumentProps,
  Page,
  renderToBuffer,
  Text,
  View,
} from "@react-pdf/renderer";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ContinuableSection } from "./ContinuableSection";

// The report font loads from Google Fonts. Use react-pdf's built-in Helvetica
// instead so the test makes no network requests.
vi.mock("../fonts", () => ({
  fonts: { publicSans: { family: "Helvetica", fonts: [] } },
}));

// setupTests replaces fetch with a mock, and react-pdf's layout engine (yoga)
// loads its WebAssembly binary with fetch when fetch exists, so the mock breaks
// it. Without fetch, yoga decodes the binary it ships inline.
beforeEach(() => {
  vi.stubGlobal("fetch", undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const CONTINUED = /TEST SECTION\s*CONTINUED\.\.\./;

/** Renders doc to a real PDF and returns the text on each page. */
const renderPageTexts = async (
  doc: React.ReactElement<DocumentProps>,
): Promise<string[]> => {
  const buffer = await renderToBuffer(doc);
  // pdfjs looks for its worker here before trying to import it by path, which
  // fails under the test runner.
  Object.assign(globalThis, {
    // @ts-expect-error pdfjs-dist ships no type declarations for its worker.
    pdfjsWorker: await import("pdfjs-dist/legacy/build/pdf.worker.mjs"),
  });
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pdf = await getDocument({ data: new Uint8Array(buffer) }).promise;
  const pageNumbers = Array.from({ length: pdf.numPages }, (_, i) => i + 1);
  return Promise.all(
    pageNumbers.map(async (pageNumber) => {
      const content = await (await pdf.getPage(pageNumber)).getTextContent();
      return content.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ");
    }),
  );
};

const report = ({
  lines,
  spacerHeight = 0,
}: {
  lines: number;
  spacerHeight?: number;
}) => (
  <Document>
    <Page size="A4" style={{ padding: 40, fontSize: 12 }}>
      <View style={{ height: spacerHeight }} />
      <ContinuableSection
        heading={<Text>TEST SECTION</Text>}
        continuedHeading={<Text>TEST SECTION CONTINUED...</Text>}
      >
        {Array.from({ length: lines }, (_, i) => (
          <Text key={i}>Line {i + 1}</Text>
        ))}
      </ContinuableSection>
    </Page>
  </Document>
);

describe("ContinuableSection", () => {
  it("shows no continued heading when the section fits on one page", async () => {
    const pages = await renderPageTexts(report({ lines: 5 }));

    expect(pages).toHaveLength(1);
    expect(pages[0]).toContain("TEST SECTION");
    expect(pages[0]).not.toMatch(CONTINUED);
  });

  it("repeats the heading as Continued on every page after the first", async () => {
    const pages = await renderPageTexts(report({ lines: 120 }));

    expect(pages.length).toBeGreaterThanOrEqual(3);
    expect(pages[0]).not.toMatch(CONTINUED);
    pages.slice(1).forEach((page) => expect(page).toMatch(CONTINUED));
  });

  it("treats the page the heading moves to as the first page", async () => {
    // The spacer leaves too little room for the heading on page 1, so the
    // heading moves to page 2 and the section runs on to page 3.
    const pages = await renderPageTexts(
      report({ lines: 80, spacerHeight: 740 }),
    );

    expect(pages[0]).not.toContain("TEST SECTION");
    expect(pages[1]).toContain("TEST SECTION");
    expect(pages[1]).not.toMatch(CONTINUED);
    expect(pages[2]).toMatch(CONTINUED);
  });
});
