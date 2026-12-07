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

import { render, screen } from "@testing-library/react-native";
import React from "react";

import { trpc } from "~@meetings/app/shared/api";

import { MeetingSidebar } from "./MeetingSidebar";

jest.mock("~@meetings/app/shared/api", () => ({
  trpc: { v1: { client: { get: { useQuery: jest.fn() } } } },
}));

let mockSupervisionOms: string | undefined;
jest.mock("~@meetings/app/shared/analytics", () => ({
  useAnalytics: () => ({ track: jest.fn() }),
}));
jest.mock("~@meetings/app/entities/agency-config", () => ({
  useAgencyConfigs: () => ({
    agencyConfigs: {
      US_XX: { labels: { supervisionOms: mockSupervisionOms } },
    },
  }),
}));
jest.mock("~@meetings/app/entities/state-code", () => ({
  useStateSelection: () => ({ stateCode: "US_XX" }),
}));
jest.mock("~@meetings/app/entities/case-note-summary", () => ({
  CaseNoteSummaryWithTooltips: () => null,
  useCaseNoteSummary: () => ({ segments: null, enabled: false }),
}));
jest.mock("~@meetings/app/entities/meeting", () => ({
  useMeetings: () => ({ data: [] }),
  useMeetingDetails: () => ({ data: undefined }),
}));
let mockPersonType = "client";
jest.mock("~@meetings/app/entities/person", () => ({
  getPersonType: () => mockPersonType,
}));
jest.mock("~@meetings/app/entities/success-planner", () => ({
  SuccessPlannerDrawer: () => null,
  SuccessPlannerPanelCard: () => null,
  useSuccessPlanner: () => ({ planner: null }),
}));
jest.mock("~@meetings/app/entities/user", () => ({
  useFeatureVariants: () => ({ isVariantActive: () => false }),
}));
jest.mock("../model", () => ({
  useActiveMeetingStore: (selector: (s: unknown) => unknown) =>
    selector({ isSidebarCollapsed: false, setIsSidebarCollapsed: jest.fn() }),
}));
jest.mock("./PreviousMeetingActionItems", () => ({
  PreviousMeetingActionItems: () => null,
}));

const mockUseQuery = trpc.v1.client.get.useQuery as unknown as jest.Mock;

const person = {
  personId: "1",
  pseudonymizedId: "pid-1",
  fullName: "Jamie Doe",
  displayPersonExternalId: "ext-1",
  primaryMetadata: "",
} as never;

const NOTE_TEXT = "Office visit. Client reports stable housing.";

function renderWithClient(client: object) {
  mockUseQuery.mockReturnValue({ data: client });
  return render(<MeetingSidebar person={person} onNavigateAway={jest.fn()} />);
}

describe("MeetingSidebar last case note", () => {
  afterEach(() => {
    mockSupervisionOms = undefined;
    mockPersonType = "client";
  });

  it("renders title, subtitle with date, author and OMS, and text", () => {
    mockSupervisionOms = "NICaMS";
    renderWithClient({
      lastCaseNoteDate: new Date("2026-07-02T00:00:00.000Z"),
      lastCaseNoteAuthor: "Officer Casey",
      lastCaseNoteText: NOTE_TEXT,
    });

    expect(screen.getByText("Last Case Note")).toBeTruthy();
    expect(
      screen.getByText("Jul 2, 2026 by Officer Casey from NICaMS"),
    ).toBeTruthy();
    expect(screen.getByText(NOTE_TEXT)).toBeTruthy();
  });

  it("omits author and OMS when missing", () => {
    renderWithClient({
      lastCaseNoteDate: new Date("2026-07-02T00:00:00.000Z"),
      lastCaseNoteAuthor: null,
      lastCaseNoteText: NOTE_TEXT,
    });

    expect(screen.getByText("Jul 2, 2026")).toBeTruthy();
  });

  it("hides the card for residents even when client data is cached", () => {
    mockPersonType = "resident";
    renderWithClient({ lastCaseNoteText: NOTE_TEXT });

    expect(screen.queryByText("Last Case Note")).toBeNull();
  });

  it("hides the card when there is no note", () => {
    renderWithClient({ lastCaseNoteText: null });

    expect(screen.queryByText("Last Case Note")).toBeNull();
  });
});
