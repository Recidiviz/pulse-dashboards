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

import { trpc } from "~@meetings/app/shared/api";
import { useSnackbar } from "~@meetings/app/shared/ui/Snackbar";
import type { ApprovalValue } from "~@meetings/trpc-types";

import type { ApprovableSectionKey } from "./approvableSection";
import { APPROVABLE_SECTION_TO_NOTE_SECTION } from "./approvableSection";

export function useApproveSection(meetingId: string) {
  const utils = trpc.useUtils();
  const { showSnackbar } = useSnackbar();

  const mutation = trpc.v1.meeting.approveSection.useMutation({
    onSuccess: () => {
      utils.v1.meeting.getDetails.invalidate({ meetingId });
      utils.v1.client.getMeetings.invalidate();
      utils.v1.resident.getMeetings.invalidate();
    },
    onError: () => {
      showSnackbar("Something went wrong. Please try again.");
    },
  });

  const setApproval = (
    section: ApprovableSectionKey,
    value: ApprovalValue,
    options?: { onSuccess?: () => void },
  ) => {
    if (mutation.isPending) return;
    mutation.mutate(
      {
        meetingId,
        section: APPROVABLE_SECTION_TO_NOTE_SECTION[section],
        value,
      },
      options,
    );
  };

  return { ...mutation, setApproval };
}
