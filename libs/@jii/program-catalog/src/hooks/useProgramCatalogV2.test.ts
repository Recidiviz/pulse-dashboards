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

import { renderHook } from "@testing-library/react";

import { useResidentsContext, useSingleResidentContext } from "~@jii/data";

import { useProgramCatalogV2 } from "./useProgramCatalogV2";

vi.mock("~@jii/data", async (importOriginal) => ({
  ...(await importOriginal()),
  useResidentsContext: vi.fn(),
  useSingleResidentContext: vi.fn(),
}));

type FlagValue = boolean | undefined;

function mockFlags(residentFlag: FlagValue, userFlag: FlagValue) {
  vi.mocked(useSingleResidentContext).mockReturnValue({
    residentFlags:
      residentFlag === undefined ? {} : { programCatalogV2: residentFlag },
  } as ReturnType<typeof useSingleResidentContext>);
  vi.mocked(useResidentsContext).mockReturnValue({
    residentsStore: {
      userFlags:
        userFlag === undefined ? {} : { programCatalogPreRelease: userFlag },
    },
  } as ReturnType<typeof useResidentsContext>);
}

describe("useProgramCatalogV2", () => {
  test.each<[FlagValue, FlagValue, boolean]>([
    [undefined, undefined, false],
    [undefined, false, false],
    [false, undefined, false],
    [false, false, false],
    [true, undefined, true],
    [true, false, true],
    [undefined, true, true],
    [false, true, true],
    [true, true, true],
  ])(
    "resident flag %s, user flag %s -> %s",
    (residentFlag, userFlag, expected) => {
      mockFlags(residentFlag, userFlag);

      const { result } = renderHook(() => useProgramCatalogV2());

      expect(result.current).toBe(expected);
    },
  );
});
