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

import { ErrorBanner } from "./ErrorBanner";

type Props = {
  validationErrorType: string | null;
  className?: string;
};

const ProcessingErrorBanner = ({ validationErrorType, className }: Props) => {
  return (
    <ErrorBanner
      title="Processing Failed"
      message={
        validationErrorType === "Length"
          ? "Less than 50 words identified, too short to generate results"
          : "Contact our support team for assistance"
      }
      className={className}
    />
  );
};

export default ProcessingErrorBanner;
