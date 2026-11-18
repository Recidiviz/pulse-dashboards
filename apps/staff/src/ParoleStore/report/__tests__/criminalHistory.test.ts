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
  CriminalHistoryInput,
  ParoleReportProsecutorContact,
} from "~datatypes";

import { resolveCriminalHistory } from "../criminalHistory";

// The schema's own types, so a schema change that no longer fits the config
// fails the type check here.
type Input = CriminalHistoryInput;
type RowEntry = NonNullable<Input["rows"]>[string];

const EDITED_AT = new Date("2026-11-16T15:00:00Z");

const phiEdit = <T>(value: T | null) => ({
  value,
  updatedBy: "phi@us_id.gov",
  updatedAt: EDITED_AT,
});

const NOT_ENTERED = {
  value: null,
  source: "ATLAS",
  atlasValue: null,
  editedBy: null,
  editedAt: null,
};

// Ids in the order the PHI added the rows, as newPhiRowId makes them.
const FIRST = "phi_1793800000000_a1b2c3d4";
const SECOND = "phi_1793800060000_e5f6a7b8";
const THIRD = "phi_1793800120000_c9d0e1f2";
const FOURTH = "phi_1793800180000_a3b4c5d6";

const caseRow = (fields: RowEntry["fields"]): RowEntry => ({
  source: "PHI",
  fields,
});

const dated = (date: string | null) => caseRow({ date: phiEdit(date) });

const resolvedIds = (input: Input) =>
  resolveCriminalHistory(input).rows.map((row) => row.id);

const COMMENT = "The prosecutor's office opposes parole at this time.";

const withProsecutor = (contact: ParoleReportProsecutorContact | null) =>
  resolveCriminalHistory({
    fields: {
      prosecutorContact: phiEdit(contact),
      prosecutorComment: phiEdit(COMMENT),
    },
  }).fields;

