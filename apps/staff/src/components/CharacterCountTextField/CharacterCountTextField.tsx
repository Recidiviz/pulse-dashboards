// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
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

import { spacing, typography } from "@recidiviz/design-system";
import { rem, rgba } from "polished";
import React from "react";
import styled from "styled-components";

import { palette } from "~design-system";

import { TextAreaInput, TextAreaWrapper } from "../../core/sharedComponents";
import { TextFieldHeader } from "../../core/WorkflowsJusticeInvolvedPersonProfile/styles";

const Section = styled(TextAreaWrapper)`
  background: ${palette.marble3};
  border-radius: ${rem(4)};
  border: 2px solid transparent;
`;

const Label = styled.label<{ $justifyContent?: string }>`
  ${typography.Sans12}
  color: ${palette.slate85};
  display: flex;
  flex-flow: row nowrap;
  justify-content: ${({ $justifyContent }) =>
    $justifyContent ?? "space-between"};
  padding: 0.5rem 1.1rem 0;
  margin-bottom: 0;
`;

const Count = styled.span<{ invalid: boolean }>`
  color: ${({ invalid }) =>
    invalid ? palette.data.crimson1 : palette.slate85};
`;

const NumberInputWrapper = styled.div`
  display: flex;
  align-items: center;
  padding: 0 1rem;
`;

const NumberInput = styled.input`
  background: ${palette.marble3};
  border-radius: ${rem(4)};
  border: 2px solid transparent;
  margin: ${rem(spacing.xs)};
  margin-left: 0;
  width: 100%;
  min-height: 2rem;

  &:focus {
    border-color: ${rgba(palette.slate, 0.1)};
  }
`;

type CharacterCountTextFieldProps = {
  id?: string;
  className?: string;
  value: string;
  onChange: (text: string) => void;
  minLength?: number;
  maxLength?: number;
  placeholder?: string;
  isOptional?: boolean;
  header?: string;
  label?: string;
  inputType?: "number" | "text";
  prefix?: string;
  showCountBottomRight?: boolean;
  showRequired?: boolean;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
  readOnly?: boolean;
};

export const CharacterCountTextField: React.FC<
  CharacterCountTextFieldProps
> = ({
  id = "character-count-text-field",
  className,
  value,
  onChange,
  minLength = 3,
  maxLength = 1600,
  placeholder,
  isOptional = false,
  header,
  label,
  inputType,
  prefix,
  showCountBottomRight = false,
  showRequired = false,
  ariaInvalid,
  ariaDescribedBy,
  readOnly = false,
}) => {
  const tooShort = isOptional
    ? value.length > 0 && value.length < minLength // If it's an optional field, and the user has entered something, enforce minLength requirement
    : value.length < minLength;
  // A read-only value can't be fixed here, so it never shows as invalid.
  const invalid = !readOnly && tooShort;

  const inputProps = {
    id,
    "data-testid": id,
    minLength,
    maxLength,
    placeholder,
    value,
    "aria-invalid": ariaInvalid,
    "aria-describedby": ariaDescribedBy,
    readOnly,
    onChange: (e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) =>
      onChange(e.target.value),
  };

  return (
    <div
      className={`CharacterCountTextField${className ? ` ${className}` : ""}`}
    >
      {header && (
        <TextFieldHeader>
          {header}
          {!isOptional && <div style={{ color: "red" }}>*</div>}
        </TextFieldHeader>
      )}
      <Section>
        <Label htmlFor={id}>
          {label ? label : `Enter at least ${minLength} characters`}
          {showRequired && <em>*Required</em>}
          {!showCountBottomRight && !showRequired && (
            <span>
              <Count invalid={invalid}>{value.length}</Count> / {maxLength}
            </span>
          )}
        </Label>
        {inputType === "number" ? (
          <NumberInputWrapper>
            {prefix && <div>{prefix}</div>}
            <NumberInput type="number" {...inputProps} />
          </NumberInputWrapper>
        ) : (
          <TextAreaInput {...inputProps} />
        )}
        {showCountBottomRight && (
          <Label $justifyContent="flex-end">
            <Count invalid={invalid}>{value.length}</Count> / {maxLength}
          </Label>
        )}
      </Section>
    </div>
  );
};
