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

import { useUsMaTranslations } from "~@jii/translation";
import { Icon } from "~design-system";

import {
  ChevronArea,
  FileTypeBadge,
  Tile,
  TileSubtitle,
  TileText,
  TileTitle,
} from "./FactSheetTile.styles";

export type FactSheetTileProps = {
  title: string;
  onClick: () => void;
};

export const FactSheetTile: FC<FactSheetTileProps> = ({ title, onClick }) => {
  const { t } = useUsMaTranslations();

  return (
    <Tile type="button" onClick={onClick}>
      <FileTypeBadge>
        {t(($) => $.reentry.resources.detail.factSheet.fileType)}
      </FileTypeBadge>
      <TileText>
        <TileTitle>{title}</TileTitle>
        <TileSubtitle>
          {t(($) => $.reentry.resources.detail.factSheet.tapToView)}
        </TileSubtitle>
      </TileText>
      <ChevronArea aria-hidden>
        <Icon kind="ChevronDown" rotate={270} size={18} strokeWidth={2.5} />
      </ChevronArea>
    </Tile>
  );
};
