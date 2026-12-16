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

import { useRef, useState } from "react";

import { trpc } from "~@meetings/app/shared/api";

import type { WritebackClient } from "../api/types";
import { type OmsWriteError, runOmsWrite } from "../lib/runOmsWrite";
import type { OmsFormValues, OmsWritebackStateConfig } from "./types";

export type OmsWriteStatus = "idle" | "writing" | "succeeded" | "failed";

type OmsWriteState = {
  status: OmsWriteStatus;
  error: OmsWriteError | null;
};

const IDLE: OmsWriteState = { status: "idle", error: null };

export function useOmsWrite({
  meetingId,
  meetingStartedAt,
  config,
  send,
}: {
  meetingId: string;
  meetingStartedAt: Date;
  config: OmsWritebackStateConfig;
  send: WritebackClient["postContactNote"];
}) {
  const utils = trpc.useUtils();
  const start = trpc.v1.meeting.startOmsWrite.useMutation();
  const report = trpc.v1.meeting.reportOmsWriteResult.useMutation();

  const [state, setState] = useState<OmsWriteState>(IDLE);
  const inFlight = useRef(false);

  const invalidate = () => {
    utils.v1.meeting.getDetails.invalidate({ meetingId });
    utils.v1.client.getMeetings.invalidate();
    utils.v1.resident.getMeetings.invalidate();
  };

  const write = async (values: OmsFormValues) => {
    if (inFlight.current || !config.schema.safeParse(values).success) return;
    inFlight.current = true;
    setState({ status: "writing", error: null });

    try {
      const result = await runOmsWrite({
        values,
        config,
        meetingId,
        meetingStartedAt,
        send,
        start: (submittedFields) =>
          start.mutateAsync({ meetingId, submittedFields }),
        report: (outcome) => report.mutateAsync({ meetingId, ...outcome }),
      });
      setState(
        result.ok
          ? { status: "succeeded", error: null }
          : { status: "failed", error: result.error },
      );
    } finally {
      inFlight.current = false;
      invalidate();
    }
  };

  const reset = () => {
    if (!inFlight.current) setState(IDLE);
  };

  return { ...state, write, reset };
}
