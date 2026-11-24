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

import { hideVisually, rem } from "polished";
import styled from "styled-components";

import { semantics } from "~@parole-board/common";
import { ModalHeading } from "~design-system";

import {
  MONTH_PICKER_CLASS,
  MonthPickerFrame,
} from "../MonthHeader/MonthHeader.styles";

const { space, text, type } = semantics;

export const VisuallyHidden = styled.span`
  ${hideVisually()}
`;

/**
 * The eyebrow over the title and the "DAY" label share one small uppercase
 * style.
 */
export const Eyebrow = styled.div`
  ${type.Sans12}
  margin: 0;
  color: ${text.secondary};
  text-transform: uppercase;
`;

export const Title = styled(ModalHeading)`
  margin: ${rem(space.sm)} 0 ${rem(space.md)};
`;

/**
 * The Hearing select, styled as the month dropdown in the header is, so it
 * takes MonthPicker's classNamePrefix. It adds the group headings, in the
 * eyebrow's style, and greys out disabled options, which the month dropdown
 * doesn't have.
 */
export const HEARING_SELECT_CLASS = MONTH_PICKER_CLASS;

export const HearingSelectFrame = styled(MonthPickerFrame)`
  .${HEARING_SELECT_CLASS}__group-heading {
    ${type.Sans12}
    color: ${text.secondary};
    text-transform: uppercase;
  }

  .${HEARING_SELECT_CLASS}__option--is-disabled:not(
      .${HEARING_SELECT_CLASS}__option--is-selected
    ) {
    color: ${text.disabled};
  }
`;

export const DayLabel = styled(Eyebrow)`
  margin: ${rem(space.lg)} 0 ${rem(space.sm)};
`;
