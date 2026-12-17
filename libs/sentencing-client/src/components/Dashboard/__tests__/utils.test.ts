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

import { isSARArchived } from "~@sentencing/trpc-types";

import { StaffCase, StaffSAR } from "../../../api";
import {
  ARCHIVED_STATUS,
  CANCELLED_STATUS,
  REOPENED_STATUS,
} from "../constants";
import { CaseStatusToDisplay } from "../types";
import {
  getRowDisplayStatus,
  isBeforeDueDate,
  isBeforeDueDateWithExtraDayOffset,
} from "../utils";

describe("isSARArchived", () => {
  const completionDate = new Date("2026-02-15");

  it("is true for a SAR with a completion date", () => {
    expect(isSARArchived({ completionDate, isManuallyUnlocked: false })).toBe(
      true,
    );
  });

  it("is false for a SAR with a completion date that the officer reopened", () => {
    expect(isSARArchived({ completionDate, isManuallyUnlocked: true })).toBe(
      false,
    );
  });

  it("is false for a SAR without a completion date", () => {
    expect(
      isSARArchived({ completionDate: null, isManuallyUnlocked: false }),
    ).toBe(false);
  });
});

describe("getRowDisplayStatus", () => {
  const completionDate = new Date("2026-02-15");
  const pastDueDate = new Date("2020-01-01");

  it("shows a reopened archived SAR as Reopened", () => {
    const row = {
      status: "Complete",
      completionDate,
      isManuallyUnlocked: true,
    } as StaffSAR;

    expect(getRowDisplayStatus(row, true)).toBe(REOPENED_STATUS);
  });

  it("shows a reopened SAR that was never archived as Reopened", () => {
    const row = {
      status: "Complete",
      completionDate: null,
      isManuallyUnlocked: true,
    } as StaffSAR;

    expect(getRowDisplayStatus(row, true)).toBe(REOPENED_STATUS);
  });

  it("shows a SAR with a completion date as Archived", () => {
    const row = {
      status: "Complete",
      completionDate,
      isManuallyUnlocked: false,
    } as StaffSAR;

    expect(getRowDisplayStatus(row, true)).toBe(ARCHIVED_STATUS);
  });

  it("shows any other SAR with its own status", () => {
    const row = {
      status: "InProgress",
      completionDate: null,
      isManuallyUnlocked: false,
    } as StaffSAR;

    expect(getRowDisplayStatus(row, true)).toBe(CaseStatusToDisplay.InProgress);
  });

  it("shows a cancelled PSI case as Cancelled, even once it's past due", () => {
    const row = {
      status: "InProgress",
      dueDate: pastDueDate,
      isCancelled: true,
    } as StaffCase;

    expect(getRowDisplayStatus(row, false)).toBe(CANCELLED_STATUS);
  });

  it("shows a PSI case that's past due as Archived", () => {
    const row = {
      status: "InProgress",
      dueDate: pastDueDate,
      isCancelled: false,
    } as StaffCase;

    expect(getRowDisplayStatus(row, false)).toBe(ARCHIVED_STATUS);
  });
});

describe("isBeforeDueDate", () => {
  it("should return true if today is before due date", () => {
    const tomorrow = new Date();
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);

    expect(isBeforeDueDate(tomorrow)).toBe(true);
  });

  it("should return false if today is after due date", () => {
    const yesterday = new Date();
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);

    expect(isBeforeDueDate(yesterday)).toBe(false);
  });

  it("should return true if today is the same as due date", () => {
    const today = new Date(
      Date.UTC(
        new Date().getUTCFullYear(),
        new Date().getUTCMonth(),
        new Date().getUTCDate(),
      ),
    );

    expect(isBeforeDueDate(today)).toBe(true);
  });
});

test("isBeforeDueDateWithExtraDayOffset", () => {
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const yesterday = new Date();
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const twoDaysAgo = new Date();
  twoDaysAgo.setUTCDate(twoDaysAgo.getUTCDate() - 2);

  expect(isBeforeDueDateWithExtraDayOffset(today)).toBe(true);
  expect(isBeforeDueDateWithExtraDayOffset(tomorrow)).toBe(true);
  expect(isBeforeDueDateWithExtraDayOffset(yesterday)).toBe(true);
  expect(isBeforeDueDateWithExtraDayOffset(twoDaysAgo)).toBe(false);
});
