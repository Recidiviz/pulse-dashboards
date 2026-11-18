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

import { isDemoMode } from "~client-env-utils";

import { collectionNameForCurrentEnv } from "../collectionNames";

vi.mock("~client-env-utils");

describe("collectionNameForCurrentEnv", () => {
  describe("live mode", () => {
    beforeEach(() => {
      vi.mocked(isDemoMode).mockReturnValue(false);
    });

    test("collection key", () => {
      expect(collectionNameForCurrentEnv({ key: "residents" }, false, {})).toBe(
        "residents",
      );
    });

    test("raw name", () => {
      expect(collectionNameForCurrentEnv({ raw: "foo" }, false, {})).toBe(
        "foo",
      );
    });
  });

  describe("demo mode", () => {
    beforeEach(() => {
      vi.mocked(isDemoMode).mockReturnValue(true);
    });

    test("collection key", () => {
      expect(collectionNameForCurrentEnv({ key: "residents" }, false, {})).toBe(
        "DEMO_residents",
      );
    });

    test("raw name", () => {
      expect(collectionNameForCurrentEnv({ raw: "foo" }, false, {})).toBe(
        "DEMO_foo",
      );
    });
  });

  describe("pen test accounts", () => {
    beforeEach(() => {
      vi.mocked(isDemoMode).mockReturnValue(false);
    });

    test("collection key", () => {
      expect(
        collectionNameForCurrentEnv({ key: "residents" }, false, {
          forceWorkflowsDemoData: true,
        }),
      ).toBe("DEMO_residents");
    });

    test("raw name", () => {
      expect(
        collectionNameForCurrentEnv({ raw: "foo" }, false, {
          forceWorkflowsDemoData: true,
        }),
      ).toBe("DEMO_foo");
    });
  });

  describe("PII masking", () => {
    describe("demo mode disabled", () => {
      beforeEach(() => {
        vi.mocked(isDemoMode).mockReturnValue(false);
      });

      test("clients collection key gets pseudonymized when shouldMaskPII is true", () => {
        expect(collectionNameForCurrentEnv({ key: "clients" }, true, {})).toBe(
          "PSEUDONYMIZED_clients",
        );
      });

      test("residents collection key gets pseudonymized when shouldMaskPII is true", () => {
        expect(
          collectionNameForCurrentEnv({ key: "residents" }, true, {}),
        ).toBe("PSEUDONYMIZED_residents");
      });

      test("clients collection raw name gets pseudonymized when shouldMaskPII is true", () => {
        expect(collectionNameForCurrentEnv({ raw: "clients" }, true, {})).toBe(
          "PSEUDONYMIZED_clients",
        );
      });

      test("residents collection raw name gets pseudonymized when shouldMaskPII is true", () => {
        expect(
          collectionNameForCurrentEnv({ raw: "residents" }, true, {}),
        ).toBe("PSEUDONYMIZED_residents");
      });

      test("collection key without a pseudonymized version is not pseudonymized", () => {
        expect(
          collectionNameForCurrentEnv({ key: "locations" }, true, {}),
        ).toBe("locations");
      });

      test("collection raw name without a pseudonymized version is not pseudonymized", () => {
        expect(
          collectionNameForCurrentEnv({ key: "locations" }, true, {}),
        ).toBe("locations");
      });

      test("collection not pseudonymized when shouldMaskPII false", () => {
        expect(collectionNameForCurrentEnv({ key: "clients" }, false, {})).toBe(
          "clients",
        );
      });

      test("collection pseudonymized when missing user metadata", () => {
        expect(
          collectionNameForCurrentEnv({ key: "clients" }, true, undefined),
        ).toBe("PSEUDONYMIZED_clients");
      });

      test("collection pseudonymized when forceWorkflowsDemoData is false", () => {
        expect(
          collectionNameForCurrentEnv({ key: "clients" }, true, {
            forceWorkflowsDemoData: false,
          }),
        ).toBe("PSEUDONYMIZED_clients");
      });

      test("uses demo data instead of pseudonymized data when forceWorkflowsDemoData is true", () => {
        expect(
          collectionNameForCurrentEnv({ key: "clients" }, true, {
            forceWorkflowsDemoData: true,
          }),
        ).toBe("DEMO_clients");
      });
    });

    describe("demo mode enabled", () => {
      beforeEach(() => {
        vi.mocked(isDemoMode).mockReturnValue(true);
      });

      test("uses demo data instead of pseudonymized data", () => {
        expect(
          collectionNameForCurrentEnv({ key: "residents" }, true, undefined),
        ).toBe("DEMO_residents");
      });
    });
  });
});
