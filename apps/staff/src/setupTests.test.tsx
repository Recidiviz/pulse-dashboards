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

import { Modal as PackageModal } from "@recidiviz/design-system";
import { render } from "@testing-library/react";

import { Modal as LocalModal } from "~design-system";

describe.each([
  { source: "~design-system", Modal: LocalModal },
  { source: "@recidiviz/design-system", Modal: PackageModal },
])("setupTests with the Modal from $source", ({ Modal }) => {
  it("removes an open modal's portal as soon as the modal unmounts", () => {
    const { unmount } = render(
      <Modal isOpen className="test-portal" ariaHideApp={false}>
        Contents
      </Modal>,
    );
    expect(document.querySelector(".test-portal")).toBeInTheDocument();

    unmount();

    expect(document.querySelector(".test-portal")).not.toBeInTheDocument();
  });
});
