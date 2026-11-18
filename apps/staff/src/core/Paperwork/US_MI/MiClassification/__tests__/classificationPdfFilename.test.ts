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

import { classificationPdfFilename } from "../classificationPdfFilename";

describe("classificationPdfFilename", () => {
  const baseArgs = {
    lastName: "Testerson",
    prisonerNumber: "123456",
    formType: "Initial",
    date: new Date(2026, 10, 13),
    isDraft: false,
  };

  it("names a completed classification", () => {
    expect(classificationPdfFilename(baseArgs)).toBe(
      "Testerson_123456_Initial-Classification_2026-11-13.pdf",
    );
  });

  it("marks an unfinalized classification as a draft", () => {
    expect(
      classificationPdfFilename({
        ...baseArgs,
        formType: "Review",
        isDraft: true,
      }),
    ).toBe("Testerson_123456_Review-Classification_2026-11-13_DRAFT.pdf");
  });

  it("zero-pads the month and day", () => {
    expect(
      classificationPdfFilename({ ...baseArgs, date: new Date(2026, 0, 5) }),
    ).toBe("Testerson_123456_Initial-Classification_2026-01-05.pdf");
  });

  it("hyphenates a multi-word last name", () => {
    expect(
      classificationPdfFilename({ ...baseArgs, lastName: " De La  Example " }),
    ).toBe("De-La-Example_123456_Initial-Classification_2026-11-13.pdf");
  });

  it("drops characters that are not allowed in filenames", () => {
    expect(
      classificationPdfFilename({ ...baseArgs, lastName: 'Test/er:son"' }),
    ).toBe("Testerson_123456_Initial-Classification_2026-11-13.pdf");
  });
});
