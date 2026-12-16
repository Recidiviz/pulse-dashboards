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

import type { ComponentType } from "react";
import type { z } from "zod";

import type { AppRouter } from "~@meetings/trpc-types";

export type StartOmsWriteOutput = Awaited<
  ReturnType<AppRouter["v1"]["meeting"]["startOmsWrite"]>
>;

export type OmsPerson = StartOmsWriteOutput["person"];

export type OmsExternalId = { id: string; type: string };

export type OmsWriteContext = StartOmsWriteOutput & { meetingStartedAt: Date };

export type OmsContactNoteRequest = {
  stateCode: string;
  personExternalId: string;
  personExternalIdType: string;
  staffId: string;
  staffIdType: string;
  contactNoteDateTime: string;
};

export type OmsFormValues = Record<string, unknown>;

export type OmsFormProps<V extends OmsFormValues> = {
  values: V;
  onChange: (values: V) => void;
  disabled: boolean;
};

export type OmsWritebackStateConfig<V extends OmsFormValues = OmsFormValues> = {
  omsName: string;
  experience: "fast" | "slow";
  noteCharacterLimit: number;
  personExternalId: (person: OmsPerson) => OmsExternalId;
  staffIdType: string;
  schema: z.ZodType<unknown, z.ZodTypeDef, V>;
  defaultValues: V;
  Form: ComponentType<OmsFormProps<V>>;
  buildRequest: (
    ctx: OmsWriteContext,
    values: V,
  ) => OmsContactNoteRequest & Record<string, unknown>;
};
