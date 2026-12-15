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

import "@testing-library/jest-dom";
import "vitest-canvas-mock";
import "jest-styled-components";

import { ResizeObserver } from "@juggle/resize-observer";
import { cleanup } from "@testing-library/react";
import { toHaveNoViolations } from "jest-axe";
import * as jestExtendedMatchers from "jest-extended";
import { configure as configureMobx } from "mobx";
import { createMocks } from "react-idle-timer";
import ReactModal from "react-modal";
import createFetchMock from "vitest-fetch-mock";
import { MessageChannel } from "worker_threads";

import { initI18n } from "./utils/i18nSettings";

const fetchMocker = createFetchMock(vi);

beforeAll(() => {
  createMocks();
  fetchMocker.enableMocks();

  // prevents `ReferenceError: MessageChannel is not defined`
  // @ts-expect-error
  global.MessageChannel = MessageChannel;
});

beforeEach(() => {
  // because mocks are reset globally between tests we do have to re-enable
  fetchMock.doMock();
});

afterAll(cleanup);

// When an open modal unmounts, react-modal waits closeTimeoutMS before it
// removes its portal from document. If a test file ends during that wait,
// document is gone when the timer fires, and the error fails the whole run. So
// in tests every modal unmounts as if its closeTimeoutMS were 0, which makes
// react-modal remove the portal at once.
const { componentWillUnmount } = ReactModal.prototype;
ReactModal.prototype.componentWillUnmount = function unmountWithoutDelay() {
  const props = { ...this.props, closeTimeoutMS: 0 };
  componentWillUnmount?.call(Object.create(this, { props: { value: props } }));
};

expect.extend(jestExtendedMatchers);
expect.extend(toHaveNoViolations);

configureMobx({
  enforceActions: "never",
});

initI18n();

// assign rather than replace process.env, since Node only applies a TZ change
// made on the original object
Object.assign(process.env, {
  VITE_TEST_ENV: "true",
  VITE_METADATA_NAMESPACE: "test-metadata-namespace/",
  VITE_JII_API_URL: "http://jii-api",
});

// mock analytics configuration
// eslint-disable-next-line no-restricted-properties
window.analytics = {
  track: vi.fn(),
  page: vi.fn(),
};

window.scrollTo = vi.fn();

window.prompt = vi.fn();

window.ResizeObserver = ResizeObserver;

class MockIntersectionObserver implements IntersectionObserver {
  readonly root: Element | Document | null = null;

  readonly rootMargin: string = "";

  readonly scrollMargin: string = "";

  readonly thresholds: ReadonlyArray<number> = [];

  constructor(
    private callback: IntersectionObserverCallback,
    private options?: IntersectionObserverInit,
  ) {}

  observe = vi.fn();

  unobserve = vi.fn();

  disconnect = vi.fn();

  takeRecords = vi.fn((): IntersectionObserverEntry[] => []);
}

window.IntersectionObserver = MockIntersectionObserver;
