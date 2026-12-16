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

import { z } from "zod";

import { getMissingFields } from "./getMissingFields";

const schema = z.object({
  office: z.string().min(1, "office"),
  phone: z.string().min(1, "phone"),
  depart: z.string().min(1, "travel dates"),
  ret: z.string().min(1, "travel dates"),
});

describe("getMissingFields", () => {
  test("is empty when the values pass the schema", () => {
    expect(
      getMissingFields(schema, {
        office: "Broadway",
        phone: "555",
        depart: "2026-12-01",
        ret: "2026-12-05",
      }),
    ).toEqual([]);
  });

  test("lists the messages in schema order", () => {
    expect(
      getMissingFields(schema, {
        office: "",
        phone: "",
        depart: "2026-12-01",
        ret: "2026-12-05",
      }),
    ).toEqual(["office", "phone"]);
  });

  test("lists a message shared by two fields once", () => {
    expect(
      getMissingFields(schema, {
        office: "Broadway",
        phone: "555",
        depart: "",
        ret: "",
      }),
    ).toEqual(["travel dates"]);
  });
});
