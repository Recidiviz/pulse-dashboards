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

import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TRPCClientError } from "@trpc/client";
import { axe } from "jest-axe";
import type { ReactNode } from "react";
import toast from "react-hot-toast";

import {
  INFO_REQUEST_ERRORS,
  USER_ROLE,
  type UserRole,
} from "~@idaho-th/shared";

import type { ThreadMessage } from "../../../interfaces/common";
import { ProviderPreviewModal } from "../ProviderPreviewModal";
import { StaffPreviewModal } from "../StaffPreviewModal";

const trpcError = (code: string, message: string) =>
  Object.assign(new TRPCClientError(message), { data: { code } });

// Observable, like the real store, so mounted observer views react to changes.
const messagesState = await vi.hoisted(async () => {
  const { observable } = await import("mobx");
  return observable({
    composerIntent: "none",
    activeProviderAppIdInMessages: null as string | null,
    set(
      composerIntent: string,
      activeProviderAppIdInMessages: string | null = null,
    ) {
      this.composerIntent = composerIntent;
      this.activeProviderAppIdInMessages = activeProviderAppIdInMessages;
    },
  });
});

const testDoubles = vi.hoisted(() => ({
  activeTab: "applicationDetails",
  currentApplication: undefined as Record<string, unknown> | undefined,
  currentFormValues: {
    clientFullName: "John Doe",
    cmPoEmail: "cm@example.gov",
    cmPoName: "Casey Manager",
    cmPoPhone: "208-555-0100",
    currentFacilityLocation: "Test Facility",
    dob: "01/01/1990",
    faithBasedPreferred: true,
    gender: "Male",
    idocNumber: "999999",
    legalCurrentStatus: "Rider",
    legalSexOffenderRegistry: false,
    preferredDistrict: ["District 1"],
    preferredProviders: ["provider-a"],
    tpdHousingNeededDate: "07/01/2026",
    violenceHistoryDors: false,
  },
  advanceApplicationStage: vi.fn(),
  user: {
    nickname: "Casey Manager",
    providerPseudonymizedId: undefined as string | undefined,
    role: undefined as UserRole | undefined, // set to USER_ROLE.STAFF in beforeEach
  },
  postStaffInfoReply: vi.fn(),
  sendApplicationToProviders: vi.fn(),
  setApprovalDecision: vi.fn(),
  submitProviderResponse: vi.fn(),
  editProviderInfoRequestMessage: vi.fn(),
  setActiveTab: vi.fn(),
  resetPreviewModalStore: vi.fn(),
  unreadMessageCount: 0,
  staffInboxEntries: [] as Array<Record<string, unknown>>,
  staffInboxStatus: { isError: false, isLoading: false },
  threadMessages: [] as ThreadMessage[],
  threadIsReadOnly: false,
  threadUnreadCount: 0,
  threadFetchedAt: new Date("2026-06-13T12:00:00.000Z"),
  threadHasNextPage: false,
  fetchNextPage: vi.fn(),
  postStaffMessage: vi.fn(),
  postStaffBroadcast: vi.fn(),
  postProviderMessage: vi.fn(),
  markStaffThreadRead: vi.fn(),
  markProviderThreadRead: vi.fn(),
  useStaffApplicationProviders: vi.fn(),
  useStaffApplicationById: vi.fn(),
  useProviderApplicationById: vi.fn(),
  useCurrentApplicationDetail: vi.fn(),
  useProvidersWithEligibility: vi.fn(),
  trpcUtils: {
    housingApplication: {
      getByStaff: { invalidate: vi.fn() },
      getProviderApplications: { invalidate: vi.fn() },
    },
  },
}));

vi.mock("react-hot-toast", () => {
  const toast = vi.fn();
  return {
    default: Object.assign(toast, {
      error: vi.fn(),
      success: vi.fn(),
    }),
  };
});

vi.mock("../../../hooks/useIsMobile", () => ({
  breakpoints: {
    mobile: 480,
    tablet: 768,
  },
  default: () => ({ isTablet: false }),
}));

