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

import * as Sentry from "@sentry/react-native";
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import ErrorBoundary from "react-native-error-boundary";

import { Button } from "~@meetings/app/shared/ui/Button";
import { Typography } from "~@meetings/app/shared/ui/Typography";

type FallbackProps = {
  error: Error;
  resetError: () => void;
};

const MyErrorFallback: React.FC<FallbackProps> = ({ resetError }) => (
  <View className="flex-1 items-center justify-center bg-white px-6">
    <Typography className="mb-5 text-4xl font-bold text-red-600">
      Oops!
    </Typography>
    <Typography
      variant="body-m-regular"
      className="mb-8 text-center !text-gray-600"
    >
      There was an unexpected error. Please try again.
    </Typography>

    <Button
      variant="primary"
      onPress={resetError}
      className="mb-3 w-80 self-center"
      size="lg"
    >
      Back to Home
    </Button>
  </View>
);

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

const AppErrorBoundary: React.FC<AppErrorBoundaryProps> = ({ children }) => {
  const [globalError, setGlobalError] = useState<Error | null>(null);

  useEffect(() => {
    const previousHandler = ErrorUtils.getGlobalHandler();
    const globalHandler = (error: Error, isFatal?: boolean) => {
      Sentry.captureException(error);
      // Sentry is off in local development, so without this the error would
      // only show up as the fallback screen. React Native's default handler
      // logs it and opens the red box with the stack trace.
      if (__DEV__) {
        previousHandler(error, isFatal);
      }
      if (isFatal) {
        setGlobalError(error);
      }
    };
    ErrorUtils.setGlobalHandler(globalHandler);
    return () => {
      ErrorUtils.setGlobalHandler(previousHandler);
    };
  }, []);

  if (globalError) {
    return (
      <MyErrorFallback
        error={globalError}
        resetError={() => {
          setGlobalError(null);
        }}
      />
    );
  }
  return (
    <ErrorBoundary
      onError={(error) => Sentry.captureException(error)}
      FallbackComponent={MyErrorFallback}
    >
      {children}
    </ErrorBoundary>
  );
};

export default AppErrorBoundary;
