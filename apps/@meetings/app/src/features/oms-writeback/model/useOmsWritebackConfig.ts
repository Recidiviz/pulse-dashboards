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

import { useCurrentAgencyConfig } from "~@meetings/app/entities/agency-config";
import { useStateSelection } from "~@meetings/app/entities/state-code";
import {
  useFeatureVariants,
  useUserContext,
} from "~@meetings/app/entities/user";
import type { PersonType } from "~@meetings/app/shared/api";

import { OMS_WRITEBACK_REGISTRY } from "../config/registry";
import type { OmsWritebackStateConfig } from "./types";

export function useOmsWritebackConfig({
  personType,
  staffEmail,
}: {
  personType: PersonType;
  staffEmail: string;
}): OmsWritebackStateConfig | null {
  const { stateCode } = useStateSelection();
  const agencyConfig = useCurrentAgencyConfig();
  const { isVariantActive } = useFeatureVariants();
  const { email, isSkipAuthUser } = useUserContext();

  const config = OMS_WRITEBACK_REGISTRY[stateCode]?.[personType];
  const isMeetingCreator =
    email?.toLowerCase() === staffEmail.toLowerCase() || isSkipAuthUser;

  if (
    !config ||
    !agencyConfig?.omsWritebackEnabled ||
    !isVariantActive("meetingsWriteback") ||
    !isMeetingCreator
  ) {
    return null;
  }
  return config;
}
