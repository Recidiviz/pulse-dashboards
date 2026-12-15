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

import {
  captureException,
  type Event,
  flush,
  getActiveSpan,
} from "@sentry/react";

import { EdovoLandingPage } from "~@jii/paths";

import { initializeSentry } from "./initializeSentry";

const { sentEnvelopes } = vi.hoisted(() => ({ sentEnvelopes: [] as string[] }));

// Runs the real SDK, but hands everything it would send to Sentry to a transport that
// records it, and samples every transaction so the pageload is sent too.
vi.mock("@sentry/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@sentry/react")>();
  return {
    ...actual,
    init: (options: Parameters<typeof actual.init>[0]) =>
      actual.init({
        ...options,
        tracesSampleRate: 1,
        transport: (transportOptions) =>
          actual.createTransport(transportOptions, async ({ body }) => {
            sentEnvelopes.push(
              typeof body === "string" ? body : new TextDecoder().decode(body),
            );
            return { statusCode: 200 };
          }),
      }),
  };
});

// shaped like a compact JWE: five base64url segments joined by dots
const TOKEN = "eyJhbGciOiJSU0EifQ.a1b2-c3_d4.ivIV.cipher-text_.tagTAG";

const SCRUBBED_URL = "http://localhost:3000/edovo/[token]?sessionResumeId=abc";

describe("when a resident arrives from Edovo", () => {
  let landingError: Event | undefined;
  let laterError: Event | undefined;
  let transaction: Event | undefined;

  // the SDK is a global singleton, so the whole visit runs once and each test
  // checks one place the token would otherwise end up
  beforeAll(async () => {
    vi.stubEnv("VITE_SENTRY_DSN", "https://public@sentry.example.com/1");
    vi.stubEnv("VITE_SENTRY_ENV", "production");

    // the pageload transaction starts on the landing page URL
    window.history.replaceState(
      {},
      "",
      `${EdovoLandingPage.buildPath({ token: TOKEN })}?sessionResumeId=abc`,
    );
    initializeSentry();

    // if our SegmentClient is disabled, it will log a console message like this
    // instead of sending an event. That message will contain the current page URL,
    // and Sentry picks up all log messages in the session as part of its breadcrumbs
    // eslint-disable-next-line no-console
    console.log(
      `Tracking pageview: ${window.location.href}, with properties {}`,
    );

    captureException(new Error(`Something failed at ${window.location.href}`));

    // the landing page redirects, which records a navigation breadcrumb "from" the token URL
    window.history.replaceState({}, "", "/US_AR");
    captureException(new Error("A later error in the same session"));

    // This ends the pageload transaction immediately
    // so that Sentry can send everything to our collector
    getActiveSpan()?.end();
    await flush(2000);

    const items = sentEnvelopes.flatMap(parseEnvelopeItems);
    const errorWithMessage = (match: (message: string) => boolean) =>
      items.find(
        ({ type, payload }) =>
          type === "event" &&
          match(payload.exception?.values?.[0]?.value ?? ""),
      )?.payload;

    landingError = errorWithMessage((m) => m.startsWith("Something failed"));
    laterError = errorWithMessage((m) => m.startsWith("A later error"));
    transaction = items.find(({ type }) => type === "transaction")?.payload;
  });

  test("scrubs the URL of an error on the landing page", () => {
    // the SDK also filters query-string values out of request.url on its own
    expect(landingError?.request?.url).toBe(
      "http://localhost:3000/edovo/[token]?sessionResumeId=[Filtered]",
    );
  });

  test("scrubs the token from an error message", () => {
    expect(landingError?.exception?.values?.[0]?.value).toBe(
      `Something failed at ${SCRUBBED_URL}`,
    );
  });

  test("scrubs the transaction name on errors during the pageload", () => {
    expect(landingError?.transaction).toBe("/edovo/[token]");
  });

  test("scrubs console breadcrumbs", () => {
    expect(laterError?.breadcrumbs).toContainEqual(
      expect.objectContaining({
        category: "console",
        message: `Tracking pageview: ${SCRUBBED_URL}, with properties {}`,
      }),
    );
  });

  test("scrubs the navigation breadcrumb away from the landing page", () => {
    expect(laterError?.breadcrumbs).toContainEqual(
      expect.objectContaining({
        category: "navigation",
        data: { from: "/edovo/[token]?sessionResumeId=abc", to: "/US_AR" },
      }),
    );
  });

  test("scrubs the pageload transaction name", () => {
    expect(transaction?.transaction).toBe("/edovo/[token]");
  });

  test("scrubs all Edovo tokens from anywhere in the envelopes", () => {
    expect(sentEnvelopes).not.toHaveLength(0);
    sentEnvelopes.forEach((envelope) => expect(envelope).not.toContain(TOKEN));
  });
});

/**
 * An envelope is newline-delimited JSON: an envelope header, then a header line and a
 * payload line for each item.
 */
function parseEnvelopeItems(
  envelope: string,
): { type: string; payload: Event }[] {
  const [, ...lines] = envelope.split("\n").filter(Boolean);
  const items = [];
  for (let i = 0; i < lines.length; i += 2) {
    items.push({
      type: JSON.parse(lines[i]).type,
      payload: JSON.parse(lines[i + 1]),
    });
  }
  return items;
}
