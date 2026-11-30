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

import { observer } from "mobx-react-lite";
import { FC, ReactNode, useMemo } from "react";

import {
  Hydratable,
  HydratorWithoutErrorLogging,
  withPresenterManager,
} from "~hydration-utils";
import { TimeCalculationHost } from "~time-calculation";

import { createUsAzApiClient } from "../client";
import { ResidentListPresenter } from "./ResidentListPresenter";

type Props = { host: TimeCalculationHost };

function usePresenter(
  // The host is unused until the page reads tenant settings from it.
  _props: Props,
) {
  return useMemo(() => new ResidentListPresenter(createUsAzApiClient()), []);
}

function LoadFailed() {
  return (
    <p role="alert">
      The resident list could not be loaded. Try again in a moment.
    </p>
  );
}

/**
 * The page's title stays up while the list loads or fails. The presenter
 * reports its own errors to Sentry, so the Hydrator does not log them again.
 */
const PageHydrator: FC<{ children: ReactNode; hydratable: Hydratable }> = ({
  children,
  hydratable,
}) => (
  <section>
    <h1>Time Computation</h1>
    <HydratorWithoutErrorLogging hydratable={hydratable} fallback={LoadFailed}>
      {children}
    </HydratorWithoutErrorLogging>
  </section>
);

/**
 * The Arizona resident list. A bare list of names for now, so the route
 * renders end to end; the docket-style table replaces it.
 */
const ManagedComponent = observer(function ResidentListPage({
  presenter,
}: Props & { presenter: ResidentListPresenter }) {
  const { response } = presenter;
  if (!response) return null;

  return (
    <>
      {response.totalCount === 0 && <p>No residents yet.</p>}
      <ul>
        {response.residents.map((resident) => (
          <li key={resident.pseudonymizedId} className="fs-exclude">
            {resident.fullName.givenNames} {resident.fullName.surname} ·{" "}
            {resident.adcNumber}
          </li>
        ))}
      </ul>
    </>
  );
});

export const ResidentListPage = withPresenterManager({
  usePresenter,
  ManagedComponent,
  managerIsObserver: false,
  HydratorComponent: PageHydrator,
});