describe("resolveCriminalHistory", () => {
  it("shows every box empty, no answer, and no cases before the PHI enters anything", () => {
    expect(resolveCriminalHistory(undefined)).toEqual({
      fields: {
        detainersWarrantsNoContactOrders: NOT_ENTERED,
        prosecutorContact: NOT_ENTERED,
        prosecutorComment: NOT_ENTERED,
      },
      rows: [],
    });
    expect(resolveCriminalHistory({})).toEqual(
      resolveCriminalHistory(undefined),
    );
  });

  it("shows a case the PHI added before it has values, so they can fill it in", () => {
    expect(
      resolveCriminalHistory({ rows: { [FIRST]: { source: "PHI" } } }).rows,
    ).toEqual([
      {
        id: FIRST,
        status: "ADDED_BY_PHI",
        label: null,
        fields: {
          date: NOT_ENTERED,
          jurisdictionAndCaseNumber: NOT_ENTERED,
          crime: NOT_ENTERED,
          disposition: NOT_ENTERED,
        },
      },
    ]);
  });

  it("shows each value the PHI typed for a case, line breaks included, with who typed it", () => {
    const [row] = resolveCriminalHistory({
      rows: {
        [FIRST]: caseRow({
          date: phiEdit("2025-02-18"),
          jurisdictionAndCaseNumber: phiEdit(
            "Canyon County, Idaho\nCR25-08-1142",
          ),
          crime: phiEdit(
            "1) Robbery (F)\n2) Unlawful Possession of a Firearm (F)",
          ),
          disposition: phiEdit(
            "1) 6 months fixed, 9 years 6 months indeterminate\n2) 5 years fixed, concurrent",
          ),
        }),
      },
    }).rows;

    expect(row.fields.date).toEqual({
      value: "2025-02-18",
      source: "PHI",
      atlasValue: null,
      editedBy: "phi@us_id.gov",
      editedAt: EDITED_AT,
    });
    expect(row.fields.jurisdictionAndCaseNumber.value).toBe(
      "Canyon County, Idaho\nCR25-08-1142",
    );
    expect(row.fields.crime.value).toBe(
      "1) Robbery (F)\n2) Unlawful Possession of a Firearm (F)",
    );
    expect(row.fields.disposition.value).toBe(
      "1) 6 months fixed, 9 years 6 months indeterminate\n2) 5 years fixed, concurrent",
    );
  });

  it("leaves out a case marked as from Atlas, since the PHI adds every case", () => {
    expect(
      resolvedIds({
        rows: {
          "1001": {
            source: "ATLAS",
            atlasLabel: "Burglary, Case # CR18-02-0311",
            fields: { crime: phiEdit("Burglary (F)") },
          },
          [FIRST]: dated("2019-11-02"),
        },
      }),
    ).toEqual([FIRST]);
  });

  it("shows cases oldest date first, whatever order the PHI added them in", () => {
    expect(
      resolvedIds({
        rows: {
          [FIRST]: dated("2025-02-18"),
          [SECOND]: dated("2011-06-30"),
          [THIRD]: dated("2019-11-02"),
        },
      }),
    ).toEqual([SECOND, THIRD, FIRST]);
  });

  it("puts cases without a date after the dated ones, in the order the PHI added them", () => {
    expect(
      resolvedIds({
        rows: {
          [THIRD]: { source: "PHI" },
          [FIRST]: caseRow({ crime: phiEdit("Escape (F)") }),
          [FOURTH]: dated("2011-06-30"),
          [SECOND]: dated("2019-11-02"),
        },
      }),
    ).toEqual([FOURTH, SECOND, FIRST, THIRD]);
  });

  it("keeps cases with the same date in the order the PHI added them", () => {
    expect(
      resolvedIds({
        rows: {
          [SECOND]: dated("2019-11-02"),
          [FIRST]: dated("2019-11-02"),
        },
      }),
    ).toEqual([FIRST, SECOND]);
  });

  it("moves a case to its new place when the PHI changes its date", () => {
    const rows = {
      [FIRST]: dated("2011-06-30"),
      [SECOND]: dated("2019-11-02"),
    };

    expect(resolvedIds({ rows })).toEqual([FIRST, SECOND]);
    expect(
      resolvedIds({ rows: { ...rows, [FIRST]: dated("2025-02-18") } }),
    ).toEqual([SECOND, FIRST]);
  });

  it("shows the PHI's detainers text whatever their prosecutor answer", () => {
    const { fields } = resolveCriminalHistory({
      fields: {
        detainersWarrantsNoContactOrders: phiEdit(
          "No contact order with the victim through 2030.",
        ),
      },
    });

    expect(fields.detainersWarrantsNoContactOrders.value).toBe(
      "No contact order with the victim through 2030.",
    );
    expect(fields.detainersWarrantsNoContactOrders.source).toBe("PHI");
  });

  it("shows the prosecutor's comment while the answer is CONTACTED_WITH_COMMENT", () => {
    const fields = withProsecutor("CONTACTED_WITH_COMMENT");

    expect(fields.prosecutorContact.value).toBe("CONTACTED_WITH_COMMENT");
    expect(fields.prosecutorComment).toEqual({
      value: COMMENT,
      source: "PHI",
      atlasValue: null,
      editedBy: "phi@us_id.gov",
      editedAt: EDITED_AT,
    });
  });

  it.each<ParoleReportProsecutorContact | null>([
    "NOT_CONTACTED",
    "CONTACTED_NO_RESPONSE",
    null,
  ])(
    "hides a saved comment while the answer is %s, as if the PHI never wrote it",
    (contact) => {
      const fields = withProsecutor(contact);

      expect(fields.prosecutorContact.value).toBe(contact);
      expect(fields.prosecutorComment).toEqual(NOT_ENTERED);
    },
  );

  it("hides a comment when the PHI hasn't answered", () => {
    expect(
      resolveCriminalHistory({
        fields: { prosecutorComment: phiEdit(COMMENT) },
      }).fields.prosecutorComment,
    ).toEqual(NOT_ENTERED);
  });
});
