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

import { useIsFocused } from "@react-navigation/native";
import { useEffect } from "react";
import { View } from "react-native";

import { useSuppressFeedbackLauncher } from "~@meetings/app/features/intercom";
import { useAnalytics } from "~@meetings/app/shared/analytics";
import { useIsMobileWidth } from "~@meetings/app/shared/lib/platform";
import Modal from "~@meetings/app/shared/ui/Modal";

import { OnboardingStep } from "../config";
import { useOnboardingStore } from "../model/store";
import { EnableMicrophone } from "./EnableMicrophone";
import { HowItWorks } from "./HowItWorks";
import { ProTip1 } from "./ProTip1";
import { ProTip2 } from "./ProTip2";
import { ProTip3 } from "./ProTip3";
import { ProTip4 } from "./ProTip4";
import { ScratchpadExplainer } from "./ScratchpadExplainer";
import { SetupMicrophone } from "./SetupMicrophone";
import { Welcome } from "./Welcome";

export function OnboardingScreen() {
  const isFocused = useIsFocused();
  const step = useOnboardingStore((state) => state.step);
  useSuppressFeedbackLauncher(isFocused);
  const isMobile = useIsMobileWidth();
  const { track } = useAnalytics();

  useEffect(() => {
    if (isFocused) track("onboarding_step_viewed", { step });
  }, [isFocused, step, track]);

  const content = (
    <>
      {step === OnboardingStep.Welcome && <Welcome />}
      {step === OnboardingStep.EnableMicrophone && <EnableMicrophone />}
      {step === OnboardingStep.SetupMicrophone && <SetupMicrophone />}
      {step === OnboardingStep.HowItWorks && <HowItWorks />}
      {step === OnboardingStep.ScratchpadExplainer && <ScratchpadExplainer />}
      {step === OnboardingStep.ProTip1 && <ProTip1 />}
      {step === OnboardingStep.ProTip2 && <ProTip2 />}
      {step === OnboardingStep.ProTip3 && <ProTip3 />}
      {step === OnboardingStep.ProTip4 && <ProTip4 />}
    </>
  );

  if (!isMobile) {
    return (
      <Modal
        containerClassName="size-full md:max-w-[1240px] md:max-h-[720px] p-6"
        visible={isFocused}
      >
        {content}
      </Modal>
    );
  }

  return <View className="p-safe-offset-4 flex-1 bg-primary">{content}</View>;
}
