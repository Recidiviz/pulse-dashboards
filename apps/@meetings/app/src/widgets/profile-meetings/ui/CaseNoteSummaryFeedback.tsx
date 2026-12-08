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
import { Platform, View } from "react-native";
import XIcon from "react-native-heroicons/outline/XIcon";

import { Button } from "~@meetings/app/shared/ui/Button";
import Modal from "~@meetings/app/shared/ui/Modal";
import { Sheet } from "~@meetings/app/shared/ui/Sheet";
import { TextInput } from "~@meetings/app/shared/ui/TextInput";
import { Typography } from "~@meetings/app/shared/ui/Typography";
import { VoteButton } from "~@meetings/app/shared/ui/VoteButton";

import type { CaseNoteSummaryFeedback } from "../model/useCaseNoteSummaryFeedback";

type Props = {
  feedback: CaseNoteSummaryFeedback;
};

export function CaseNoteSummaryFeedbackButton({ feedback }: Props) {
  return (
    <Button
      variant="tertiary"
      size="sm"
      onPress={feedback.openModal}
      className="self-start"
    >
      Is this accurate?
    </Button>
  );
}

function FeedbackForm({ feedback }: Props) {
  return (
    <View className="gap-4">
      <View className="gap-2 px-8">
        <Modal.Title>Feedback on Client Context</Modal.Title>
        <Modal.Body>
          How did we do on surfacing context about this individual?
        </Modal.Body>
      </View>

      <View className="flex-row justify-center gap-4">
        {(["UP", "DOWN"] as const).map((vote) => (
          <VoteButton
            key={vote}
            vote={vote}
            size="md"
            disabled={feedback.isSending}
            isSelected={feedback.selectedVote === vote}
            onPress={() => feedback.selectVote(vote)}
          />
        ))}
      </View>

      {feedback.selectedVote && (
        <>
          <View className="gap-2">
            <Typography variant="body-s-medium">
              Tell us more{" "}
              <Typography variant="body-s-regular" className="!text-brand">
                (optional)
              </Typography>
            </Typography>
            <TextInput
              variant="outlined"
              containerClassName="!p-3"
              className="max-h-[160px] min-h-[48px] text-base text-primary outline-none"
              multiline
              textAlignVertical="top"
              value={feedback.message}
              onChangeText={feedback.setMessage}
            />
          </View>
          <Modal.Actions>
            <Button
              variant="primary"
              size="md"
              onPress={feedback.send}
              loading={feedback.isSending}
              className={clsx(Platform.OS !== "web" && "flex-1")}
            >
              Send feedback
            </Button>
          </Modal.Actions>
        </>
      )}
    </View>
  );
}

export function CaseNoteSummaryFeedbackModal({ feedback }: Props) {
  const content = (
    <View className="relative p-6">
      {feedback.isSubmitted ? (
        <Modal.Title className="px-8 py-4">
          Thanks for your feedback! This helps us improve our tool.
        </Modal.Title>
      ) : (
        <FeedbackForm feedback={feedback} />
      )}
      <Button
        variant={Platform.OS === "web" ? "ghost" : "secondary"}
        shape="circle"
        onPress={feedback.closeModal}
        className="absolute right-3 top-3"
        icon={{ icon: () => <XIcon className="size-5 stroke-tertiary" /> }}
      />
    </View>
  );

  if (Platform.OS === "web") {
    return (
      <Modal
        visible={feedback.isModalVisible}
        transparent
        onClickOutside={feedback.closeModal}
        containerClassName="w-full max-w-[520px]"
      >
        {content}
      </Modal>
    );
  }

  return (
    <Sheet
      visible={feedback.isModalVisible}
      onClose={feedback.closeModal}
      showDragIndicator={false}
    >
      {content}
    </Sheet>
  );
}
