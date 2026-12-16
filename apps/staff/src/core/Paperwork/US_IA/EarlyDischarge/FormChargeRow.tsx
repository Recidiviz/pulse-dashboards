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

import { rem, rgba } from "polished";
import styled from "styled-components";

import { UsIaEarlyDischargeCharge } from "~datatypes";
import {
  Checkbox,
  palette,
  spacing,
  useCheckboxGroupContext,
} from "~design-system";
import { formatDate } from "~utils";

import { UsIaEarlyDischargeStatusDetails } from "../../../../WorkflowsStore/Opportunity/UsIa/UsIaEarlyDischargeOpportunity/types";
import {
  DetailsBox,
  SecureDetailsContent,
  SecureSmallDetailsCopy,
} from "../../../WorkflowsJusticeInvolvedPersonProfile/styles";
import { STATUS_DISPLAY } from "./statusDisplay";
import { StatusDot } from "./styles";
import { chargeMetaLine } from "./utils";

const Row = styled(DetailsBox).attrs({ className: "fs-exclude" })<{
  $selected: boolean;
}>`
  padding: 0;
  border-color: ${({ $selected }) =>
    $selected ? palette.pine4 : palette.slate20};
  background-color: ${({ $selected }) =>
    $selected ? rgba(palette.signal.highlight, 0.06) : palette.white};
`;

const RowCheckbox = styled(Checkbox)`
  position: relative;
  display: flex;
  align-items: flex-start;
  padding: ${rem(spacing.md)} 12px;

  .ds-checkbox__box {
    margin-top: ${rem(2)};
  }

  .ds-checkbox__label {
    /* Bootstrap's reboot gives every label a bottom margin. */
    margin-bottom: 0;
    flex: 1;
    display: flex;
    justify-content: space-between;
    gap: ${rem(spacing.md)};

    /* Stretches the label's click target over the whole row, including its
       padding and the gap beside the checkbox. */
    &::after {
      content: "";
      position: absolute;
      inset: 0;
    }
  }
`;

const ChargeMeta = styled(SecureSmallDetailsCopy)`
  flex: none;
  color: ${palette.slate80};
`;

type FormChargeRowProps = {
  charge: UsIaEarlyDischargeCharge;
};

export function FormChargeRow({ charge }: FormChargeRowProps) {
  const { value: selectedIds } = useCheckboxGroupContext();

  return (
    <Row $selected={selectedIds.includes(charge.chargeExternalId)}>
      <RowCheckbox value={charge.chargeExternalId}>
        <SecureDetailsContent as="span">
          {charge.description}
        </SecureDetailsContent>
        <ChargeMeta as="span">{chargeMetaLine(charge)}</ChargeMeta>
      </RowCheckbox>
    </Row>
  );
}

const LockedRow = styled(DetailsBox).attrs({
  className: "fs-exclude",
  "data-locked": "true",
})`
  flex-direction: row;
  align-items: flex-start;
  gap: ${rem(spacing.sm)};
  background-color: ${palette.marble3};

  ${StatusDot} {
    margin-top: ${rem(5)};
  }
`;

const LockedDetails = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
`;

const LockedStatus = styled(SecureSmallDetailsCopy).attrs({ as: "span" })<{
  $isError: boolean;
}>`
  color: ${({ $isError }) =>
    $isError ? palette.signal.error : palette.slate80};
`;

const LockedDescription = styled(SecureDetailsContent).attrs({
  as: "span",
})``;

type LockedChargeRowProps = {
  charge: UsIaEarlyDischargeCharge;
  statusDetails: UsIaEarlyDischargeStatusDetails;
  /** The supervisor of the officer who sent the charge, named while in review. */
  supervisorName?: string;
};

/**
 * A charge the officer can't choose, because the report is in review or the
 * charge is with ICON or has an unknown status. It shows where the charge is
 * instead of a checkbox; an eligible charge has no status line.
 */
export function LockedChargeRow({
  charge,
  statusDetails,
  supervisorName,
}: LockedChargeRowProps) {
  const { status, date, revisionsRequestedBy } = statusDetails;
  const display = STATUS_DISPLAY[status];
  const line = display.line({
    date: date && formatDate(date, "MMM d, yyyy"),
    supervisorName,
    revisionsRequestedBy,
  });

  return (
    <LockedRow>
      {/* An eligible row keeps the dot's space, so its text lines up with the
          other rows, but no color, since it has no status to show. */}
      <StatusDot
        $color={status === "ELIGIBLE" ? "transparent" : display.dotColor}
      />
      <LockedDetails>
        <LockedStatus $isError={status === "FAILURE" || !!display.lineIsError}>
          {line}
        </LockedStatus>
        <LockedDescription>{charge.description}</LockedDescription>
      </LockedDetails>
      <ChargeMeta as="span">{chargeMetaLine(charge)}</ChargeMeta>
    </LockedRow>
  );
}
