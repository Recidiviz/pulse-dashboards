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

// Browser features pdf.js's legacy build uses but doesn't polyfill, which the
// Chrome 100 tablets lack. Loaded on the page and in pdf.js's worker. After
// upgrading pdf.js, re-test the viewer in Chrome 100 in case it needs more.
// TODO(JII2-59): Drop these if the app gets polyfills for older browsers app-wide

// Promise.withResolvers (Chrome 119+) makes a promise along with the functions
// that settle it. pdf.js uses it throughout, e.g. to wait for pages to load.
if (typeof Promise.withResolvers !== "function") {
  Promise.withResolvers = function withResolvers<T>() {
    let resolve!: (value: T | PromiseLike<T>) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}

// AbortSignal.any (Chrome 116+) combines several cancel signals into one that
// fires when any of them does. pdf.js uses it to remove its event listeners.
if (typeof AbortSignal.any !== "function") {
  AbortSignal.any = function any(signals: Iterable<AbortSignal>) {
    const controller = new AbortController();
    for (const signal of signals) {
      if (signal.aborted) {
        controller.abort(signal.reason);
        break;
      }
      signal.addEventListener("abort", () => controller.abort(signal.reason), {
        once: true,
        signal: controller.signal,
      });
    }
    return controller.signal;
  };
}

// Async iteration over a ReadableStream (Chrome 124+) lets `for await` read a
// stream chunk by chunk. pdf.js reads the PDF's text this way, e.g. when copying text.
const readableStreamPrototype = ReadableStream.prototype as unknown as Record<
  symbol,
  unknown
>;
if (typeof readableStreamPrototype[Symbol.asyncIterator] !== "function") {
  readableStreamPrototype[Symbol.asyncIterator] = async function* iterate(
    this: ReadableStream,
  ) {
    const reader = this.getReader();
    try {
      while (true) {
        // A stream is read one chunk at a time, so each read has to wait for the last
        // eslint-disable-next-line no-await-in-loop
        const { done, value } = await reader.read();
        if (done) return;
        yield value;
      }
    } finally {
      reader.releaseLock();
    }
  };
}

// ArrayBuffer.transferToFixedLength (Chrome 114+) moves binary data into a new,
// resized buffer. pdf.js's worker uses it when packing font data for the page.
// This version copies instead of moving the data, which pdf.js doesn't depend on.
if (typeof ArrayBuffer.prototype.transferToFixedLength !== "function") {
  // eslint-disable-next-line no-extend-native
  ArrayBuffer.prototype.transferToFixedLength = function transferToFixedLength(
    this: ArrayBuffer,
    newLength?: number,
  ) {
    const length = newLength ?? this.byteLength;
    const copy = new ArrayBuffer(length);
    new Uint8Array(copy).set(
      new Uint8Array(this, 0, Math.min(length, this.byteLength)),
    );
    return copy;
  };
}

/**
 * CSS round() (Chrome 125+) rounds a size to a step, like a whole pixel.
 * pdf.js sizes pages with it in inline styles, which older Chrome drops,
 * leaving the pages 0px tall. Swaps it for calc() inside container, before
 * the page is drawn, until the returned function is called.
 */
export function polyfillCssRound(container: HTMLElement) {
  if (CSS.supports("width", "round(down, 1px, 1px)")) return () => undefined;

  const observer = new MutationObserver((mutations) => {
    for (const { target } of mutations) {
      const element = target as Element;
      const style = element.getAttribute("style");
      if (style?.includes("round(down")) {
        element.setAttribute(
          "style",
          style.replace(
            /round\(down, ([^,]+), var\(--scale-round-[xy]\)\)/g,
            "calc($1)",
          ),
        );
      }
    }
  });
  observer.observe(container, {
    subtree: true,
    attributes: true,
    attributeFilter: ["style"],
  });
  return () => observer.disconnect();
}