vi.mock("../../../datastores/IdahoTHStoreContext", () => ({
  useIdahoTHStore: () => ({
    rootStore: {
      userStore: {
        user: testDoubles.user,
      },
    },
  }),
  useHousingApplicationsStore: () => ({
    currentApplicationId: "application-1",
  }),
  usePreviewModalStore: () => ({
    activeTab: testDoubles.activeTab,
    get composerIntent() {
      return messagesState.composerIntent;
    },
    get activeProviderAppIdInMessages() {
      return messagesState.activeProviderAppIdInMessages;
    },
    reset: testDoubles.resetPreviewModalStore,
    setActiveTab: (tab: string) => {
      testDoubles.activeTab = tab;
      testDoubles.setActiveTab(tab);
    },
    openMessages: (intent = "none", providerApplicationId?: string) => {
      messagesState.set(
        intent,
        providerApplicationId ?? messagesState.activeProviderAppIdInMessages,
      );
      testDoubles.activeTab = "messages";
      testDoubles.setActiveTab("messages");
    },
    clearComposerIntent: () => {
      messagesState.set("none", messagesState.activeProviderAppIdInMessages);
    },
    setActiveProviderAppIdInMessages: (id: string | null) => {
      messagesState.set("none", id);
    },
    openInbox: () => {
      messagesState.set("none", null);
      testDoubles.activeTab = "messages";
      testDoubles.setActiveTab("messages");
    },
  }),
  useUserStore: () => ({
    user: testDoubles.user,
  }),
}));

vi.mock("../../../hooks/housingApplication", () => ({
  useAdvanceApplicationStage: () => ({
    isPending: false,
    mutate: testDoubles.advanceApplicationStage,
  }),
  useEditProviderInfoRequestMessage: () => ({
    isPending: false,
    mutate: testDoubles.editProviderInfoRequestMessage,
  }),
  useProviderHomePlan: () => ({
    data: undefined,
    isLoading: false,
  }),
  usePostStaffInfoReply: () => ({
    isPending: false,
    mutate: testDoubles.postStaffInfoReply,
  }),
  useProvidersWithEligibility: testDoubles.useProvidersWithEligibility,
  useSendApplicationToProviders: () => ({
    isPending: false,
    mutate: testDoubles.sendApplicationToProviders,
  }),
  useSetApprovalDecision: () => ({
    isPending: false,
    mutate: testDoubles.setApprovalDecision,
  }),
  useStaffHomePlan: () => ({
    data: undefined,
    isLoading: false,
  }),
  useSubmitProviderResponse: () => ({
    isPending: false,
    mutate: testDoubles.submitProviderResponse,
  }),
  useToggleEligibleProviderSelection: () => ({
    mutate: vi.fn(),
  }),
  useUpdateHousingApplication: () => ({
    mutate: vi.fn(),
  }),
}));

vi.mock("../../../hooks/messages", () => {
  const threadQuery = () => ({
    data: {
      pages: [
        {
          isReadOnly: testDoubles.threadIsReadOnly,
          messages: testDoubles.threadMessages,
          nextCursor: null,
          unreadCount: testDoubles.threadUnreadCount,
          fetchedAt: testDoubles.threadFetchedAt,
        },
      ],
    },
    fetchNextPage: testDoubles.fetchNextPage,
    hasNextPage: testDoubles.threadHasNextPage,
    isError: false,
    isFetchNextPageError: false,
    isFetching: false,
    isFetchingNextPage: false,
    isLoading: false,
    isSuccess: true,
  });

  return {
    useMarkProviderThreadRead: () => ({
      mutate: testDoubles.markProviderThreadRead,
    }),
    useMarkStaffThreadRead: () => ({ mutate: testDoubles.markStaffThreadRead }),
    usePostProviderMessage: () => ({
      isPending: false,
      mutate: testDoubles.postProviderMessage,
    }),
    usePostStaffMessage: () => ({
      isPending: false,
      mutate: testDoubles.postStaffMessage,
    }),
    usePostStaffBroadcast: () => ({
      isPending: false,
      mutate: testDoubles.postStaffBroadcast,
    }),
    useProviderThread: threadQuery,
    useStaffInbox: () => ({
      data: {
        entries: testDoubles.staffInboxEntries,
        totalUnread: testDoubles.unreadMessageCount,
      },
      isSuccess: true,
      ...testDoubles.staffInboxStatus,
    }),
    useStaffThread: threadQuery,
    useUnreadMessageCount: () => testDoubles.unreadMessageCount,
    useFetchStaffInbox: () => async () => ({
      entries: testDoubles.staffInboxEntries,
      totalUnread: testDoubles.unreadMessageCount,
    }),
  };
});

vi.mock("../../../hooks/useApplicationDetail", () => ({
  useStaffApplicationProviders: testDoubles.useStaffApplicationProviders,
  useStaffApplicationById: testDoubles.useStaffApplicationById,
  useProviderApplicationById: testDoubles.useProviderApplicationById,
  useCurrentApplicationDetail: testDoubles.useCurrentApplicationDetail,
  useDismissProviderAlert: () => ({
    mutate: vi.fn(),
  }),
  useDismissStaffAlert: () => ({
    mutate: vi.fn(),
  }),
}));

vi.mock("../../../trpc/client", () => ({
  trpc: {
    useUtils: () => testDoubles.trpcUtils,
  },
}));

