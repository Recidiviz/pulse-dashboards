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

import { MeetingModalLayout } from "./MeetingModalLayout";

jest.mock("../../../shared/ui/Modal", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock("./MeetingSidebar", () => ({
  MeetingSidebar: () => null,
}));

const sidebarProps = {
  person: { fullName: "John Doe", displayPersonExternalId: "A123" },
} as never;

describe("MeetingModalLayout", () => {
  it("shows who the meeting is for in the header", () => {
    render(
      <MeetingModalLayout onClose={jest.fn()} sidebarProps={sidebarProps}>
        {null}
      </MeetingModalLayout>,
    );

    expect(screen.getByText("New Meeting with John Doe")).toBeTruthy();
    expect(screen.getByText("ID: A123")).toBeTruthy();
  });
});
