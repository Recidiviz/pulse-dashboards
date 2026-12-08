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

import { ParoleBoardReportStatus } from "~datatypes";

import {
  isReportSubmittedForHearing,
  reportDocketStatus,
} from "../reportStatus";

const HEARING_DATE = "2026-12-01";

function latestReport(status: ParoleBoardReportStatus, hearingDate: string) {
  return { reportId: "report1", status, hearingDate };
}

describe("isReportSubmittedForHearing", () => {
  test("is true for a report submitted for the docket hearing or a later one", () => {
    expect(
      isReportSubmittedForHearing(
        latestReport("SUBMITTED", HEARING_DATE),
        HEARING_DATE,
      ),
    ).toBe(true);
    expect(
      isReportSubmittedForHearing(
        latestReport("SUBMITTED", "2026-12-15"),
        HEARING_DATE,
      ),
    ).toBe(true);
  });

  test("is false once the docket shows a later hearing than the report's", () => {
    expect(
      isReportSubmittedForHearing(
        latestReport("SUBMITTED", "2026-06-01"),
        HEARING_DATE,
      ),
    ).toBe(false);
  });

  test("keeps a submitted report for a resident with no docket hearing", () => {
    expect(
      isReportSubmittedForHearing(
        latestReport("SUBMITTED", "2026-06-01"),
        undefined,
      ),
    ).toBe(true);
  });

  test("is false for a report in progress or no report", () => {
    expect(
      isReportSubmittedForHearing(
        latestReport("IN_PROGRESS", HEARING_DATE),
        HEARING_DATE,
      ),
    ).toBe(false);
    expect(isReportSubmittedForHearing(null, HEARING_DATE)).toBe(false);
    expect(isReportSubmittedForHearing(undefined, HEARING_DATE)).toBe(false);
  });
});

describe("reportDocketStatus", () => {
  test("is Not Yet Started with no parent document or no report", () => {
    expect(reportDocketStatus(undefined, HEARING_DATE)).toBe("NOT_STARTED");
    expect(reportDocketStatus(null, HEARING_DATE)).toBe("NOT_STARTED");
  });

  test("is In Progress for a report in progress, whatever its hearing", () => {
    expect(
      reportDocketStatus(
        latestReport("IN_PROGRESS", HEARING_DATE),
        HEARING_DATE,
      ),
    ).toBe("IN_PROGRESS");
    expect(
      reportDocketStatus(
        latestReport("IN_PROGRESS", "2026-06-01"),
        HEARING_DATE,
      ),
    ).toBe("IN_PROGRESS");
  });

  test("is Published for a report submitted for the docket hearing", () => {
    expect(
      reportDocketStatus(latestReport("SUBMITTED", HEARING_DATE), HEARING_DATE),
    ).toBe("PUBLISHED");
  });

  test("is Not Yet Started when the latest report was submitted for an earlier hearing", () => {
    expect(
      reportDocketStatus(latestReport("SUBMITTED", "2026-06-01"), HEARING_DATE),
    ).toBe("NOT_STARTED");
  });
});
