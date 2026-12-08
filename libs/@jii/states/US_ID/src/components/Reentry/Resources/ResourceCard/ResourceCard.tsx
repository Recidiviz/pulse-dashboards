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

import { FC } from "react";

import { useUsIdTranslations } from "~@jii/translation";

import { Chip } from "../Chips/Chips";
import { Card, CardChips, CardCity, CardName } from "./ResourceCard.styles";

type ResourceCardProps = {
  name: string;
  to: string;
  city?: string;
  chips?: string[];
  onClick?: () => void;
};

export const ResourceCard: FC<ResourceCardProps> = ({
  name,
  to,
  city,
  chips,
  onClick,
}) => {
  const { t } = useUsIdTranslations();

  return (
    <Card to={to} onClick={onClick}>
      <CardName>{name}</CardName>
      {city ? (
        <CardCity>
          {t(($) => $.reentry.resources.list.cityLabel, { city })}
        </CardCity>
      ) : null}

      {chips?.length ? (
        <CardChips>
          {chips.map((chip) => (
            <Chip key={chip}>{chip}</Chip>
          ))}
        </CardChips>
      ) : null}
    </Card>
  );
};
