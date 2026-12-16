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

import { renderHook } from "@testing-library/react-native";

import { usAzConfig } from "../config/usAz";
import { useOmsWritebackConfig } from "./useOmsWritebackConfig";

const mockState = {
  stateCode: "US_AZ",
  omsWritebackEnabled: true,
  activeVariants: ["meetingsWriteback"],
  email: "creator@example.com" as string | undefined,
  isSkipAuthUser: false,
};

const STAFF_EMAIL = "creator@example.com";

jest.mock("../config/usAz/UsAzForm", () => ({ UsAzForm: () => null }));

jest.mock("~@meetings/app/entities/state-code", () => ({
  useStateSelection: () => ({ stateCode: mockState.stateCode }),
}));

jest.mock("~@meetings/app/entities/agency-config", () => ({
  useCurrentAgencyConfig: () => ({
    omsWritebackEnabled: mockState.omsWritebackEnabled,
  }),
}));

jest.mock("~@meetings/app/entities/user", () => ({
  useFeatureVariants: () => ({
    isVariantActive: (variant: string) =>
      mockState.activeVariants.includes(variant),
  }),
  useUserContext: () => ({
    email: mockState.email,
    isSkipAuthUser: mockState.isSkipAuthUser,
  }),
}));

describe("useOmsWritebackConfig", () => {
  beforeEach(() => {
    mockState.stateCode = "US_AZ";
    mockState.omsWritebackEnabled = true;
    mockState.activeVariants = ["meetingsWriteback"];
    mockState.email = STAFF_EMAIL;
    mockState.isSkipAuthUser = false;
  });

  test("returns the state's config when everything is on", () => {
    const { result } = renderHook(() =>
      useOmsWritebackConfig({ personType: "client", staffEmail: STAFF_EMAIL }),
    );
    expect(result.current).toBe(usAzConfig);
  });

  test("returns null for a state with no form", () => {
    mockState.stateCode = "US_NE";
    const { result } = renderHook(() =>
      useOmsWritebackConfig({ personType: "client", staffEmail: STAFF_EMAIL }),
    );
    expect(result.current).toBeNull();
  });

  test("returns null for residents, who have no form yet", () => {
    const { result } = renderHook(() =>
      useOmsWritebackConfig({
        personType: "resident",
        staffEmail: STAFF_EMAIL,
      }),
    );
    expect(result.current).toBeNull();
  });

  test("returns null when the agency has writeback turned off", () => {
    mockState.omsWritebackEnabled = false;
    const { result } = renderHook(() =>
      useOmsWritebackConfig({ personType: "client", staffEmail: STAFF_EMAIL }),
    );
    expect(result.current).toBeNull();
  });

  test("returns null without the meetingsWriteback variant", () => {
    mockState.activeVariants = [];
    const { result } = renderHook(() =>
      useOmsWritebackConfig({ personType: "client", staffEmail: STAFF_EMAIL }),
    );
    expect(result.current).toBeNull();
  });

  test("returns null for someone who didn't create the meeting", () => {
    mockState.email = "someone-else@example.com";
    const { result } = renderHook(() =>
      useOmsWritebackConfig({ personType: "client", staffEmail: STAFF_EMAIL }),
    );
    expect(result.current).toBeNull();
  });

  test("matches the creator's email regardless of case", () => {
    mockState.email = "Creator@Example.com";
    const { result } = renderHook(() =>
      useOmsWritebackConfig({ personType: "client", staffEmail: STAFF_EMAIL }),
    );
    expect(result.current).toBe(usAzConfig);
  });

  test("lets a skip-auth user through, as the server does", () => {
    mockState.email = undefined;
    mockState.isSkipAuthUser = true;
    const { result } = renderHook(() =>
      useOmsWritebackConfig({ personType: "client", staffEmail: STAFF_EMAIL }),
    );
    expect(result.current).toBe(usAzConfig);
  });
});
