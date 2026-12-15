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

import { captureException, flush, type Scope, withScope } from "@sentry/node";

import { DataImportError } from "~data-import-plugin/common/errors";
import { reportDataImportError } from "~data-import-plugin/common/reportDataImportError";
import { runImportJob } from "~data-import-plugin/common/runImportJob";

// @sentry/node is mocked in the shared test setup
const scope = {
  setTags: vi.fn(),
  setFingerprint: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(withScope).mockImplementation(((callback: (s: Scope) => void) =>
    callback(scope as unknown as Scope)) as typeof withScope);
  vi.mocked(flush).mockResolvedValue(true);
  vi.spyOn(console, "error").mockImplementation(vi.fn());
  vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("runImportJob", () => {
  it("does nothing more when the import succeeds", async () => {
    await runImportJob(() => Promise.resolve());

    expect(captureException).not.toHaveBeenCalled();
    expect(process.exit).not.toHaveBeenCalled();
  });

  it("reports a failed import, then exits with a failure code once events are sent", async () => {
    const error = new DataImportError("US_XX", [
      {
        kind: "unexpected",
        file: "a.json",
        message: "a failed",
        cause: new Error("a"),
      },
      {
        kind: "unexpected",
        file: "b.json",
        message: "b failed",
        cause: new Error("b"),
      },
    ]);

    await runImportJob(() => Promise.reject(error));

    expect(captureException).toHaveBeenCalledTimes(2);
    expect(flush).toHaveBeenCalled();
    expect(process.exit).toHaveBeenCalledWith(1);
    expect(vi.mocked(flush).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(process.exit).mock.invocationCallOrder[0],
    );
  });

  it("rethrows any other error without reporting it", async () => {
    const error = new Error("Missing state code environment variable");

    await expect(runImportJob(() => Promise.reject(error))).rejects.toBe(error);

    expect(captureException).not.toHaveBeenCalled();
    expect(process.exit).not.toHaveBeenCalled();
  });
});

describe("reportDataImportError", () => {
  const capturedErrors = () =>
    vi.mocked(captureException).mock.calls.map(([e]) => e as Error);

  it("reports each kind of line problem in a file separately, with the lines that have it", () => {
    reportDataImportError(
      new DataImportError("US_XX", [
        {
          kind: "lineParse",
          file: "resident.json",
          message: "Errors from resident.json",
          lineErrors: [
            {
              message: "line 1",
              issueSignatures: ["invalid_type:tabletUserId"],
            },
            {
              message: "line 2",
              issueSignatures: ["invalid_type:tabletUserId", "custom:(root)"],
            },
            {
              message: "line 3",
              issueSignatures: ["invalid_type:tabletUserId"],
            },
          ],
        },
      ]),
    );

    expect(captureException).toHaveBeenCalledTimes(2);

    expect(scope.setTags).toHaveBeenNthCalledWith(1, {
      state_code: "US_XX",
      file: "resident.json",
      failure_kind: "lineParse",
      issue_signature: "custom:(root)",
    });
    expect(scope.setFingerprint).toHaveBeenNthCalledWith(1, [
      "data-import-line-parse",
      "US_XX",
      "resident.json",
      "custom:(root)",
    ]);
    expect(capturedErrors()[0].name).toBe("DataImportLineParseError");
    expect(capturedErrors()[0].message).toBe(
      "US_XX resident.json: custom:(root) (1 row)\nline 2",
    );

    expect(scope.setFingerprint).toHaveBeenNthCalledWith(2, [
      "data-import-line-parse",
      "US_XX",
      "resident.json",
      "invalid_type:tabletUserId",
    ]);
    expect(capturedErrors()[1].message).toBe(
      "US_XX resident.json: invalid_type:tabletUserId (3 rows)\nline 1\nline 2\nline 3",
    );
  });

  it("counts a row once for a problem it reports more than once", () => {
    reportDataImportError(
      new DataImportError("US_XX", [
        {
          kind: "lineParse",
          file: "resident.json",
          message: "Errors from resident.json",
          lineErrors: [
            {
              message: "line 1",
              issueSignatures: [
                "invalid_type:items.*.date",
                "invalid_type:items.*.date",
              ],
            },
          ],
        },
      ]),
    );

    expect(captureException).toHaveBeenCalledTimes(1);
    expect(capturedErrors()[0].message).toBe(
      "US_XX resident.json: invalid_type:items.*.date (1 row)\nline 1",
    );
  });

  it("reports a file that failed outright with its original error", () => {
    const cause = new Error("database unavailable");

    reportDataImportError(
      new DataImportError("US_XX", [
        {
          kind: "unexpected",
          file: "facility.json",
          message: "Unexpected error importing facility.json",
          cause,
        },
      ]),
    );

    expect(scope.setTags).toHaveBeenCalledWith({
      state_code: "US_XX",
      file: "facility.json",
      failure_kind: "unexpected",
    });
    expect(scope.setFingerprint).toHaveBeenCalledWith([
      "{{ default }}",
      "US_XX",
      "facility.json",
    ]);
    expect(captureException).toHaveBeenCalledWith(cause);
  });
});
