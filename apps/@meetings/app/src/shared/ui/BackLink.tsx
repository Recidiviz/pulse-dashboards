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

import { type LinkProps } from "@react-navigation/native";
import ChevronLeftIcon from "react-native-heroicons/outline/ChevronLeftIcon";

import {
  ClientsStackParamList,
  ResidentsStackParamList,
} from "../config/routes";
import { BlockLink } from "./BlockLink";
import { Typography } from "./Typography";

type PersonStackParamList = ClientsStackParamList & ResidentsStackParamList;

export function BackLink(props: LinkProps<PersonStackParamList>) {
  return (
    <BlockLink
      {...props}
      className="group flex-row items-center gap-2 self-start"
    >
      <ChevronLeftIcon className="size-3 stroke-tertiary stroke-[3px] group-hover:stroke-primary web:transition-colors" />
      <Typography variant="body-s-medium" className="group-hover:underline">
        Back
      </Typography>
    </BlockLink>
  );
}
