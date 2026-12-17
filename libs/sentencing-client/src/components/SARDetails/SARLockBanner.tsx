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
import React from "react";

import { SARDetailsPresenter } from "../../presenters/SARDetailsPresenter";
import { formatDisplayDate } from "../../utils/utils";
import { ReportBanner } from "./SARDetails.styles";
import * as Styled from "./SARLockBanner.styles";

interface SARLockBannerProps {
  presenter: SARDetailsPresenter;
}

/**
 * The banner at the top of the SAR builder about whether the report can be
 * edited. With the SARLocking feature variant, a locked report offers to
 * download it as is or to unlock it, and a report the user unlocked says it
 * was reopened, and if it was archived, that it's back on the active list.
 * Without it, a report with an OPII completion date shows the
 * archived banner.
 */
export const SARLockBanner: React.FC<SARLockBannerProps> = observer(
  function SARLockBanner({ presenter }) {
    const { lock, isLocked, SARData } = presenter;

    // TODO(MO-13252): Remove this branch with the SARLocking feature variant.
    if (!lock.isLockingEnabled) {
      if (!SARData?.completionDate) return null;
      return (
        <ReportBanner>
          This report can no longer be edited because a Completed date of{" "}
          {formatDisplayDate(SARData.completionDate)} was entered in OPII. If
          the SAR is still in progress, remove the Completed date in OPII or ask
          clerical to remove it. The report will return to Active within 48
          hours.
        </ReportBanner>
      );
    }

    if (isLocked) {
      return (
        <ReportBanner>
          Unlocking this report enables edits and allows data to pull in at the
          next import cadence. Wait a day if you are expecting automated
          updates, or proceed directly with manual edits.
          <Styled.Actions>
            <Styled.Action disabled={!lock.canDownload} onClick={lock.download}>
              Keep as is and download
            </Styled.Action>
            <Styled.Action disabled={!lock.canUnlock} onClick={lock.unlock}>
              Update and make edits
            </Styled.Action>
          </Styled.Actions>
        </ReportBanner>
      );
    }

    if (lock.isManuallyUnlocked) {
      return (
        <ReportBanner>
          This report has been reopened for editing.
          {SARData?.completionDate &&
            " It's back on your active list until you download it again."}{" "}
          Data updates occur on the standard import cadence rather than in real
          time. If pending updates are expected, please allow 24 hours prior to
          re-downloading.
        </ReportBanner>
      );
    }

    return null;
  },
);
