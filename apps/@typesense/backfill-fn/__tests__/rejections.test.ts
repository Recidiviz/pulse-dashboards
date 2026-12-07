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

// The messages below are the ones the Typesense cluster sends. If a Typesense
// upgrade rewords one, these tests fail.

import { describe, expect, it } from "vitest";

import {
  fieldFromRejection,
  rejectedFields,
  summarizeRejections,
  tallyRejection,
} from "../src/rejections";

describe("fieldFromRejection", () => {
  it.each([
    [
      "Field `officerId` has been declared in the schema, but is not found in the document.",
      "officerId",
    ],
    ["Field `stateCode` must be a string.", "stateCode"],
    ["Field `actionHistory` must be an array.", "actionHistory"],
    [
      "Field `opportunityDocId` must have a value of type `string`.",
      "opportunityDocId",
    ],
  ])("reads the field out of %j", (message, expected) => {
    expect(fieldFromRejection(message)).toBe(expected);
  });

  it.each([
    "Bad JSON.",
    "Document already exists.",
    "unparseable response line",
    "",
  ])("returns undefined when %j names none", (message) => {
    expect(fieldFromRejection(message)).toBeUndefined();
  });

  it("takes the first field when a message names two", () => {
    expect(fieldFromRejection("Field `a` conflicts with field `b`.")).toBe("a");
  });
});

describe("tallyRejection", () => {
  it("counts repeats of one message", () => {
    const rejectionCounts = new Map<string, number>();
    tallyRejection(rejectionCounts, "nope");
    tallyRejection(rejectionCounts, "nope");
    expect(rejectionCounts.get("nope")).toBe(2);
  });

  it("adds a whole batch at once, for a batch that threw", () => {
    const rejectionCounts = new Map<string, number>();
    tallyRejection(rejectionCounts, "threw", 500);
    tallyRejection(rejectionCounts, "threw", 500);
    expect(rejectionCounts.get("threw")).toBe(1000);
  });
});

describe("summarizeRejections", () => {
  it("orders by count, highest first, and attaches each field", () => {
    const summary = summarizeRejections(
      new Map([
        ["Field `a` must be a string.", 1],
        ["Field `b` must be a string.", 9],
        ["Bad JSON.", 4],
      ]),
    );

    expect(summary).toEqual([
      { message: "Field `b` must be a string.", field: "b", count: 9 },
      { message: "Bad JSON.", count: 4 },
      { message: "Field `a` must be a string.", field: "a", count: 1 },
    ]);
  });

  it("omits `field` rather than setting it undefined", () => {
    const [only] = summarizeRejections(new Map([["Bad JSON.", 1]]));
    expect(only && "field" in only).toBe(false);
  });

  it("is empty for a clean run", () => {
    expect(summarizeRejections(new Map())).toEqual([]);
  });
});

describe("rejectedFields", () => {
  it("returns the distinct fields, sorted, and drops the unnamed ones", () => {
    expect(
      rejectedFields([
        { message: "m1", field: "officerId", count: 3 },
        { message: "m2", field: "locationId", count: 2 },
        { message: "m3", field: "officerId", count: 1 },
        { message: "m4", count: 1 },
      ]),
    ).toEqual(["locationId", "officerId"]);
  });

  it("is empty when no message named a field", () => {
    expect(rejectedFields([{ message: "Bad JSON.", count: 1 }])).toEqual([]);
  });
});
