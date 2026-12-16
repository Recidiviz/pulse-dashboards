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

import clsx from "clsx";
import { View } from "react-native";

import { CheckboxField } from "~@meetings/app/shared/ui/CheckboxField";
import Dropdown from "~@meetings/app/shared/ui/Dropdown";
import { Typography } from "~@meetings/app/shared/ui/Typography";

import type { OmsFormProps } from "../../model/types";
import {
  US_AZ_CONTACT_CODES,
  US_AZ_NOTE_TYPES,
  type UsAzContactCode,
} from "./constants";
import type { UsAzFormValues } from "./schema";

export function UsAzForm({
  values,
  onChange,
  disabled,
}: OmsFormProps<UsAzFormValues>) {
  const toggleCode = (code: UsAzContactCode) =>
    onChange({
      ...values,
      contactCodes: values.contactCodes.includes(code)
        ? values.contactCodes.filter((c) => c !== code)
        : [...values.contactCodes, code],
    });

  const selectNoteType = (option: string) =>
    onChange({
      ...values,
      noteType: US_AZ_NOTE_TYPES.find((type) => type === option) ?? null,
    });

  return (
    <View className="gap-5">
      <View className="gap-3">
        <Typography variant="body-s-medium">
          Contact codes{" "}
          <Typography variant="body-s-regular" className="text-secondary">
            · choose all that apply
          </Typography>
        </Typography>
        <View className="-mr-2 flex-row flex-wrap">
          {US_AZ_CONTACT_CODES.map((code) => {
            const checked = values.contactCodes.includes(code);
            return (
              <View key={code} className="w-1/2 pb-2 pr-2 md:w-1/3">
                <CheckboxField
                  className={clsx(
                    "flex-1 rounded-lg border px-3 py-2.5",
                    checked
                      ? "border-brand bg-brand-light"
                      : "border-primary/20 bg-primary",
                  )}
                  label={
                    checked ? (
                      <Typography variant="body-s-medium">{code}</Typography>
                    ) : (
                      code
                    )
                  }
                  checked={checked}
                  onCheckedChange={() => toggleCode(code)}
                  disabled={disabled}
                />
              </View>
            );
          })}
        </View>
      </View>
      <View
        className={clsx("gap-2", disabled && "opacity-50")}
        pointerEvents={disabled ? "none" : "auto"}
      >
        <Typography variant="body-s-medium">Note type</Typography>
        <Dropdown
          className="!items-start"
          variant="outline"
          options={[...US_AZ_NOTE_TYPES]}
          value={values.noteType}
          onSelect={selectNoteType}
          placeholder="Select a note type"
          defaultEmptyValue
        />
      </View>
    </View>
  );
}
