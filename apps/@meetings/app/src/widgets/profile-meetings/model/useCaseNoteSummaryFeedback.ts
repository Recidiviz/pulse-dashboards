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

import type { inferRouterInputs } from "@trpc/server";
import { useState } from "react";

import type {
  CaseNoteInsightsSummary,
  CaseNoteSummarySegment,
} from "~@meetings/app/entities/case-note-summary";
import { useAnalytics } from "~@meetings/app/shared/analytics";
import { Person, trpc } from "~@meetings/app/shared/api";
import { useSnackbar } from "~@meetings/app/shared/ui/Snackbar";
import type { AppRouter, OutputVoteValue } from "~@meetings/trpc-types";

type CNIFeedbackSnapshot =
  inferRouterInputs<AppRouter>["v1"]["client"]["submitCNIVote"]["snapshot"];

type Params = {
  person: Person;
  summaries: CaseNoteInsightsSummary[] | null | undefined;
  segments: CaseNoteSummarySegment[] | null | undefined;
};

export function useCaseNoteSummaryFeedback({
  person,
  summaries,
  segments,
}: Params) {
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [selectedVote, setSelectedVote] = useState<OutputVoteValue>();
  const [message, setMessage] = useState("");
  const [isSubmitted, setIsSubmitted] = useState(false);
  // The vote already saved in this session, so a retry after a failed message
  // attaches to it instead of saving the same vote twice
  const [savedVote, setSavedVote] = useState<{
    vote: OutputVoteValue;
    feedbackId: string;
  }>();
  const { showSnackbar } = useSnackbar();
  const { track } = useAnalytics();

  const submitCNIVote = trpc.v1.client.submitCNIVote.useMutation({
    onSuccess: (_, { vote }) => {
      track("cni_summary_voted", {
        personId: person.personId.toString(),
        vote,
      });
    },
  });

  const submitCNIVoteMessage =
    trpc.v1.client.submitCNIVoteMessage.useMutation();

  const isSending = submitCNIVote.isPending || submitCNIVoteMessage.isPending;

  const openModal = () => {
    setSelectedVote(undefined);
    setMessage("");
    setIsSubmitted(false);
    setSavedVote(undefined);
    setIsModalVisible(true);
  };

  const saveVote = async (vote: OutputVoteValue) => {
    if (savedVote?.vote === vote) return savedVote.feedbackId;
    if (!segments || !summaries) throw new Error("CNI summary is not loaded");
    const snapshot: CNIFeedbackSnapshot = {
      displayText: segments.map(({ content }) => content).join(""),
      summarySnapshots: summaries.map(({ id, cniFields }) => ({
        summaryId: id,
        cniSnapshot: cniFields,
      })),
    };
    const { id } = await submitCNIVote.mutateAsync({
      clientId: person.personId,
      vote,
      snapshot,
    });
    setSavedVote({ vote, feedbackId: id });
    return id;
  };

  const submit = async () => {
    if (!selectedVote || isSending) return;
    const trimmedMessage = message.trim();
    try {
      const feedbackId = await saveVote(selectedVote);
      if (trimmedMessage) {
        await submitCNIVoteMessage.mutateAsync({
          feedbackId,
          message: trimmedMessage,
        });
        track("cni_summary_feedback_message_submitted", {
          personId: person.personId.toString(),
          messageLength: trimmedMessage.length,
        });
      }
      setIsSubmitted(true);
    } catch {
      showSnackbar(
        "Something went wrong while submitting your feedback. Please try again.",
      );
    }
  };

  return {
    isModalVisible,
    openModal,
    closeModal: () => setIsModalVisible(false),
    selectedVote,
    selectVote: setSelectedVote,
    message,
    setMessage,
    send: () => void submit(),
    isSending,
    isSubmitted,
  };
}

export type CaseNoteSummaryFeedback = ReturnType<
  typeof useCaseNoteSummaryFeedback
>;
