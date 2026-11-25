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

import { runInAction } from "mobx";
import { useEffect, useState } from "react";

import { ParoleFacility, ParoleResident } from "~datatypes";

import StoreProvider from "../../../components/StoreProvider";
import rootStore from "../../../RootStore";
import { ParoleResidentsView } from "./ParoleResidentsView";

// Required by the custom CSF indexer. Title auto-derives from the file path.
export default {};

// -- fixture data --

const FACILITIES: Array<ParoleFacility> = [
  { facilityId: "FACILITY_A", name: "Facility A" },
  { facilityId: "FACILITY_B", name: "Facility B" },
  { facilityId: "FACILITY_C", name: "Facility C" },
];

const RESIDENTS: Array<ParoleResident> = [
  { letter: "A", facilityId: "FACILITY_A", hearingDate: "2027-01-12" },
  { letter: "B", facilityId: "FACILITY_A" },
  { letter: "C", facilityId: "FACILITY_B", hearingDate: "2027-02-09" },
  { letter: "D", facilityId: "FACILITY_B", hearingDate: "2027-03-16" },
  { letter: "E", facilityId: "FACILITY_C" },
  { letter: "F", facilityId: "FACILITY_C", hearingDate: "2027-01-26" },
].map(({ letter, facilityId, hearingDate }, index) => ({
  pseudonymizedId: `example-${index + 1}`,
  displayId: `10000${index + 1}`,
  individualName: `Resident ${letter}`,
  facilityId,
  hearingDate,
}));

// -- helpers --

/**
 * Fills the ParoleStore's caches with the fixture data, so the page fetches
 * nothing, then sets the starting selection.
 */
function seedParoleStore(allFacilitiesSelected: boolean) {
  const { paroleStore } = rootStore;
  runInAction(() => {
    paroleStore.facilities = FACILITIES;
    paroleStore.residentsByFacilityId.clear();
    FACILITIES.forEach(({ facilityId }) => {
      paroleStore.residentsByFacilityId.set(
        facilityId,
        RESIDENTS.filter((resident) => resident.facilityId === facilityId),
      );
    });
  });
  if (allFacilitiesSelected) {
    paroleStore.selectAllFacilities();
  } else {
    paroleStore.setSelectedFacilityIds([]);
  }
}

/** Calls `act` with the first element matching `selector` once it renders. */
function whenRendered(selector: string, act: (element: HTMLElement) => void) {
  return new Promise<void>((resolve) => {
    const timer = setInterval(() => {
      const element = document.querySelector<HTMLElement>(selector);
      if (!element) return;
      clearInterval(timer);
      act(element);
      resolve();
    }, 50);
  });
}

// react-select opens its menu on mousedown, not click.
function openFacilityMenu() {
  return whenRendered(".ParoleFacilitySelect__control", (control) => {
    control.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, button: 0 }),
    );
  });
}

async function chooseFacility(label: string) {
  await openFacilityMenu();
  await whenRendered(".ParoleFacilitySelect__option", () => {
    Array.from(
      document.querySelectorAll<HTMLElement>(".ParoleFacilitySelect__option"),
    )
      .find((option) => option.textContent === label)
      ?.click();
  });
}

function ResidentsPage({
  allFacilitiesSelected = false,
  afterRender,
}: {
  allFacilitiesSelected?: boolean;
  afterRender?: () => Promise<void>;
}) {
  const [seeded, setSeeded] = useState(false);

  useEffect(() => {
    seedParoleStore(allFacilitiesSelected);
    setSeeded(true);
  }, [allFacilitiesSelected]);

  useEffect(() => {
    if (seeded) afterRender?.();
  }, [seeded, afterRender]);

  return (
    <StoreProvider>
      <div style={{ width: 900, padding: 24, minHeight: 420 }}>
        {seeded && <ParoleResidentsView />}
      </div>
    </StoreProvider>
  );
}

const chooseFacilityB = () => chooseFacility("Facility B");

// -- examples --

export const NothingSelected = () => <ResidentsPage />;

export const MenuOpen = () => <ResidentsPage afterRender={openFacilityMenu} />;

export const AllFacilitiesSelected = () => (
  <ResidentsPage allFacilitiesSelected />
);

export const FacilityReplacesAll = () => (
  <ResidentsPage allFacilitiesSelected afterRender={chooseFacilityB} />
);
