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

import { paroleCasesFixtureByState } from "~datatypes";

import { resolveReportSections } from "../../../../../ParoleStore/report/reportSections";
import US_ID_CONFIG from "../../../../../tenants/US_ID";
import { institutionalHistoryReport } from "../institutionalHistoryReport";
import { usIdReportAtlasData } from "../reportAtlasData";

const CASE = Object.values(paroleCasesFixtureByState.US_ID)[0];

const phiEdit = <Value>(value: Value) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: new Date(2026, 10, 12),
});

describe("institutionalHistoryReport", () => {
  it("reverts a program's date along with the status saved with it", async () => {
    const config = US_ID_CONFIG.paroleConfig;
    const waitlisted = CASE.docPrograms.find(
      (program) => program.statusRawText === "WAITLISTED",
    );
    if (!config || !waitlisted?.externalId) {
      throw new Error("No waitlisted program in the fixture");
    }
    const presenter = {
      report: {
        sections: {
          programming: {
            rows: {
              [waitlisted.externalId]: {
                source: "ATLAS" as const,
                fields: {
                  date: phiEdit("2026-02-12"),
                  status: phiEdit("WAITLISTED" as const),
                },
              },
            },
          },
        },
      },
      setFieldValue: vi.fn(),
      setRowValues: vi.fn(),
      revertRowValue: vi.fn().mockResolvedValue(undefined),
      removeRow: vi.fn(),
      deleteRow: vi.fn(),
    };

    const report = institutionalHistoryReport(
      "EDIT",
      resolveReportSections(
        usIdReportAtlasData(CASE, config),
        presenter.report.sections,
      ),
      presenter,
    );
    if (!report) throw new Error("No Institutional History report");
    const { programming } = report;
    const row = programming.section.rows.find(
      (candidate) => candidate.id === waitlisted.externalId,
    );
    if (!row) throw new Error("No row for the waitlisted program");
    await programming.onRevert(row, "date");

    expect(presenter.revertRowValue).toHaveBeenCalledWith(
      "programming",
      waitlisted.externalId,
      "date",
      "status",
    );
  });
});
