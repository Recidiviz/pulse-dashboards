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

import { CellContext, ColumnDef } from "@tanstack/react-table";
import React from "react";

import { useNow } from "~@idaho-th/client/hooks/useNow";
import { findAlert } from "~@idaho-th/client/utils/applications";
import {
  formatRelativeTimestamp,
  formatRelativeTimestampTooltip,
} from "~@idaho-th/client/utils/date";
import { AlertType, APPLICATION_LAST_UPDATED_STATUS } from "~@idaho-th/shared";

import { HousingApplication } from "../../../../interfaces/common";
import * as Styled from "../ApplicationsTable.styles";

/** At most one marker per row: New Message > New application > New Updates. */
const ActivityMarker: React.FC<{
  application: HousingApplication;
  onNewMessageClick?: (application: HousingApplication) => void;
}> = ({ application, onNewMessageClick }) => {
  const { hasUnreadMessages, alerts, lastUpdatedStatus } = application;

  if (hasUnreadMessages) {
    const label = <Styled.NewMessageText>New Message</Styled.NewMessageText>;
    return (
      <Styled.AlertWrapper>
        <Styled.NewMessageDot />
        {onNewMessageClick ? (
          <Styled.NewMessageButton
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onNewMessageClick(application);
            }}
            onKeyDown={(event) => event.stopPropagation()}
          >
            {label}
          </Styled.NewMessageButton>
        ) : (
          label
        )}
      </Styled.AlertWrapper>
    );
  }

  if (findAlert(alerts, AlertType.NEW_APPLICATION)) {
    return (
      <Styled.AlertWrapper>
        <Styled.NewApplicationDot />
        <Styled.NewApplicationText>New application</Styled.NewApplicationText>
      </Styled.AlertWrapper>
    );
  }

  if (lastUpdatedStatus === APPLICATION_LAST_UPDATED_STATUS.NEW_UPDATES) {
    return (
      <Styled.AlertWrapper>
        <Styled.AlertDot />
        <Styled.AlertText>New Updates</Styled.AlertText>
      </Styled.AlertWrapper>
    );
  }

  return null;
};

export const LastActivityCell: React.FC<
  CellContext<HousingApplication, unknown>
> = ({ row, table }) => {
  useNow();
  const { lastUpdatedAt, lastUpdatedStatus } = row.original;
  const dateLabel = formatRelativeTimestamp(lastUpdatedAt);
  const dateTooltip = formatRelativeTimestampTooltip(lastUpdatedAt);
  return (
    <Styled.AlertsCell>
      <Styled.CellSlot $align="end">
        <Styled.LastUpdatesContent>
          <ActivityMarker
            application={row.original}
            onNewMessageClick={table.options.meta?.onNewMessageClick}
          />
          {lastUpdatedStatus ===
            APPLICATION_LAST_UPDATED_STATUS.NO_UPDATES_30D && (
            <Styled.NoAlertText>No Updates (30d)</Styled.NoAlertText>
          )}
          <Styled.LastUpdatedTooltipTrigger contents={dateTooltip}>
            <Styled.LastUpdatedDateText
              as="time"
              dateTime={lastUpdatedAt.toISOString()}
              tabIndex={0}
              aria-label={`Last updated ${dateTooltip}`}
            >
              {dateLabel}
            </Styled.LastUpdatedDateText>
          </Styled.LastUpdatedTooltipTrigger>
        </Styled.LastUpdatesContent>
      </Styled.CellSlot>
    </Styled.AlertsCell>
  );
};

export const lastActivityAtColumn: ColumnDef<HousingApplication> = {
  id: "lastActivityAt",
  accessorKey: "lastUpdatedAt",
  enableSorting: true,
  header: "Last Updated",
  meta: { textAlign: "right" },
  cell: LastActivityCell,
};
