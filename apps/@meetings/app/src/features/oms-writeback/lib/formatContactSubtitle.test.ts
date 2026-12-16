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

import { formatContactSubtitle } from "./formatContactSubtitle";

// The entities/meeting public API pulls in the event queue's storage
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

// Local time, so the test doesn't depend on TZ
const startTime = new Date(2026, 10, 17, 9, 18);

describe("formatContactSubtitle", () => {
  test("joins the person, contact time and duration", () => {
    expect(
      formatContactSubtitle({
        personName: "Test Person",
        startTime,
        endTime: null,
        durationMs: 24 * 60 * 1000,
      }),
    ).toBe("Test Person · Contact on Nov 17, 2026 at 9:18 AM · 24 min");
  });

  test("works the duration out from the end time", () => {
    expect(
      formatContactSubtitle({
        personName: "Test Person",
        startTime,
        endTime: new Date(2026, 10, 17, 9, 48),
        durationMs: null,
      }),
    ).toBe("Test Person · Contact on Nov 17, 2026 at 9:18 AM · 30 min");
  });

  test("leaves the duration out when it's unknown", () => {
    expect(
      formatContactSubtitle({
        personName: "Test Person",
        startTime,
        endTime: null,
        durationMs: null,
      }),
    ).toBe("Test Person · Contact on Nov 17, 2026 at 9:18 AM");
  });
});