vi.mock("../../../hooks/useTimeline", () => ({
  useStaffTimeline: () => ({
    data: { events: [], newEventCount: 0 },
    isLoading: false,
    isSuccess: false,
  }),
  useProviderTimeline: () => ({
    data: { events: [], newEventCount: 0 },
    isLoading: false,
    isSuccess: false,
  }),
  useMarkStaffModalOpened: () => ({
    mutate: vi.fn(),
  }),
  useMarkProviderModalOpened: () => ({
    mutate: vi.fn(),
  }),
}));

vi.mock("../../Modal/Modal", () => ({
  Modal: ({ children, isOpen }: { children: ReactNode; isOpen: boolean }) =>
    isOpen ? <div>{children}</div> : null,
}));

vi.mock(
  "../StaffPreviewModal/StaffApplicationDetailsView/StaffApplicationDetailsView",
  () => ({
    StaffApplicationDetailsView: () => <div>Application details content</div>,
  }),
);

vi.mock(
  "../StaffPreviewModal/EligibleProvidersView/ProviderCard/ProviderCard",
  () => ({
    ProviderCard: ({
      provider,
    }: {
      provider: {
        isPreferred?: boolean;
        name: string;
      };
    }) => (
      <div data-is-preferred={provider.isPreferred} data-testid="provider-card">
        {provider.name}
      </div>
    ),
  }),
);

vi.mock("react-pdf", () => ({
  Document: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Page: () => <div />,
  pdfjs: {
    GlobalWorkerOptions: {},
  },
}));

vi.mock("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url", () => ({
  default: "",
}));

vi.mock("react-use-clipboard", () => ({
  default: () => [false, vi.fn()],
}));

vi.mock("../../assets/arrow-down.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/arrow-left.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/building-icon.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/calendar.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/check.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/document.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/home.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/message.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/house-icon.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/pin-icon.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/quotes-icon.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/search-icon.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/tabler-icon-bed.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/tabler-icon-corner-down-right.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/tabler-icon-clock.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/tabler-icon-mail.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/tabler-icon-notes.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/tabler-icon-phone.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/timeline.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/trash-icon.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/upload.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/user-icon.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/x.svg?react", () => ({
  default: () => <svg />,
}));
vi.mock("../../assets/x-solid.svg?react", () => ({
  default: () => <svg />,
}));

