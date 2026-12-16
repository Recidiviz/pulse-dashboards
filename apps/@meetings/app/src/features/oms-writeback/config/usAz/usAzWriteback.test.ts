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

import { getMissingFields } from "../../lib/getMissingFields";
import type { OmsWriteContext } from "../../model/types";
import { usAzFormSchema, type UsAzFormValues } from "./schema";
import { buildUsAzRequest, usAzPersonExternalId } from "./usAzWriteback";

const person: OmsWriteContext["person"] = {
  stableExternalId: { id: "stable-123", type: "US_AZ_PERSON_ID" },
  displayExternalId: { id: "A123456", type: null },
};

const ctx: OmsWriteContext = {
  caseNote: "Met at the office. Discussed the job search.",
  personType: "client",
  person,
  staffExternalId: "STAFF-42",
  meetingId: "meeting-1",
  // Local time, so the expected string doesn't depend on the test's time zone.
  meetingStartedAt: new Date(2026, 10, 12, 10, 5, 9),
};

describe("usAzPersonExternalId", () => {
  test("uses the display ID with the ADC number type", () => {
    expect(usAzPersonExternalId(person)).toEqual({
      id: "A123456",
      type: "US_AZ_ADC_NUMBER",
    });
  });
});

describe("usAzFormSchema missing fields", () => {
  const usAzMissingFields = (values: UsAzFormValues) =>
    getMissingFields(usAzFormSchema, values);

  test("lists both fields when the form is empty", () => {
    expect(usAzMissingFields({ contactCodes: [], noteType: null })).toEqual([
      "a contact code",
      "note type",
    ]);
  });

  test("lists only the contact code when the note type is set", () => {
    expect(
      usAzMissingFields({ contactCodes: [], noteType: "Office Visit" }),
    ).toEqual(["a contact code"]);
  });

  test("lists only the note type when a contact code is set", () => {
    expect(
      usAzMissingFields({ contactCodes: ["Office"], noteType: null }),
    ).toEqual(["note type"]);
  });

  test("is empty when the form is filled", () => {
    expect(
      usAzMissingFields({ contactCodes: ["Office"], noteType: "Office Visit" }),
    ).toEqual([]);
  });
});

describe("buildUsAzRequest", () => {
  test("builds the contact note body pulse-data expects", () => {
    expect(
      buildUsAzRequest(ctx, {
        contactCodes: ["Phone", "Face to Face"],
        noteType: "Office Visit",
      }),
    ).toEqual({
      stateCode: "US_AZ",
      personExternalId: "A123456",
      personExternalIdType: "US_AZ_ADC_NUMBER",
      staffId: "STAFF-42",
      staffIdType: "US_AZ_PERSON_ID",
      contactNoteDateTime: "2026-11-12T10:05:09",
      idempotencyKey: "meetings-meeting-1",
      contactCodes: ["Phone", "Face to Face"],
      noteType: "Office Visit",
      noteBody: "Met at the office. Discussed the job search.",
    });
  });

  test("keeps contact codes in the order they were picked", () => {
    const request = buildUsAzRequest(ctx, {
      contactCodes: ["Text Message", "Attempt", "Office"],
      noteType: "Offender Contact",
    });
    expect(request.contactCodes).toEqual(["Text Message", "Attempt", "Office"]);
  });

  test("throws without a note type", () => {
    expect(() =>
      buildUsAzRequest(ctx, { contactCodes: ["Office"], noteType: null }),
    ).toThrow("A US_AZ contact note needs a note type");
  });
});
