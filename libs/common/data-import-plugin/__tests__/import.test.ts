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

import { describe, expect, test } from "vitest";
import { z } from "zod";

import { getIssueSignatures } from "~data-import-plugin/common/errors";
import { DataImportError, ImportHandler } from "~data-import-plugin/index";
import {
  FILE_ONE,
  FILE_THREE,
  FILE_TWO,
  TEST_BUCKET,
  TEST_STATE_CODE,
} from "~data-import-plugin/test/common/constants";
import { arrayToJsonLines } from "~data-import-plugin/test/common/utils";
import {
  contextProcessorThree,
  dataProcessorOne,
  dataProcessorThree,
  dataProcessorTwo,
  fileThreeLoadFn,
  importHandler,
  mockStorageSingleton,
  rowIdImportHandler,
  testGetPrismaClientForStateCode,
} from "~data-import-plugin/test/setup";
import { fileThreeSchema } from "~data-import-plugin/test/setup/constants";

const VALID_ROW = { id: "1", testFieldThree: "testing-field" };
const OTHER_VALID_ROW = { id: "3", testFieldThree: "testing-field" };
const INVALID_ROW = { id: "2" };

async function saveFileThree(rows: object[]) {
  await mockStorageSingleton
    .bucket(TEST_BUCKET)
    .file(`${TEST_STATE_CODE}/${FILE_THREE}`)
    .save(arrayToJsonLines(rows));
}