describe("PreviewModal", () => {
  const setProviderUser = () => {
    testDoubles.user = {
      nickname: "Acme Housing Partners",
      providerPseudonymizedId: "provider-1",
      role: USER_ROLE.PROVIDER,
    };
  };

  const renderProviderPreviewModal = (applicationId = "application-1") => {
    setProviderUser();
    return render(
      <ProviderPreviewModal
        isOpen
        application={{ id: applicationId, stage: "APPLICATION" }}
        onClose={vi.fn()}
      />,
    );
  };

  beforeEach(() => {
    testDoubles.activeTab = "applicationDetails";
    messagesState.set("none");
    testDoubles.unreadMessageCount = 0;
    testDoubles.staffInboxEntries = [];
    testDoubles.staffInboxStatus = { isError: false, isLoading: false };
    testDoubles.threadMessages = [];
    testDoubles.threadIsReadOnly = false;
    testDoubles.threadUnreadCount = 0;
    testDoubles.threadHasNextPage = false;
    testDoubles.currentApplication = {
      id: "application-1",
      eligibleProviders: [],
      formData: testDoubles.currentFormValues,
      providerApplications: [],
      sentToProvidersAt: null,
      stage: "APPLICATION",
      subStage: "PROVIDER_REVIEW",
    };
    testDoubles.user = {
      nickname: "J. Doe",
      providerPseudonymizedId: undefined,
      role: USER_ROLE.STAFF,
    };
    testDoubles.advanceApplicationStage.mockReset();
    testDoubles.postStaffInfoReply.mockReset();
    testDoubles.resetPreviewModalStore.mockReset();
    testDoubles.sendApplicationToProviders.mockReset();
    testDoubles.submitProviderResponse.mockReset();
    testDoubles.editProviderInfoRequestMessage.mockReset();
    testDoubles.setActiveTab.mockReset();
    testDoubles.useStaffApplicationProviders.mockReset();
    testDoubles.useStaffApplicationProviders.mockReturnValue({
      data: { providers: [] },
      isError: false,
      isLoading: false,
    });
    testDoubles.useStaffApplicationById.mockReset();
    testDoubles.useStaffApplicationById.mockImplementation(() => ({
      data: testDoubles.currentApplication,
      isError: false,
      isLoading: false,
      isSuccess: true,
    }));
    testDoubles.useProviderApplicationById.mockReset();
    testDoubles.useProviderApplicationById.mockImplementation(() => ({
      data: testDoubles.currentApplication,
      isError: false,
      isLoading: false,
      isSuccess: true,
    }));
    testDoubles.useCurrentApplicationDetail.mockReset();
    testDoubles.useCurrentApplicationDetail.mockImplementation(() => ({
      formData: testDoubles.currentFormValues,
      preferredProviders: [],
    }));
    testDoubles.useProvidersWithEligibility.mockReset();
    testDoubles.useProvidersWithEligibility.mockReturnValue({
      data: { providers: [] },
      isError: false,
      isLoading: false,
    });
    vi.mocked(toast).mockReset();
    vi.mocked(toast.error).mockReset();
    vi.mocked(toast.success).mockReset();
  });

  describe("Messages tab", () => {
    const sentApplication = {
      id: "application-1",
      eligibleProviders: [],
      formData: testDoubles.currentFormValues,
      provider: { name: "Acme Housing Partners" },
      providerApplicationId: "provider-application-1",
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
      stage: "APPLICATION",
      subStage: "PROVIDER_REVIEW",
    };
    const staffModal = () => (
      <StaffPreviewModal
        isOpen
        application={{ id: "application-1", stage: "APPLICATION" }}
        onClose={vi.fn()}
        onDuplicated={vi.fn()}
      />
    );
    const inboxEntry = (
      providerApplicationId: string,
      providerName: string,
    ) => ({
      lastMessageAt: new Date("2026-06-12T15:00:00.000Z"),
      lastMessageBody: `Hello from ${providerName}`,
      providerApplicationId,
      providerName,
      stage: "APPLICATION",
      subStage: "PROVIDER_REVIEW",
      unreadCount: 1,
    });
    const threadMessage = (
      id: string,
      senderType: ThreadMessage["senderType"],
      body: string,
    ): ThreadMessage => ({
      body,
      canEdit: false,
      createdAt: new Date("2026-06-12T15:00:00.000Z"),
      editedAt: null,
      id,
      infoRequest: null,
      isOwn: false,
      readAt: null,
      senderType,
      tag: null,
    });
    const REQUEST = "Please send the medication list.";
    const infoRequestMessage = (
      infoRequest: Partial<NonNullable<ThreadMessage["infoRequest"]>>,
    ): ThreadMessage => ({
      ...threadMessage("m-request", "PROVIDER", REQUEST),
      tag: "INFO_REQUEST",
      infoRequest: {
        canEdit: false,
        canReply: false,
        isOpen: true,
        reply: null,
        ...infoRequest,
      },
    });

    beforeEach(() => {
      testDoubles.currentApplication = sentApplication;
    });

    test("badges the tab and shows a sidebar alert that only reading clears", async () => {
      const user = userEvent.setup();
      testDoubles.unreadMessageCount = 3;

      renderProviderPreviewModal();

      const sidebar = screen.getByRole("complementary");
      expect(
        within(sidebar).getByRole("button", { name: /^Messages/ }),
      ).toHaveTextContent("3");
      const alert = within(sidebar).getByRole("button", {
        name: "You have 3 new messages",
      });
      expect(
        within(sidebar).queryByRole("button", { name: /Dismiss/ }),
      ).not.toBeInTheDocument();

      await act(async () => {
        await user.click(alert);
      });

      expect(testDoubles.setActiveTab).toHaveBeenLastCalledWith("messages");
    });

    test("shows who sent each message and marks the thread read on open", () => {
      testDoubles.activeTab = "messages";
      testDoubles.threadUnreadCount = 1;
      testDoubles.threadMessages = [
        {
          ...threadMessage("m-2", "PROVIDER", "We can take him on the 1st."),
          createdAt: new Date("2026-06-13T15:00:00.000Z"),
        },
        threadMessage("m-1", "STAFF", "Is a bed open?"),
      ];

      renderProviderPreviewModal();

      const items = within(
        screen.getByRole("list", { name: "Messages with Case Manager" }),
      ).getAllByRole("listitem");
      // Oldest first, with a day divider before each new day.
      expect(items[0]).toHaveTextContent("Jun 12, 2026");
      // A provider sees who wrote each message.
      expect(items[1]).toHaveTextContent("Case Manager");
      expect(items[1]).toHaveTextContent("Is a bed open?");
      expect(items[2]).toHaveTextContent("Jun 13, 2026");
      expect(items[3]).toHaveTextContent("Acme Housing Partners");
      expect(testDoubles.markProviderThreadRead).toHaveBeenCalledWith({
        applicationId: "application-1",
        seenAt: testDoubles.threadFetchedAt,
      });
    });

    test("takes a CM to the inbox, not an earlier thread, from the sidebar alert", async () => {
      const user = userEvent.setup();
      testDoubles.activeTab = "providers";
      testDoubles.unreadMessageCount = 1;
      testDoubles.staffInboxEntries = [
        inboxEntry("provider-app-a", "Provider A"),
        inboxEntry("provider-app-b", "Provider B"),
      ];
      // Provider A's thread was viewed earlier in this modal session.
      messagesState.set("none", "provider-app-a");
      const view = render(staffModal());

      await act(async () => {
        await user.click(
          screen.getByRole("button", { name: "You have a new message" }),
        );
      });
      view.rerender(staffModal());

      expect(
        screen.getByRole("list", { name: "Conversations with providers" }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { name: "Provider A" }),
      ).not.toBeInTheDocument();
    });

    test("hides the composer on a read-only thread", () => {
      testDoubles.activeTab = "messages";
      testDoubles.threadIsReadOnly = true;
      testDoubles.threadMessages = [threadMessage("m-1", "STAFF", "Hi")];

      renderProviderPreviewModal();

      expect(screen.getByText("Hi")).toBeInTheDocument();
      expect(
        screen.queryByRole("textbox", { name: "Message" }),
      ).not.toBeInTheDocument();
    });

    test("invites the first message when the thread is empty", () => {
      testDoubles.activeTab = "messages";

      renderProviderPreviewModal();

      expect(screen.getByText("No messages yet")).toBeInTheDocument();
      expect(testDoubles.markProviderThreadRead).not.toHaveBeenCalled();
    });

    test("loads older messages on demand", async () => {
      const user = userEvent.setup();
      testDoubles.activeTab = "messages";
      testDoubles.threadHasNextPage = true;
      testDoubles.threadMessages = [threadMessage("m-1", "STAFF", "Hi")];

      renderProviderPreviewModal();
      await act(async () => {
        await user.click(
          screen.getByRole("button", { name: "Load older messages" }),
        );
      });

      expect(testDoubles.fetchNextPage).toHaveBeenCalled();
    });

    test("has no accessibility violations in the thread and composer", async () => {
      testDoubles.activeTab = "messages";
      testDoubles.threadMessages = [threadMessage("m-1", "STAFF", "Hi")];

      renderProviderPreviewModal();

      const panel = screen.getByRole("form", { name: "Send a message" })
        .parentElement as HTMLElement;
      expect(await axe(panel)).toHaveNoViolations();
    });

    test("gives a CM an inbox per provider, then the chosen thread", async () => {
      const user = userEvent.setup();
      testDoubles.activeTab = "messages";
      testDoubles.threadUnreadCount = 1;
      testDoubles.staffInboxEntries = [
        inboxEntry("provider-app-a", "Provider A"),
        inboxEntry("provider-app-b", "Provider B"),
      ];

      render(staffModal());
      const inbox = screen.getByRole("list", {
        name: "Conversations with providers",
      });
      expect(within(inbox).getByText("Hello from Provider A")).toBeVisible();

      await act(async () => {
        await user.click(
          within(inbox).getByRole("button", { name: "Provider B, 1 unread" }),
        );
      });

      expect(
        screen.getByRole("heading", { name: "Provider B" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Back to all conversations" }),
      ).toBeInTheDocument();
      expect(testDoubles.markStaffThreadRead).toHaveBeenCalledWith({
        applicationId: "application-1",
        providerApplicationId: "provider-app-b",
        seenAt: testDoubles.threadFetchedAt,
      });
    });

    test("opens a CM's only provider thread directly", async () => {
      const user = userEvent.setup();
      testDoubles.activeTab = "messages";
      testDoubles.staffInboxEntries = [
        inboxEntry("provider-app-a", "Provider A"),
      ];

      render(staffModal());
      await act(async () => {
        await user.type(
          screen.getByRole("textbox", { name: "Message" }),
          "Pickup is at 9am.",
        );
        await user.click(screen.getByRole("button", { name: "Send" }));
      });

      expect(
        screen.queryByRole("button", { name: "Back to all conversations" }),
      ).not.toBeInTheDocument();
      expect(testDoubles.postStaffMessage).toHaveBeenCalledWith(
        {
          applicationId: "application-1",
          body: "Pickup is at 9am.",
          providerApplicationId: "provider-app-a",
        },
        { onSuccess: expect.any(Function), onError: expect.any(Function) },
      );
    });

    describe("after a release date change", () => {
      const STARTER =
        "The estimated release date has been changed for this applicant because...";
      const BANNER =
        "You have updated the Est. Release Date for this application.";

      beforeEach(() => {
        testDoubles.activeTab = "messages";
        testDoubles.staffInboxEntries = [
          inboxEntry("provider-app-a", "Provider A"),
          inboxEntry("provider-app-b", "Provider B"),
        ];
        testDoubles.postStaffMessage.mockReset();
        testDoubles.postStaffBroadcast.mockReset();
      });

      test("prompts in the provider's thread, with Send held until the starter is finished", async () => {
        const user = userEvent.setup();
        messagesState.set("releaseDate", "provider-app-a");

        render(staffModal());

        expect(screen.getByText(BANNER)).toBeInTheDocument();
        expect(
          screen.getByText("Your message goes to Provider A."),
        ).toBeInTheDocument();
        const textbox = screen.getByRole("textbox", { name: "Message" });
        expect(textbox).toHaveValue(STARTER);
        expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();

        await act(async () => {
          await user.type(textbox, " the hearing moved.");
          await user.click(screen.getByRole("button", { name: "Send" }));
        });

        expect(testDoubles.postStaffMessage).toHaveBeenCalledWith(
          {
            applicationId: "application-1",
            body: `${STARTER} the hearing moved.`,
            providerApplicationId: "provider-app-a",
          },
          { onSuccess: expect.any(Function), onError: expect.any(Function) },
        );
      });

      test("Cancel in a thread keeps the CM there with a plain composer", async () => {
        const user = userEvent.setup();
        messagesState.set("releaseDate", "provider-app-a");

        render(staffModal());
        await act(async () => {
          await user.click(screen.getByRole("button", { name: "Cancel" }));
        });

        expect(screen.queryByText(BANNER)).not.toBeInTheDocument();
        expect(
          screen.getByRole("heading", { name: "Provider A" }),
        ).toBeInTheDocument();
        expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue(
          "",
        );
      });

      test("broadcasts to all providers, then lands on the inbox", async () => {
        const user = userEvent.setup();
        testDoubles.postStaffBroadcast.mockImplementation(
          (_input, options: { onSuccess: () => void }) => options.onSuccess(),
        );
        messagesState.set("releaseDate", null);

        render(staffModal());

        expect(
          screen.getByRole("heading", { name: "All providers" }),
        ).toBeInTheDocument();
        expect(screen.getByText(BANNER)).toBeInTheDocument();
        expect(
          screen.getByText(
            "Goes to all active providers you sent this application to.",
          ),
        ).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();

        await act(async () => {
          await user.type(
            screen.getByRole("textbox", { name: "Message" }),
            " the hearing moved.",
          );
          await user.click(screen.getByRole("button", { name: "Send" }));
        });

        expect(testDoubles.postStaffBroadcast).toHaveBeenCalledWith(
          {
            applicationId: "application-1",
            body: `${STARTER} the hearing moved.`,
          },
          { onSuccess: expect.any(Function) },
        );
        expect(testDoubles.postStaffMessage).not.toHaveBeenCalled();
        expect(
          screen.getByRole("list", { name: "Conversations with providers" }),
        ).toBeInTheDocument();
      });

      test("Cancel in the broadcast view returns to the inbox", async () => {
        const user = userEvent.setup();
        messagesState.set("releaseDate", null);

        render(staffModal());
        await act(async () => {
          await user.click(screen.getByRole("button", { name: "Cancel" }));
        });

        expect(testDoubles.postStaffBroadcast).not.toHaveBeenCalled();
        expect(
          screen.getByRole("list", { name: "Conversations with providers" }),
        ).toBeInTheDocument();
      });
    });

    test("has no messaging before the application reaches providers", () => {
      testDoubles.activeTab = "messages";
      testDoubles.currentApplication = {
        ...sentApplication,
        sentToProvidersAt: null,
        stage: "DRAFT",
      };

      render(staffModal());

      expect(
        screen.getByText(
          "Messages open once this application is sent to providers.",
        ),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("textbox", { name: "Message" }),
      ).not.toBeInTheDocument();
    });

    test.each([
      [{ isError: false, isLoading: true }, "Loading conversations…"],
      [{ isError: true, isLoading: false }, "Conversations couldn't load"],
    ])("shows the CM inbox state %o", (status, text) => {
      testDoubles.activeTab = "messages";
      testDoubles.staffInboxStatus = status;

      render(staffModal());

      expect(screen.getByText(text)).toBeInTheDocument();
      expect(
        screen.queryByText("No conversations yet"),
      ).not.toBeInTheDocument();
    });

    test("says once that a request has closed and drops reply mode", () => {
      testDoubles.activeTab = "messages";
      testDoubles.staffInboxEntries = [
        inboxEntry("provider-app-a", "Provider A"),
      ];
      testDoubles.threadMessages = [
        infoRequestMessage({ isOpen: false, canReply: false }),
      ];
      messagesState.set("replyInfoRequest", "provider-app-a");

      render(staffModal());

      expect(toast.error).toHaveBeenCalledTimes(1);
      expect(toast.error).toHaveBeenCalledWith(
        "This info request has closed.",
        expect.anything(),
      );
      expect(messagesState.composerIntent).toBe("none");
      expect(
        screen.queryByRole("button", { name: "Send reply" }),
      ).not.toBeInTheDocument();
    });

    test("points up the thread when the request may be on an older page", () => {
      testDoubles.activeTab = "messages";
      testDoubles.staffInboxEntries = [
        inboxEntry("provider-app-a", "Provider A"),
      ];
      testDoubles.threadHasNextPage = true;
      messagesState.set("replyInfoRequest", "provider-app-a");

      render(staffModal());

      expect(toast).toHaveBeenCalledWith(
        "The info request is further up. Load older messages to find it.",
        expect.anything(),
      );
      expect(toast.error).not.toHaveBeenCalled();
      expect(messagesState.composerIntent).toBe("none");
    });

    test("chips info requests and revoke reasons, leaving plain messages bare", () => {
      testDoubles.activeTab = "messages";
      testDoubles.threadMessages = [
        threadMessage("m-plain", "STAFF", "Is a bed open?"),
        infoRequestMessage({ isOpen: false }),
        {
          ...threadMessage("m-revoke", "PROVIDER", "The bed is gone."),
          tag: "REVOKE_REASON",
        },
      ];

      renderProviderPreviewModal();

      const items = within(
        screen.getByRole("list", { name: "Messages with Case Manager" }),
      ).getAllByRole("listitem");
      // items[0] is the day divider.
      expect(items[1]).toHaveTextContent("Approval revoked");
      expect(items[2]).toHaveTextContent("Info request");
      expect(items[3]).not.toHaveTextContent(/Info request|Approval revoked/);
      expect(
        screen.queryByRole("button", { name: "Reply" }),
      ).not.toBeInTheDocument();
    });

    test("lets a CM reply to an open request from the thread", async () => {
      const user = userEvent.setup();
      testDoubles.activeTab = "messages";
      testDoubles.staffInboxEntries = [
        inboxEntry("provider-app-a", "Provider A"),
      ];
      testDoubles.threadMessages = [infoRequestMessage({ canReply: true })];
      const view = render(staffModal());

      await act(async () => {
        await user.click(screen.getByRole("button", { name: "Reply" }));
      });
      view.rerender(staffModal());

      expect(screen.getByText("Replying to info request")).toBeInTheDocument();
      expect(
        within(screen.getByRole("status")).getByText(REQUEST),
      ).toBeVisible();
      const send = screen.getByRole("button", { name: "Send reply" });
      expect(send).toBeDisabled();

      await act(async () => {
        await user.type(
          screen.getByRole("textbox", { name: "Message" }),
          "The list is attached.",
        );
        await user.click(send);
      });

      expect(testDoubles.postStaffInfoReply).toHaveBeenCalledWith(
        {
          applicationId: "application-1",
          message: "The list is attached.",
          providerApplicationId: "provider-app-a",
        },
        { onSuccess: expect.any(Function), onError: expect.any(Function) },
      );
      expect(testDoubles.postStaffMessage).not.toHaveBeenCalled();
    });

    test.each([
      {
        name: "drops reply mode when the request closed meanwhile",
        error: trpcError(
          "NOT_FOUND",
          INFO_REQUEST_ERRORS.OPEN_INFO_REQUEST_NOT_FOUND,
        ),
        expectedIntent: "none",
      },
      {
        name: "keeps reply mode and the text on a retryable error",
        error: trpcError("INTERNAL_SERVER_ERROR", "boom"),
        expectedIntent: "replyInfoRequest",
      },
    ])("$name", async ({ error, expectedIntent }) => {
      const user = userEvent.setup();
      testDoubles.activeTab = "messages";
      testDoubles.staffInboxEntries = [
        inboxEntry("provider-app-a", "Provider A"),
      ];
      testDoubles.threadMessages = [infoRequestMessage({ canReply: true })];
      testDoubles.postStaffInfoReply.mockImplementation(
        (_input, options: { onError: (error: unknown) => void }) =>
          options.onError(error),
      );
      messagesState.set("replyInfoRequest", "provider-app-a");
      render(staffModal());

      await act(async () => {
        await user.type(
          screen.getByRole("textbox", { name: "Message" }),
          "The list is attached.",
        );
        await user.click(screen.getByRole("button", { name: "Send reply" }));
      });

      expect(messagesState.composerIntent).toBe(expectedIntent);
      if (expectedIntent !== "none") {
        expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue(
          "The list is attached.",
        );
      }
    });

    test("opens reply mode from the card straight into the right provider's thread", () => {
      testDoubles.activeTab = "messages";
      testDoubles.staffInboxEntries = [
        inboxEntry("provider-app-a", "Provider A"),
        inboxEntry("provider-app-b", "Provider B"),
      ];
      testDoubles.threadMessages = [infoRequestMessage({ canReply: true })];
      messagesState.set("replyInfoRequest", "provider-app-b");

      render(staffModal());

      expect(
        screen.getByRole("heading", { name: "Provider B" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Send reply" }),
      ).toBeInTheDocument();
    });

    test("edits the open request from a pre-filled composer", async () => {
      const user = userEvent.setup();
      testDoubles.activeTab = "messages";
      testDoubles.threadMessages = [infoRequestMessage({ canEdit: true })];
      messagesState.set("editInfoRequest");

      renderProviderPreviewModal();

      expect(screen.getByText("Editing your info request")).toBeInTheDocument();
      const composer = screen.getByRole("textbox", { name: "Message" });
      expect(composer).toHaveValue(REQUEST);
      // Unchanged text is not an edit.
      expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();

      await act(async () => {
        await user.type(composer, " With dosages.");
        await user.click(screen.getByRole("button", { name: "Save" }));
      });

      expect(testDoubles.editProviderInfoRequestMessage).toHaveBeenCalledWith(
        { applicationId: "application-1", message: `${REQUEST} With dosages.` },
        { onSuccess: expect.any(Function), onError: expect.any(Function) },
      );
      expect(testDoubles.submitProviderResponse).not.toHaveBeenCalled();
    });

    test("shows an answered request's reply expanded inside its thread", async () => {
      testDoubles.activeTab = "messages";
      testDoubles.threadMessages = [
        infoRequestMessage({
          isOpen: false,
          reply: threadMessage("m-reply", "STAFF", "The list is attached."),
        }),
      ];

      renderProviderPreviewModal();

      expect(
        screen.queryByRole("button", { name: "Edit" }),
      ).not.toBeInTheDocument();
      const toggle = screen.getByRole("button", { name: "1 reply" });
      expect(toggle).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByText("The list is attached.")).toBeVisible();
      expect(
        within(
          screen.getByRole("list", { name: "Messages with Case Manager" }),
        ).getAllByRole("listitem"),
      ).toHaveLength(2); // The day divider and the request; the reply nests inside.
    });

    test.each([
      ["requestInfo", {}],
      ["editInfoRequest", { canEdit: true }],
    ])(
      "has no accessibility violations in %s mode",
      async (intent, infoRequest) => {
        testDoubles.activeTab = "messages";
        testDoubles.threadMessages = [infoRequestMessage(infoRequest)];
        messagesState.set(intent);

        renderProviderPreviewModal();

        const panel = screen.getByRole("form", { name: "Send a message" })
          .parentElement as HTMLElement;
        expect(await axe(panel)).toHaveNoViolations();
      },
    );

    test("has no accessibility violations in reply mode", async () => {
      testDoubles.activeTab = "messages";
      testDoubles.staffInboxEntries = [
        inboxEntry("provider-app-a", "Provider A"),
      ];
      testDoubles.threadMessages = [infoRequestMessage({ canReply: true })];
      messagesState.set("replyInfoRequest");

      render(staffModal());

      const panel = screen.getByRole("form", { name: "Send a message" })
        .parentElement as HTMLElement;
      expect(await axe(panel)).toHaveNoViolations();
    });

    test("links a revoked approval to that provider's thread", async () => {
      const user = userEvent.setup();
      testDoubles.activeTab = "providers";
      testDoubles.useStaffApplicationProviders.mockReturnValue({
        data: {
          providers: [
            {
              approvalRevoked: {
                createdAt: new Date("2026-06-12T00:00:00.000Z"),
                message: "The bed is no longer available.",
              },
              openInfoRequest: null,
              providerApplicationId: "provider-app-revoked",
              providerId: "provider-revoked",
              providerLocation: {
                acceptedGenders: ["MALE"],
                acceptsRiders: true,
                acceptsSexOffenders: false,
                acceptsViolentCriminals: false,
                district: "District 1",
                faithBased: true,
                id: "provider-revoked-location",
              },
              providerName: "Revoked Provider",
              stage: "APPLICATION",
              status: "DONE",
              subStage: "CONDITIONAL_APPROVAL_REVOKED",
            },
          ],
        },
        isError: false,
        isLoading: false,
      });

      testDoubles.staffInboxEntries = [
        inboxEntry("provider-app-other", "Other Provider"),
        inboxEntry("provider-app-revoked", "Revoked Provider"),
      ];

      const view = render(staffModal());
      expect(
        screen.getByText("The bed is no longer available."),
      ).toBeInTheDocument();

      await act(async () => {
        await user.click(
          screen.getByRole("button", { name: "View in Messages" }),
        );
      });
      view.rerender(staffModal());

      expect(
        screen.getByRole("heading", { name: "Revoked Provider" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("textbox", { name: "Message" }),
      ).toBeInTheDocument();
    });
  });
});
