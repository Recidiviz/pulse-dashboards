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

import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { APPROVALS_ACTION } from "../../../constants";
import { resolveApprovalsAction, useDecisionDraft } from "../approvals.utils";

// The gate is the shared deriveApprovalsOutcome (truth table in shared); this
// pins how each outcome maps to the confirmation the CM sees.
describe("resolveApprovalsAction", () => {
  it.each([
    {
      input: { releaseDecision: "DENIED", homePlanInvestigation: null },
      expected: APPROVALS_ACTION.CLOSE_CASE,
    },
    {
      input: { releaseDecision: "GRANTED", homePlanInvestigation: "REJECTED" },
      expected: APPROVALS_ACTION.CLOSE_CASE,
    },
    {
      input: { releaseDecision: "GRANTED", homePlanInvestigation: "APPROVED" },
      expected: APPROVALS_ACTION.ADVANCE_TO_RELEASE,
    },
    {
      input: { releaseDecision: "GRANTED", homePlanInvestigation: null },
      expected: null,
    },
  ] as const)(
    "$input.releaseDecision + $input.homePlanInvestigation -> $expected",
    ({ input, expected }) => {
      expect(resolveApprovalsAction({ ...input, hasHomePlan: true })).toBe(
        expected,
      );
    },
  );
});

describe("useDecisionDraft", () => {
  it("seeds the draft from the persisted value and starts clean", () => {
    const { result } = renderHook(() => useDecisionDraft("APPROVED"));

    expect(result.current.draft).toBe("APPROVED");
    expect(result.current.isDirty).toBe(false);
  });

  it("becomes dirty once the selection differs from what is stored", () => {
    const { result } = renderHook(() => useDecisionDraft<string>(null));

    act(() => result.current.setDraft("REJECTED"));

    expect(result.current.draft).toBe("REJECTED");
    expect(result.current.isDirty).toBe(true);
  });

  it("becomes clean again when the selection is set back to the stored value", () => {
    const { result } = renderHook(() => useDecisionDraft<string>("APPROVED"));

    act(() => result.current.setDraft("REJECTED"));
    act(() => result.current.setDraft("APPROVED"));

    expect(result.current.isDirty).toBe(false);
  });

  it("re-seeds from a successful save, greying out that group's Save button", () => {
    const { result, rerender } = renderHook(
      ({ persisted }: { persisted: string | null }) =>
        useDecisionDraft(persisted),
      { initialProps: { persisted: null as string | null } },
    );
    act(() => result.current.setDraft("APPROVED"));
    expect(result.current.isDirty).toBe(true);

    rerender({ persisted: "APPROVED" });

    expect(result.current.draft).toBe("APPROVED");
    expect(result.current.isDirty).toBe(false);
  });

  it("keeps the selection on screen when a confirmation is cancelled", () => {
    // Nothing was persisted, so the draft must survive the re-render.
    const { result, rerender } = renderHook(
      ({ persisted }: { persisted: string | null }) =>
        useDecisionDraft(persisted),
      { initialProps: { persisted: null as string | null } },
    );
    act(() => result.current.setDraft("REJECTED"));

    rerender({ persisted: null });

    expect(result.current.draft).toBe("REJECTED");
    expect(result.current.isDirty).toBe(true);
  });

  it("re-seeds when the persisted value changes underneath an untouched draft", () => {
    const { result, rerender } = renderHook(
      ({ persisted }: { persisted: string | null }) =>
        useDecisionDraft(persisted),
      { initialProps: { persisted: "APPROVED" as string | null } },
    );

    rerender({ persisted: "REJECTED" });

    expect(result.current.draft).toBe("REJECTED");
    expect(result.current.isDirty).toBe(false);
  });
});