describe("import", () => {
  test("should throw error if state code is invalid", async () => {
    await expect(importHandler.import("wrong-state-code")).rejects.toThrow(
      "Unsupported state code: wrong-state-code",
    );
  });

  test("should throw error if data is not parsable but continue with rest of the file", async () => {
    await mockStorageSingleton
      .bucket(TEST_BUCKET)
      .file(`${TEST_STATE_CODE}/${FILE_ONE}`)
      .save(
        arrayToJsonLines([
          // This should fail
          {
            datapoint: "not-right",
          },
          // This should succeed
          {
            testFieldOne: "testing-field",
          },
        ]),
      );

    await expect(
      importHandler.import(TEST_STATE_CODE, [FILE_ONE]),
    ).rejects.toThrow(
      /Errors from file-one, bucket test-bucket, state code US_ID:\nError on line 1:\n\[/,
    );

    expect(dataProcessorOne).toHaveBeenCalledWith({
      testFieldOne: "testing-field",
    });
  });

  test("should handle files being passed", async () => {
    await mockStorageSingleton
      .bucket(TEST_BUCKET)
      .file(`${TEST_STATE_CODE}/${FILE_ONE}`)
      .save(
        arrayToJsonLines([
          {
            testFieldOne: "testing-field",
          },
        ]),
      );

    await importHandler.import(TEST_STATE_CODE, [FILE_ONE]);

    expect(dataProcessorOne).toHaveBeenCalledWith({
      testFieldOne: "testing-field",
    });

    expect(dataProcessorTwo).not.toHaveBeenCalled();
  });

  test("should load all files by default", async () => {
    await mockStorageSingleton
      .bucket(TEST_BUCKET)
      .file(`${TEST_STATE_CODE}/${FILE_ONE}`)
      .save(
        arrayToJsonLines([
          {
            testFieldOne: "testing-field",
          },
        ]),
      );

    await mockStorageSingleton
      .bucket(TEST_BUCKET)
      .file(`${TEST_STATE_CODE}/${FILE_TWO}`)
      .save(
        arrayToJsonLines([
          {
            testFieldTwo: "testing-field",
          },
        ]),
      );

    await importHandler.import(TEST_STATE_CODE);

    expect(dataProcessorOne).toHaveBeenCalledWith({
      testFieldOne: "testing-field",
    });

    expect(dataProcessorTwo).toHaveBeenCalledWith({
      testFieldTwo: "testing-field",
    });
  });
});

describe("import with getRowId", () => {
  test("reports the ids of rows that could not be parsed", async () => {
    await saveFileThree([VALID_ROW, INVALID_ROW, OTHER_VALID_ROW]);

    await expect(
      rowIdImportHandler.import(TEST_STATE_CODE, [FILE_THREE]),
    ).rejects.toThrow();

    expect(dataProcessorThree).toHaveBeenCalledWith(VALID_ROW);
    expect(dataProcessorThree).toHaveBeenCalledWith(OTHER_VALID_ROW);
    expect(contextProcessorThree).toHaveBeenCalledWith({
      skippedRowIds: ["2"],
      unidentifiedSkippedRowCount: 0,
    });
  });

  test("reports rows that could not be parsed on the last line", async () => {
    await saveFileThree([VALID_ROW, INVALID_ROW]);

    await expect(
      rowIdImportHandler.import(TEST_STATE_CODE, [FILE_THREE]),
    ).rejects.toThrow();

    expect(contextProcessorThree).toHaveBeenCalledWith({
      skippedRowIds: ["2"],
      unidentifiedSkippedRowCount: 0,
    });
  });

  test("includes the row id in the reported error", async () => {
    await saveFileThree([VALID_ROW, INVALID_ROW]);

    await expect(
      rowIdImportHandler.import(TEST_STATE_CODE, [FILE_THREE]),
    ).rejects.toThrow(/Error on line 2 \(row id 2\):\n\[/);
  });

  test("reports rows whose id could not be read", async () => {
    await saveFileThree([VALID_ROW, { testFieldThree: 42 }]);

    await expect(
      rowIdImportHandler.import(TEST_STATE_CODE, [FILE_THREE]),
    ).rejects.toThrow(
      /Error on line 2 \(row id could not be determined\):\n\[/,
    );

    expect(contextProcessorThree).toHaveBeenCalledWith({
      skippedRowIds: [],
      unidentifiedSkippedRowCount: 1,
    });
  });

  test("a getRowId that throws costs one row, not the whole file", async () => {
    const throwingHandler = new ImportHandler({
      bucket: TEST_BUCKET,
      getPrismaClientForStateCode: testGetPrismaClientForStateCode,
      filesToSchemasAndLoaderFns: {
        [FILE_THREE]: {
          schema: fileThreeSchema,
          loaderFn: fileThreeLoadFn,
          getRowId: () => {
            throw new Error("broken extractor");
          },
        },
      },
    });

    await saveFileThree([INVALID_ROW, VALID_ROW]);

    await expect(
      throwingHandler.import(TEST_STATE_CODE, [FILE_THREE]),
    ).rejects.toThrow(/row id could not be determined/);

    expect(dataProcessorThree).toHaveBeenCalledWith(VALID_ROW);
    expect(contextProcessorThree).toHaveBeenCalledWith({
      skippedRowIds: [],
      unidentifiedSkippedRowCount: 1,
    });
  });

  test("reports each file's failure with what went wrong on each line", async () => {
    await saveFileThree([
      VALID_ROW,
      INVALID_ROW,
      { testFieldThree: 42 },
      { id: "4" },
    ]);

    const error = await rowIdImportHandler
      .import(TEST_STATE_CODE, [FILE_THREE])
      .catch((e) => e);

    expect(error).toBeInstanceOf(DataImportError);
    expect(error.stateCode).toBe(TEST_STATE_CODE);
    expect(error.failures).toEqual([
      {
        kind: "lineParse",
        file: FILE_THREE,
        message: expect.stringMatching(/^Errors from file-three/),
        lineErrors: [
          {
            message: expect.stringMatching(/^Error on line 2 /),
            issueSignatures: ["invalid_type:testFieldThree"],
          },
          {
            message: expect.stringMatching(/^Error on line 3 /),
            issueSignatures: ["invalid_type:id", "invalid_type:testFieldThree"],
          },
          {
            message: expect.stringMatching(/^Error on line 4 /),
            issueSignatures: ["invalid_type:testFieldThree"],
          },
        ],
      },
    ]);
  });

  test("a line that is not valid JSON aborts the whole file", async () => {
    await mockStorageSingleton
      .bucket(TEST_BUCKET)
      .file(`${TEST_STATE_CODE}/${FILE_THREE}`)
      .save(`${JSON.stringify(VALID_ROW)}\nnot json`);

    await expect(
      rowIdImportHandler.import(TEST_STATE_CODE, [FILE_THREE]),
    ).rejects.toThrow(/Unexpected error importing file-three/);

    // the loader never gets past its data loop, so it never consumes the context
    expect(contextProcessorThree).not.toHaveBeenCalled();
  });

  test("keeps the original error of a file that fails unexpectedly", async () => {
    await mockStorageSingleton
      .bucket(TEST_BUCKET)
      .file(`${TEST_STATE_CODE}/${FILE_THREE}`)
      .save("not json");

    const error = await rowIdImportHandler
      .import(TEST_STATE_CODE, [FILE_THREE])
      .catch((e) => e);

    expect(error).toBeInstanceOf(DataImportError);
    expect(error.failures).toEqual([
      {
        kind: "unexpected",
        file: FILE_THREE,
        message: expect.stringMatching(/^Unexpected error importing/),
        cause: expect.any(Error),
      },
    ]);
  });
});

describe("getIssueSignatures", () => {
  test("describes Zod issues by code and path, without values", () => {
    const schema = z.object({
      name: z.string(),
      status: z.enum(["A", "B"]),
      items: z.array(z.object({ date: z.string() })),
    });
    const result = schema.safeParse({
      status: "SOME_VALUE",
      items: [{ date: "ok" }, { date: 1 }],
    });

    const signatures = getIssueSignatures(result.error);

    expect(signatures).toEqual([
      "invalid_type:name",
      "invalid_enum_value:status",
      "invalid_type:items.*.date",
    ]);
    expect(signatures.join()).not.toContain("SOME_VALUE");
  });

  test("labels issues with an empty path as the root", () => {
    const result = z
      .object({})
      .refine(() => false, "nope")
      .safeParse({});

    expect(getIssueSignatures(result.error)).toEqual(["custom:(root)"]);
  });

  test("describes other errors by name only", () => {
    expect(getIssueSignatures(new TypeError("some value"))).toEqual([
      "error:TypeError",
    ]);
    expect(getIssueSignatures("some value")).toEqual(["error:unknown"]);
  });
});
