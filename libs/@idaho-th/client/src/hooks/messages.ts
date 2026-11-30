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

import { trpc } from "../trpc/client";
import {
  getPostMessageErrorMessage,
  MARK_READ_ERROR_MESSAGE,
} from "../utils/errors/messages.errors";
import { toastError } from "../utils/toasts";

const MESSAGES_PAGE_SIZE = 50;

// No polling: every modal open refetches, and a send or a read invalidates.
const threadQueryOptions = {
  staleTime: 0,
  getNextPageParam: (page: { nextCursor: string | null }) =>
    page.nextCursor ?? undefined,
};

export const useStaffInbox = (
  applicationId: string | undefined,
  enabled: boolean,
) =>
  trpc.messages.staff.getInbox.useQuery(
    { applicationId: applicationId ?? "" },
    { enabled: enabled && !!applicationId, staleTime: 0 },
  );

/**
 * A one-off fresh read of the inbox, for an action rather than a view.
 * `staleTime: 0` forces the request: the inbox badges keep this query cached,
 * and the client-wide `staleTime: Infinity` would otherwise return that copy.
 */
export const useFetchStaffInbox = () => {
  const utils = trpc.useUtils();
  return (applicationId: string) =>
    utils.messages.staff.getInbox.fetch(
      { applicationId },
      { staleTime: 0, meta: { suppressGlobalError: true } },
    );
};

export const useProviderUnreadMessageCount = (
  applicationId: string | undefined,
  enabled: boolean,
) =>
  trpc.messages.provider.getUnreadCount.useQuery(
    { applicationId: applicationId ?? "" },
    { enabled: enabled && !!applicationId, staleTime: 0 },
  );

/** Staff: unread across every provider thread. Provider: its one thread. */
export const useUnreadMessageCount = (
  applicationId: string | undefined,
  isStaff: boolean,
  enabled: boolean,
): number => {
  const inbox = useStaffInbox(applicationId, enabled && isStaff);
  const provider = useProviderUnreadMessageCount(
    applicationId,
    enabled && !isStaff,
  );
  const count = isStaff ? inbox.data?.totalUnread : provider.data?.unreadCount;
  return count ?? 0;
};

export const useStaffThread = (
  applicationId: string,
  providerApplicationId: string,
  enabled: boolean,
) =>
  trpc.messages.staff.getThread.useInfiniteQuery(
    { applicationId, providerApplicationId, limit: MESSAGES_PAGE_SIZE },
    { ...threadQueryOptions, enabled },
  );

export const useProviderThread = (applicationId: string, enabled: boolean) =>
  trpc.messages.provider.getThread.useInfiniteQuery(
    { applicationId, limit: MESSAGES_PAGE_SIZE },
    { ...threadQueryOptions, enabled },
  );

type TrpcUtils = ReturnType<typeof trpc.useUtils>;

/**
 * Every write that can change a provider's thread re-reads it through here:
 * the thread, its unread badge, and the application detail that carries the
 * open info request, so a new mutation cannot forget one of them.
 */
export const invalidateProviderThread = (
  utils: TrpcUtils,
  applicationId: string,
) => {
  void utils.messages.provider.getThread.invalidate({ applicationId });
  void utils.messages.provider.getUnreadCount.invalidate({ applicationId });
  void utils.housingApplication.getProviderApplicationById.invalidate({
    applicationId,
  });
};

/**
 * The staff side of `invalidateProviderThread`: the thread, the inbox, and the
 * provider list that carries each open info request.
 */
export const invalidateStaffThread = (
  utils: TrpcUtils,
  {
    applicationId,
    providerApplicationId,
  }: { applicationId: string; providerApplicationId: string },
) => {
  void utils.messages.staff.getThread.invalidate({
    applicationId,
    providerApplicationId,
  });
  void utils.messages.staff.getInbox.invalidate({ applicationId });
  void utils.housingApplication.getStaffApplicationProviders.invalidate({
    applicationId,
  });
};

export const usePostStaffMessage = () => {
  const utils = trpc.useUtils();
  return trpc.messages.staff.postMessage.useMutation({
    meta: { suppressGlobalError: true },
    // Queued offline sends would sit "sending" with no feedback; fail fast instead.
    networkMode: "always",
    onSuccess: (_, variables) => invalidateStaffThread(utils, variables),
    onError: (error) => toastError(getPostMessageErrorMessage(error)),
  });
};

/** Staff: one message to every provider still on the case; the server picks them. */
export const usePostStaffBroadcast = () => {
  const utils = trpc.useUtils();
  return trpc.messages.staff.postBroadcast.useMutation({
    meta: { suppressGlobalError: true },
    networkMode: "always",
    onSuccess: (_, { applicationId }) => {
      void utils.messages.staff.getThread.invalidate({ applicationId });
      void utils.messages.staff.getInbox.invalidate({ applicationId });
    },
    onError: (error) => toastError(getPostMessageErrorMessage(error)),
  });
};

export const usePostProviderMessage = () => {
  const utils = trpc.useUtils();
  return trpc.messages.provider.postMessage.useMutation({
    meta: { suppressGlobalError: true },
    networkMode: "always",
    onSuccess: (_, { applicationId }) =>
      invalidateProviderThread(utils, applicationId),
    onError: (error) => toastError(getPostMessageErrorMessage(error)),
  });
};

// Nothing marked means nothing changed; skipping the refetch then is also what
// stops the thread's mark-read effect from looping.
export const useMarkStaffThreadRead = () => {
  const utils = trpc.useUtils();
  return trpc.messages.staff.markThreadRead.useMutation({
    meta: { suppressGlobalError: true },
    onSuccess: ({ markedReadCount }, variables) => {
      if (markedReadCount === 0) return;
      invalidateStaffThread(utils, variables);
      void utils.housingApplication.getByStaff.invalidate();
    },
    onError: () => toastError(MARK_READ_ERROR_MESSAGE),
  });
};

export const useMarkProviderThreadRead = () => {
  const utils = trpc.useUtils();
  return trpc.messages.provider.markThreadRead.useMutation({
    meta: { suppressGlobalError: true },
    onSuccess: ({ markedReadCount }, { applicationId }) => {
      if (markedReadCount === 0) return;
      invalidateProviderThread(utils, applicationId);
      void utils.housingApplication.getProviderApplications.invalidate();
    },
    onError: () => toastError(MARK_READ_ERROR_MESSAGE),
  });
};
