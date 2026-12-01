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

import { addDays, subDays } from "date-fns";
import tk from "timekeeper";

import * as utils from "../formatStrings";
import { formatStateAddress, formatYearsMonthsFromNow } from "../formatStrings";

describe("formatStrings", () => {
  it("get gender from array genderValuetoLabel", () => {
    const testValueGender = "FEMALE";
    const dataAfterTest = utils.genderValueToHumanReadable(testValueGender);
    expect(dataAfterTest).toBe("Female");

    const dataErrorAfterTest = utils.genderValueToHumanReadable("White");
    expect(dataErrorAfterTest).toBe(undefined);
  });

  it("get race from  array raceValuetoLabel", () => {
    const testValueRace = "WHITE";
    const dataAfterTest = utils.raceValueToHumanReadable(testValueRace);
    expect(dataAfterTest).toBe("White");
  });

  it("to Html friendly", () => {
    const dataAfterTest = utils.toHtmlFriendly("Los Angeles");
    expect(dataAfterTest.toString()).toEqual("Los-Angeles");
  });

  it("to Html friendly with multiple spaces", () => {
    const dataAfterTest = utils.toHtmlFriendly("Los Angeles  California");
    expect(dataAfterTest.toString()).toEqual("Los-Angeles-California");
  });

  it("to Html friendly with html forbidden symbols", () => {
    const dataAfterTest = utils.toHtmlFriendly("A&P Grocery in California");
    expect(dataAfterTest.toString()).toEqual("A-P-Grocery-in-California");
  });

  it("to human readable", () => {
    const dataAfterTest = utils.toHumanReadable("Los-Angeles");
    expect(dataAfterTest.toString()).toEqual("Los Angeles");
  });

  it("toInt", () => {
    const dataForTest = "999: Lavena Banbridge";
    const dataAfterTest = utils.toInt(dataForTest);
    expect(dataAfterTest).toBe(999);

    const dataErrorAfterTest = utils.toInt("Banbridge");
    expect(dataErrorAfterTest).toBe(NaN);
  });

  it("safeToInt", () => {
    expect(utils.safeToInt("03")).toBe(3);
    expect(utils.safeToInt("03N")).toBe("03N");
    expect(utils.safeToInt("TSCL")).toBe("TSCL");
  });

  it("to title case", () => {
    const dataForTest = "LOS ANGELES";
    const dataAfterTest = utils.toTitleCase(dataForTest);
    expect(dataAfterTest).toEqual("Los Angeles");

    const dataErrorAfterTest = utils.toTitleCase("");
    expect(dataErrorAfterTest).toEqual("");
  });

  it("to title case with hyphen", () => {
    expect(utils.toTitleCase("barney rub-ble")).toEqual("Barney Rub-Ble");
  });

  it("to title case with slash", () => {
    expect(utils.toTitleCase("EITHER/or")).toEqual("Either/Or");
  });

  it("human readable title case with underscores", () => {
    const dataForTesting = "SAN_FRANCISCO_CALIFORNIA";
    const dataAfterTest = utils.humanReadableTitleCase(dataForTesting);
    expect(dataAfterTest).toEqual("San Francisco California");
  });

  it("human readable title case with hyphens", () => {
    const dataForTesting = "SAN-FRANCISCO-CALIFORNIA";
    const dataAfterTest = utils.humanReadableTitleCase(dataForTesting);
    expect(dataAfterTest).toEqual("San Francisco California");
  });

  it("human readable title case with a mix of punctuation", () => {
    const dataForTesting = "SAN_FRANCISCO-CALIFORNIA";
    const dataAfterTest = utils.humanReadableTitleCase(dataForTesting);
    expect(dataAfterTest).toEqual("San Francisco California");
  });

  it("number from officer id", () => {
    const dataForTest = "27: Patricia Mayonnaise";
    const dataAfterTest = utils.numberFromOfficerId(dataForTest);
    expect(dataAfterTest).toBe(27);
  });

  it("getFirstName when there are more than one names in fullName", () => {
    const result = utils.getFirstName("Barney Rubble");
    expect(result).toEqual("Barney");
  });

  it("getFirstName when there is only one name", () => {
    const result = utils.getFirstName("4567");
    expect(result).toEqual("4567");
  });

  it("toPossessive", () => {
    const result = utils.toPossessive("Barney");
    expect(result).toEqual("Barney's");
  });

  it("generateEmailAddress", () => {
    const result = utils.generateEmailAddress("BRUBBLE", "bedrock.city.gov");
    expect(result).toEqual("brubble@bedrock.city.gov");
  });

  it("generateEmailAddress when there is no domain", () => {
    const result = utils.generateEmailAddress("BRUBBLE", undefined);
    expect(result).toEqual(undefined);
  });

  describe("labels formatting", () => {
    describe("getPeriodLabelFromMetricPeriodMonthsFilter", () => {
      it("formats the months label correctly", () => {
        const testDate = new Date("2020-02-14T11:01:58.135Z");
        tk.freeze(testDate);

        const periodMonth =
          utils.getPeriodLabelFromMetricPeriodMonthsFilter(12);
        expect(periodMonth).toBe("3/1/2019 to present");

        const emptyPeriodMonth =
          utils.getPeriodLabelFromMetricPeriodMonthsFilter(undefined);
        expect(emptyPeriodMonth).toBe("Invalid date to present");

        const incorrectPeriodMonth =
          utils.getPeriodLabelFromMetricPeriodMonthsFilter("period month");
        expect(incorrectPeriodMonth).toBe("Invalid date to present");
      });
    });

    describe("getTrailingLabelFromMetricPeriodMonthsFilter", () => {
      it("formats the trailing label for the time period correctly", () => {
        const periodMonth =
          utils.getTrailingLabelFromMetricPeriodMonthsFilter(5);
        expect(periodMonth).toBe("Last 0.4166666666666667 years");

        const emptyPeriodMonth =
          utils.getTrailingLabelFromMetricPeriodMonthsFilter(undefined);
        expect(emptyPeriodMonth).toBe("Last NaN years");

        const periodLastMonth =
          utils.getTrailingLabelFromMetricPeriodMonthsFilter("12");
        expect(periodLastMonth).toBe("Last 12 months");

        const periodCurrentMonth =
          utils.getTrailingLabelFromMetricPeriodMonthsFilter("1");
        expect(periodCurrentMonth).toBe("Current month");

        const period3Month =
          utils.getTrailingLabelFromMetricPeriodMonthsFilter("3");
        expect(period3Month).toBe("Last 3 months");

        const period6Month =
          utils.getTrailingLabelFromMetricPeriodMonthsFilter("6");
        expect(period6Month).toBe("Last 6 months");

        const period36Month =
          utils.getTrailingLabelFromMetricPeriodMonthsFilter("36");
        expect(period36Month).toBe("Last 3 years");
      });
    });

    it("correctly formats the officer label", () => {
      const officerLabel = "01 - BARNEY RUBBLE";
      const result = utils.formatOfficerLabel(officerLabel);
      expect(result).toEqual("01 - Barney Rubble");
    });

    it("returns an empty string when officer label is undefined", () => {
      const officerLabel = undefined;
      const result = utils.formatOfficerLabel(officerLabel);
      expect(result).toEqual("");
    });

    describe("#formatLargeNumber", () => {
      it("formats a number in the millions correctly", () => {
        const number = 2540001;
        const result = utils.formatLargeNumber(number);
        expect(result).toEqual("2.5M");
      });

      it("formats a number in the thousands correctly", () => {
        const number = 2501;
        const result = utils.formatLargeNumber(number);
        expect(result).toEqual("2,501");
      });

      it("formats a number in the hundreds correctly", () => {
        const number = 25;
        const result = utils.formatLargeNumber(number);
        expect(result).toEqual("25");
      });
    });

    describe("#formatDistrictLabel", () => {
      it("formats a district name with DO correctly", () => {
        const name = "BARNEY RUBBLE DO - 04";
        const result = utils.formatDistrictLabel(name);
        expect(result).toEqual("Barney Rubble DO - 04");
      });

      it("formats a district name with a - correctly", () => {
        const name = "BARNEY RUBBLE - 04";
        const result = utils.formatDistrictLabel(name);
        expect(result).toEqual("Barney Rubble - 04");
      });

      it("formats a district name without a -", () => {
        const name = "BBDFLT";
        const result = utils.formatDistrictLabel(name);
        expect(result).toEqual(name);
      });
    });
  });

  describe("toNumber", () => {
    it("returns an integer given a valid string value", () => {
      expect(utils.toNumber("12")).toBe(12);
    });

    it("returns the null if it is not a number", () => {
      expect(utils.toNumber("1b2")).toBeNull();
    });
  });

  describe("formatPercent", () => {
    it("preserves negative numbers when passed true", () => {
      expect(utils.formatPercent(-5, true)).toBe("-5%");
    });

    it("formats percentage as an absolute value when not passed true", () => {
      expect(utils.formatPercent(-5)).toBe("5%");
    });
  });

  describe("encrypting and decrypting strings", () => {
    beforeEach(() => {
      process.env = Object.assign(process.env, {
        VITE_CRYPTO_PASSPHRASE: "secret passphrase",
      });
    });

    it("enprypting then decrypting returns the same plainText string", () => {
      const plainText = "string to encrypt";
      const encrypted = utils.encrypt(plainText);
      expect(utils.decrypt(encrypted)).toBe(plainText);
    });

    it("encrypts and decrypts a string with special characters", () => {
      const plainText = "string_to_encrypt,##*/";
      const encrypted = utils.encrypt(plainText);
      expect(utils.decrypt(encrypted)).toBe(plainText);
    });
  });

  it("convert curly quotes to straight", () => {
    const withCurlyQuotes = "“ ” ‘ ’";
    const result = utils.convertCurlyQuotesToStraight(withCurlyQuotes);
    expect(result).toEqual("\" \" ' '");
  });

  describe("formatNameLastFirst", () => {
    const fullName = {
      givenNames: "Barney",
      middleNames: "Xavier",
      surname: "Rubble",
    };
    it("formats a full name correctly", () => {
      expect(utils.formatNameLastFirst(fullName)).toBe("Rubble, Barney X.");
    });

    it("formats a name without a middle name correctly", () => {
      const name = { ...fullName };
      delete name.middleNames;
      expect(utils.formatNameLastFirst(name)).toBe("Rubble, Barney");
    });

    it("formats a name without a middle or first name correctly", () => {
      const name = { ...fullName };
      delete name.middleNames;
      delete name.givenNames;
      expect(utils.formatNameLastFirst(name)).toBe("Rubble, N/A");
    });

    it("formats a name without a surname correctly", () => {
      const name = { ...fullName };
      delete name.surname;
      expect(utils.formatNameLastFirst(name)).toBe("Unknown, Barney X.");
    });

    it("formats an empty name correctly", () => {
      expect(utils.formatNameLastFirst({})).toBe("Unknown, N/A");
    });
  });

  describe("formatNameLastFirstMiddle", () => {
    it("keeps the full middle name after the given name", () => {
      expect(
        utils.formatNameLastFirstMiddle({
          givenNames: "Barney",
          middleNames: "Xavier",
          surname: "Rubble",
        }),
      ).toBe("Rubble, Barney Xavier");
    });

    it("drops the comma when there is no surname", () => {
      expect(
        utils.formatNameLastFirstMiddle({
          givenNames: "Barney",
          middleNames: "Xavier",
        }),
      ).toBe("Barney Xavier");
    });

    it("drops the comma when there is only a surname", () => {
      expect(utils.formatNameLastFirstMiddle({ surname: "Rubble" })).toBe(
        "Rubble",
      );
    });
  });

  describe("splitAuth0UserName", () => {
    it("Handles 'First Last'", () => {
      expect(utils.splitAuth0UserName("First Last")).toStrictEqual({
        firstName: "First",
        lastName: "Last",
      });
    });

    it("Handles 'Last, First'", () => {
      expect(utils.splitAuth0UserName("Last, First")).toStrictEqual({
        firstName: "First",
        lastName: "Last",
      });
    });

    it("Handles 'Last, First Middle'", () => {
      expect(utils.splitAuth0UserName("Last, First Middle")).toStrictEqual({
        firstName: "First Middle",
        lastName: "Last",
      });
    });

    it("Handles 'First Middle Last'", () => {
      expect(utils.splitAuth0UserName("First Middle Last")).toStrictEqual({
        firstName: "First Middle",
        lastName: "Last",
      });
    });
  });

  describe("formatDateMonthYear", () => {
    it("returns the same string regardless of the day of the month", () => {
      const expectedRes = "Apr 2031";
      expect(utils.formatWorkflowsDateMonthYear(new Date(2031, 3, 1))).toEqual(
        expectedRes,
      );
      expect(utils.formatWorkflowsDateMonthYear(new Date(2031, 3, 12))).toEqual(
        expectedRes,
      );
      expect(utils.formatWorkflowsDateMonthYear(new Date(2031, 3, 30))).toEqual(
        expectedRes,
      );
    });
  });

  describe("formatISODateString", () => {
    it("formats an ISO date as a short date by default", () => {
      expect(utils.formatISODateString("2024-06-12")).toBe("6/12/24");
    });

    it("formats an ISO date with a pattern, on the same day", () => {
      expect(utils.formatISODateString("2024-06-12", "MM/dd/yyyy")).toBe(
        "06/12/2024",
      );
    });
  });

  describe("formatWorkflowsDateString", () => {
    beforeEach(() => {
      // the test setup configures UTC by default, which would mask a date-only
      // string being read as UTC midnight
      vi.stubEnv("TZ", "America/Chicago");
    });

    it("shows a date-only string on the same calendar day", () => {
      expect(utils.formatWorkflowsDateString("2025-01-01")).toBe("Jan 1, 2025");
    });

    it("formats a full timestamp in the local time zone", () => {
      expect(utils.formatWorkflowsDateString("2025-01-01T03:00:00Z")).toBe(
        "Dec 31, 2024",
      );
    });

    it("returns the fallback for a missing or unparseable value", () => {
      expect(utils.formatWorkflowsDateString(undefined, "Not set")).toBe(
        "Not set",
      );
      expect(utils.formatWorkflowsDateString("not a date", "Not set")).toBe(
        "Not set",
      );
    });
  });

  describe("formatYearsMonthsFromNow", () => {
    const TEST_DATE = new Date(2022, 2, 2);

    beforeEach(() => {
      tk.freeze(TEST_DATE);
    });

    it("rounds to years, months", () => {
      let res = formatYearsMonthsFromNow(new Date(2023, 3, 2));
      expect(res).toEqual("1 year, 1 month");

      res = formatYearsMonthsFromNow(new Date(2023, 3, 17));
      expect(res).toEqual("1 year, 1 month");
    });

    it("deals with dates in the past", () => {
      const res = formatYearsMonthsFromNow(new Date(2021, 1, 1));
      expect(res).toEqual("1 year, 1 month");
    });

    it("just shows years when no month offset", () => {
      let res = formatYearsMonthsFromNow(new Date(2023, 2, 2));
      expect(res).toEqual("1 year");

      res = formatYearsMonthsFromNow(new Date(2037, 2, 28));
      expect(res).toEqual("15 years");
    });

    it("just shows months when under a year remaining", () => {
      let res = formatYearsMonthsFromNow(new Date(2022, 5, 2));
      expect(res).toEqual("3 months");

      res = formatYearsMonthsFromNow(new Date(2022, 3, 2));
      expect(res).toEqual("1 month");

      res = formatYearsMonthsFromNow(new Date(2023, 2, 1));
      expect(res).toEqual("11 months");
    });
  });

  describe("formatDaysToYearsMonthsPast", () => {
    const TEST_DATE = new Date(2022, 2, 2);

    beforeEach(() => {
      tk.freeze(TEST_DATE);
    });

    it("rounds to years, months", () => {
      let res = utils.formatDaysToYearsMonthsPast(385);
      expect(res).toEqual("1 year");

      res = utils.formatDaysToYearsMonthsPast(412);
      expect(res).toEqual("1 year, 1 month");
    });

    it("uses just months for less than a year", () => {
      let res = utils.formatDaysToYearsMonthsPast(100);
      expect(res).toEqual("3 months");

      res = utils.formatDaysToYearsMonthsPast(102);
      expect(res).toEqual("3 months");
    });
  });

  describe("generateSerialListString", () => {
    const names = ["Walter Harris", "Jack Hernandez", "Casey Ramirez"];

    it("generates correct string for a single name", () => {
      const result = utils.generateSerialListString(names.slice(0, 1));
      expect(result).toEqual("Walter Harris");
    });

    it("generates correct string for two names", () => {
      const result = utils.generateSerialListString(names.slice(0, 2));
      expect(result).toEqual("Walter Harris and Jack Hernandez");
    });

    it("generates correct string for more than two names", () => {
      const result = utils.generateSerialListString(names);
      expect(result).toEqual(
        "Walter Harris, Jack Hernandez, and Casey Ramirez",
      );
    });
  });
  describe("formatDollarAmount", () => {
    it("format dollar amount within a sentence rounded to two decimal places", () => {
      const originalString = "Unpaid balance of $503.09834917";
      const result = utils.formatDollarAmount(originalString);
      expect(result).toEqual("Unpaid balance of $503.10");
    });

    it("format dollar amount within a sentence with no decimals", () => {
      const originalString = "Unpaid balance of $90";
      const result = utils.formatDollarAmount(originalString);
      expect(result).toEqual("Unpaid balance of $90");
    });
  });

  describe("htmlStringToString", () => {
    it("replaces <br> with new line", () => {
      const originalString = "submitted on DATE<br> by: PERSON<BR>";
      const result = utils.htmlStringToString(originalString);
      expect(result).toMatchInlineSnapshot(`
        "submitted on DATE
         by: PERSON
        "
      `);
    });

    it("replaces nbsp with space", () => {
      const originalString = "submitted on DATE&nbsp;by: PERSON";
      const result = utils.htmlStringToString(originalString);
      expect(result).toEqual("submitted on DATE by: PERSON");
    });

    it("removes leading and trailing quotes", () => {
      const originalString = `"submitted on DATE by: PERSON"`;
      const result = utils.htmlStringToString(originalString);
      expect(result).toEqual("submitted on DATE by: PERSON");
    });

    it("replaces <p> tags with empty string", () => {
      const originalString = "submitted on DATE, <p>by: PERSON</p>";
      const result = utils.htmlStringToString(originalString);
      expect(result).toEqual("submitted on DATE, by: PERSON");
    });
  });

  describe("appendDateSuffixIfMissing", () => {
    const { appendDateSuffixIfMissing } = utils;

    // labels that already contain “Date” should stay the same
    test.each([
      ["Termination Date", "Termination Date"],
      ["termination DATE", "termination DATE"],
      ["Date", "Date"],
      ["Date of Termination", "Date of Termination"],
    ])("does not change '%s'", (input, expected) => {
      expect(appendDateSuffixIfMissing(input)).toBe(expected);
    });

    // labels lacking “Date” get “ Date” appended
    test.each([
      ["Termination", "Termination Date"],
      ["End", "End Date"],
      ["SomethingWithDateInBetween Date", "SomethingWithDateInBetween Date"],
    ])("appends 'Date' suffix to '%s'", (input, expected) => {
      expect(appendDateSuffixIfMissing(input)).toBe(expected);
    });

    // preserves casing of the word “date”
    test.each([
      ["end", "end date"],
      ["END", "END DATE"],
      ["End", "End Date"],
    ])("matches casing for '%s'", (input, expected) => {
      expect(appendDateSuffixIfMissing(input)).toBe(expected);
    });
  });

  describe("formatStateAddress", () => {
    it("handles normal addresses", () => {
      expect(
        formatStateAddress("123 MAIN ST, ANYTOWN, TX 12345"),
      ).toMatchInlineSnapshot(`"123 Main St, Anytown, TX 12345"`);
      expect(
        formatStateAddress("2 SOME LONG AVENUE, LONGER CITY NAME, TX 12345"),
      ).toMatchInlineSnapshot(
        `"2 Some Long Avenue, Longer City Name, TX 12345"`,
      );
      expect(
        formatStateAddress("99 COUNTY HWY 999 ANYTOWN TX 12345"),
      ).toMatchInlineSnapshot(`"99 County Hwy 999 Anytown TX 12345"`);
      expect(
        formatStateAddress("100 FM 100 ANYTOWN TX 12345"),
      ).toMatchInlineSnapshot(`"100 FM 100 Anytown TX 12345"`);
      expect(
        formatStateAddress("1000 5TH DRIVE APT#123, ANYTOWN, TX, 12345"),
      ).toMatchInlineSnapshot(`"1000 5th Drive Apt#123, Anytown, Tx, 12345"`);
    });

    it("reformats ZIP codes at the end of addresses", () => {
      expect(
        formatStateAddress("123 MAIN ST, ANYTOWN, TX 123450000"),
      ).toMatchInlineSnapshot(`"123 Main St, Anytown, TX 12345"`);
      expect(
        formatStateAddress("123 MAIN ST, ANYTOWN, TX 12345-6789"),
      ).toMatchInlineSnapshot(`"123 Main St, Anytown, TX 12345"`);
    });

    it("removes pipes", () => {
      expect(
        formatStateAddress("123 MAIN ST|APT#3, ANYTOWN, TX 12345"),
      ).not.toContain("|");
    });

    it("capitalizes state abreviations", () => {
      expect(
        formatStateAddress("123 MAIN ST|APT#3, ANYTOWN, id 12345"),
      ).toMatchInlineSnapshot(`"123 Main St, Apt#3, Anytown, ID 12345"`);

      expect(
        formatStateAddress("123 MAIN ST|APT#3, ANYTOWN, Tx 12345"),
      ).toMatchInlineSnapshot(`"123 Main St, Apt#3, Anytown, TX 12345"`);
    });

    it("removes words before the first all-numbers word", () => {
      expect(
        formatStateAddress(
          "FAKE NAME APARTMENTS, 123 MAIN ST, ANYTOWN, TX 12345",
        ),
      ).toMatchInlineSnapshot(`"123 Main St, Anytown, TX 12345"`);

      expect(
        formatStateAddress("ABC123 HOMES #456, 123 MAIN ST, ANYTOWN, TX 12345"),
      ).toMatchInlineSnapshot(`"123 Main St, Anytown, TX 12345"`);

      expect(
        formatStateAddress(
          "1ST STEP SOLUTIONS, 123 MAIN ST, ANYTOWN, TX 12345",
        ),
      ).toMatchInlineSnapshot(`"123 Main St, Anytown, TX 12345"`);

      expect(
        formatStateAddress("EXAMPLE'S RV PARK 123 MAIN ST, ANYTOWN, TX 12345"),
      ).toMatchInlineSnapshot(`"123 Main St, Anytown, TX 12345"`);
    });

    it("adds spaces only where needed after periods and commas", () => {
      expect(
        formatStateAddress("123 S.MAIN ST, ANYTOWN, TX 12345"),
      ).toMatchInlineSnapshot(`"123 S. Main St, Anytown, TX 12345"`);

      expect(
        formatStateAddress("123 S. MAIN ST., ANYTOWN, TX 12345"),
      ).toMatchInlineSnapshot(`"123 S. Main St., Anytown, TX 12345"`);
    });

    it("removes phone numbers in different formats", () => {
      // all of these are present in our TX data
      expect(
        formatStateAddress("123 MAIN ST 555 555 5555 ANYTOWN, TX 12345"),
      ).toMatchInlineSnapshot(`"123 Main St Anytown, TX 12345"`);
      expect(
        formatStateAddress("123 MAIN ST 555.555.5555 ANYTOWN, TX 12345"),
      ).toMatchInlineSnapshot(`"123 Main St Anytown, TX 12345"`);
      expect(
        formatStateAddress("123 MAIN ST #555.555.5555 ANYTOWN, TX 12345"),
      ).toMatchInlineSnapshot(`"123 Main St Anytown, TX 12345"`);
      expect(
        formatStateAddress("123 MAIN ST 555/555/5555 ANYTOWN, TX 12345"),
      ).toMatchInlineSnapshot(`"123 Main St Anytown, TX 12345"`);
      expect(
        formatStateAddress("123 MAIN ST, 5555555555, ANYTOWN, TX 12345"),
      ).toMatchInlineSnapshot(`"123 Main St, Anytown, TX 12345"`);
      expect(
        formatStateAddress("123 MAIN ST, 1 555 555 5555, ANYTOWN, TX 12345"),
      ).toMatchInlineSnapshot(`"123 Main St, Anytown, TX 12345"`);
      expect(
        formatStateAddress("123 MAIN ST, #555-555-5555, ANYTOWN, TX 12345"),
      ).toMatchInlineSnapshot(`"123 Main St, Anytown, TX 12345"`);
      expect(
        formatStateAddress("123 MAIN ST, CELL#555-555-5555, ANYTOWN, TX 12345"),
      ).toMatchInlineSnapshot(`"123 Main St, Anytown, TX 12345"`);
    });

    it("removes multiple phone numbers when multiple are present", () => {
      // multiple phone numbers
      expect(
        formatStateAddress(
          "123 MAIN ST, 555-555-5555/555-555-5555, ANYTOWN, TX 12345",
        ),
      ).toMatchInlineSnapshot(`"123 Main St, Anytown, TX 12345"`);
      expect(
        formatStateAddress(
          "123 MAIN ST, 555-555-5555/555-555-5555 555.555.5555, ANYTOWN, TX 12345",
        ),
      ).toMatchInlineSnapshot(`"123 Main St, Anytown, TX 12345"`);

      expect(
        formatStateAddress(
          "123 MAIN ST, MOM 555 555 5555 BROTHER 555 555 5555, ANYTOWN, TX 12345",
        ),
      ).toMatchInlineSnapshot(`"123 Main St, Mom Brother Anytown, TX 12345"`);
    });
  });

  describe("formatDateRange", () => {
    it("formats short duration (< 6 months) with months and days", () => {
      const start = new Date("2024-01-01");
      const end = new Date("2024-03-15");
      const result = utils.formatDateRange(start, end);
      expect(result).toBe("2 months and 14 days");
    });

    it("formats longer duration (>= 6 months) with years and months", () => {
      const start = new Date("2023-01-01");
      const end = new Date("2024-03-01");
      const result = utils.formatDateRange(start, end);
      expect(result).toBe("1 year and 2 months");
    });

    it("formats same-day duration", () => {
      const start = new Date("2024-01-01");
      const end = new Date("2024-01-01");
      const result = utils.formatDateRange(start, end);
      // date-fns formatDuration returns empty string for zero duration
      expect(result).toBe("");
    });

    it("handles reversed dates (end before start)", () => {
      const start = new Date("2024-03-15");
      const end = new Date("2024-01-01");
      const result = utils.formatDateRange(start, end);
      expect(result).toBe("2 months and 14 days");
    });
  });

  describe("formatDueDateFromToday", () => {
    // Fixed reference date so the optional `today` arg keeps every assertion
    // deterministic; the function defaults to `new Date()` for production use.
    const today = new Date(2026, 4, 22, 12, 0, 0); // 2026-05-22 noon

    it('returns "today" when dueDate is the same calendar day', () => {
      expect(utils.formatDueDateFromToday(today, today)).toBe("today");
      // Even with a different time-of-day on the same calendar day.
      expect(
        utils.formatDueDateFromToday(new Date(2026, 4, 22, 0, 0, 0), today),
      ).toBe("today");
    });

    it('returns "X days ago" for recent past dates', () => {
      expect(utils.formatDueDateFromToday(subDays(today, 1), today)).toBe(
        "1 day ago",
      );
      expect(utils.formatDueDateFromToday(subDays(today, 7), today)).toBe(
        "7 days ago",
      );
    });

    it("rolls up older past dates into months and years", () => {
      expect(utils.formatDueDateFromToday(subDays(today, 30), today)).toBe(
        "1 month ago",
      );
      expect(utils.formatDueDateFromToday(subDays(today, 480), today)).toBe(
        "1 year ago",
      );
      expect(utils.formatDueDateFromToday(subDays(today, 908), today)).toBe(
        "2 years ago",
      );
    });

    it('returns "in Y days" for near-future dates', () => {
      expect(utils.formatDueDateFromToday(addDays(today, 1), today)).toBe(
        "in 1 day",
      );
      expect(utils.formatDueDateFromToday(addDays(today, 5), today)).toBe(
        "in 5 days",
      );
    });

    it("rolls up further-future dates into months", () => {
      expect(utils.formatDueDateFromToday(addDays(today, 60), today)).toBe(
        "in 2 months",
      );
    });

    it("uses singular vs plural correctly", () => {
      expect(utils.formatDueDateFromToday(subDays(today, 1), today)).toContain(
        "1 day ",
      );
      expect(utils.formatDueDateFromToday(subDays(today, 2), today)).toContain(
        "2 days ",
      );
      expect(utils.formatDueDateFromToday(addDays(today, 1), today)).toContain(
        "1 day",
      );
      expect(utils.formatDueDateFromToday(addDays(today, 2), today)).toContain(
        "2 days",
      );
    });
  });
});
