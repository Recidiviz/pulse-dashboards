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
import type { ReactNode } from "react";
import toast from "react-hot-toast";

import { USER_ROLE, type UserRole } from "~@idaho-th/shared";

import { ProviderPreviewModal } from "../ProviderPreviewModal";
import { StaffPreviewModal } from "../StaffPreviewModal";

// Observable, like the real store, so mounted observer views react to changes.
const messagesState = await vi.hoisted(async () => {
  const { observable } = await import("mobx");
  return observable({
    composerIntent: "none",
    messagesProviderApplicationId: null as string | null,
    set(
      composerIntent: string,
      messagesProviderApplicationId: string | null = null,
    ) {
      this.composerIntent = composerIntent;
      this.messagesProviderApplicationId = messagesProviderApplicationId;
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
  threadMessages: [] as Array<Record<string, unknown>>,
  threadUnreadCount: 0,
  threadFetchedAt: new Date("2026-06-13T12:00:00.000Z"),
  threadHasNextPage: false,
  fetchNextPage: vi.fn(),
  postStaffMessage: vi.fn(),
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
    get messagesProviderApplicationId() {
      return messagesState.messagesProviderApplicationId;
    },
    reset: testDoubles.resetPreviewModalStore,
    setActiveTab: (tab: string) => {
      testDoubles.activeTab = tab;
      testDoubles.setActiveTab(tab);
    },
    openMessages: (intent = "none", providerApplicationId?: string) => {
      messagesState.set(
        intent,
        providerApplicationId ?? messagesState.messagesProviderApplicationId,
      );
      testDoubles.activeTab = "messages";
      testDoubles.setActiveTab("messages");
    },
    clearComposerIntent: () => {
      messagesState.set("none", messagesState.messagesProviderApplicationId);
    },
    setMessagesProviderApplicationId: (id: string | null) => {
      messagesState.set("none", id);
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
          isReadOnly: false,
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
    useProviderThread: threadQuery,
    useStaffInbox: () => ({
      data: {
        entries: testDoubles.staffInboxEntries,
        totalUnread: testDoubles.unreadMessageCount,
      },
      isSuccess: true,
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

  const DECLINE_STARTER =
    "Unfortunately we are unable to accept this resident because...";
  const REVOKE_STARTER =
    "Unfortunately I need to withdraw the approval for this resident because...";

  const providerModal = () => (
    <ProviderPreviewModal
      isOpen
      application={{ id: "application-1", stage: "APPLICATION" }}
      onClose={vi.fn()}
    />
  );
  // The store double is not observable, so a store change needs a re-render.
  const rerenderProviderPreviewModal = (view: ReturnType<typeof render>) =>
    view.rerender(providerModal());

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
    testDoubles.threadMessages = [];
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
    vi.mocked(toast.error).mockReset();
    vi.mocked(toast.success).mockReset();
  });

  test("syncs staff and provider preview details for selected applications", () => {
    const { unmount } = render(
      <StaffPreviewModal
        isOpen
        application={{ id: "staff-application-1", stage: "APPLICATION" }}
        onClose={vi.fn()}
        onDuplicated={vi.fn()}
      />,
    );

    expect(testDoubles.useStaffApplicationById).toHaveBeenCalledWith(
      "staff-application-1",
      true,
    );

    unmount();
    testDoubles.useProviderApplicationById.mockClear();

    renderProviderPreviewModal("provider-application-1");

    expect(testDoubles.useProviderApplicationById).toHaveBeenCalledWith(
      "provider-application-1",
      true,
    );
  });

  test("loads eligible providers with current form values when the Eligible providers tab is clicked", async () => {
    const user = userEvent.setup();

    const { rerender } = render(
      <StaffPreviewModal isOpen onClose={vi.fn()} onDuplicated={vi.fn()} />,
    );

    expect(screen.getByText("Application details content")).toBeInTheDocument();
    expect(testDoubles.useProvidersWithEligibility).not.toHaveBeenCalled();

    await act(async () => {
      await user.click(screen.getByRole("button", { name: /^Providers\b/ }));
    });
    rerender(
      <StaffPreviewModal isOpen onClose={vi.fn()} onDuplicated={vi.fn()} />,
    );

    expect(testDoubles.useProvidersWithEligibility).toHaveBeenCalledWith(
      {
        faithBasedPreferred: true,
        gender: "Male",
        isRider: true,
        isSexOffender: false,
        preferredDistricts: ["District 1"],
        preferredProviders: ["provider-a"],
      },
      undefined,
      { enabled: true },
    );
    expect(screen.getByText("No eligible providers found")).toBeInTheDocument();
  });

  test("shows empty provider state when there are no eligible providers", async () => {
    const user = userEvent.setup();

    const { rerender } = render(
      <StaffPreviewModal isOpen onClose={vi.fn()} onDuplicated={vi.fn()} />,
    );

    await act(async () => {
      await user.click(screen.getByRole("button", { name: /^Providers\b/ }));
    });
    rerender(
      <StaffPreviewModal isOpen onClose={vi.fn()} onDuplicated={vi.fn()} />,
    );

    expect(screen.getByText("No eligible providers found")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Send Application/ }),
    ).not.toBeInTheDocument();
    expect(testDoubles.sendApplicationToProviders).not.toHaveBeenCalled();
  });

  test("shows empty provider state when the application was already sent to all eligible providers", async () => {
    const user = userEvent.setup();

    testDoubles.currentApplication = {
      eligibleProviders: [
        {
          provider: {
            email: "provider-a@example.com",
            id: "provider-a",
            name: "Provider A",
          },
          providerLocation: {
            acceptedGenders: ["MALE"],
            acceptsRiders: true,
            acceptsSexOffenders: false,
            acceptsViolentCriminals: false,
            district: "District 1",
            faithBased: true,
            id: "provider-a-location",
          },
          isSelected: true,
        },
      ],
      formData: testDoubles.currentFormValues,
      providerApplications: [{ providerId: "provider-a" }],
      sentToProvidersAt: null,
    };

    const { rerender } = render(
      <StaffPreviewModal isOpen onClose={vi.fn()} onDuplicated={vi.fn()} />,
    );

    await act(async () => {
      await user.click(screen.getByRole("button", { name: /^Providers\b/ }));
    });
    rerender(
      <StaffPreviewModal isOpen onClose={vi.fn()} onDuplicated={vi.fn()} />,
    );

    expect(
      screen.getByText("Application sent to all recommended providers"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Use the search bar above to add additional providers manually\./i,
      ),
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: /^Send Application/ }),
    ).not.toBeInTheDocument();
    expect(testDoubles.sendApplicationToProviders).not.toHaveBeenCalled();
  });

  test("shows preferred providers before other eligible providers", async () => {
    const user = userEvent.setup();
    testDoubles.currentApplication = {
      eligibleProviders: [
        {
          provider: {
            email: "other-provider@example.com",
            id: "other-provider",
            name: "Other Provider",
          },
          providerLocation: {
            acceptedGenders: ["MALE"],
            acceptsRiders: true,
            acceptsSexOffenders: false,
            acceptsViolentCriminals: false,
            district: "District 1",
            faithBased: true,
            id: "other-location",
          },
        },
        {
          provider: {
            email: "provider-a@example.com",
            id: "provider-a",
            name: "Provider A",
          },
          providerLocation: {
            acceptedGenders: ["MALE"],
            acceptsRiders: true,
            acceptsSexOffenders: false,
            acceptsViolentCriminals: false,
            district: "District 1",
            faithBased: true,
            id: "provider-a-location",
          },
          isSelected: true,
        },
      ],
      formData: testDoubles.currentFormValues,
      providerApplications: [],
      sentToProvidersAt: null,
    };
    const { rerender } = render(
      <StaffPreviewModal isOpen onClose={vi.fn()} onDuplicated={vi.fn()} />,
    );

    await act(async () => {
      await user.click(screen.getByRole("button", { name: /^Providers\b/ }));
    });
    rerender(
      <StaffPreviewModal isOpen onClose={vi.fn()} onDuplicated={vi.fn()} />,
    );

    expect(screen.getByText("Selected Providers (1)")).toBeInTheDocument();
    expect(screen.getByText("Suggestions (1)")).toBeInTheDocument();
    expect(screen.getByText("Provider A")).toBeInTheDocument();
    expect(screen.getByText("Other Provider")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Send Application to 1 Provider" }),
    ).toBeEnabled();
    expect(testDoubles.sendApplicationToProviders).not.toHaveBeenCalled();
  });

  test("sends application to selected providers and shows a success modal", async () => {
    const user = userEvent.setup();
    const currentApplication = {
      eligibleProviders: [
        {
          provider: {
            email: "other-provider@example.com",
            id: "other-provider",
            name: "Other Provider",
          },
          providerLocation: {
            acceptedGenders: ["MALE"],
            acceptsRiders: true,
            acceptsSexOffenders: false,
            acceptsViolentCriminals: false,
            district: "District 1",
            faithBased: true,
            id: "other-location",
          },
        },
        {
          provider: {
            email: "provider-a@example.com",
            id: "provider-a",
            name: "Provider A",
          },
          providerLocation: {
            acceptedGenders: ["MALE"],
            acceptsRiders: true,
            acceptsSexOffenders: false,
            acceptsViolentCriminals: false,
            district: "District 1",
            faithBased: true,
            id: "provider-a-location",
          },
          isSelected: true,
        },
      ],
      formData: testDoubles.currentFormValues,
      providerApplications: [],
      sentToProvidersAt: null,
    };
    testDoubles.currentApplication = currentApplication;
    testDoubles.sendApplicationToProviders.mockImplementation(
      (_input, options) => {
        options?.onSuccess?.();
      },
    );

    const { rerender } = render(
      <StaffPreviewModal isOpen onClose={vi.fn()} onDuplicated={vi.fn()} />,
    );

    await act(async () => {
      await user.click(screen.getByRole("button", { name: /^Providers\b/ }));
    });
    rerender(
      <StaffPreviewModal isOpen onClose={vi.fn()} onDuplicated={vi.fn()} />,
    );

    await act(async () => {
      await user.click(
        screen.getByRole("button", {
          name: "Send Application to 1 Provider",
        }),
      );
    });

    expect(testDoubles.sendApplicationToProviders).toHaveBeenCalledWith(
      {
        applicationId: "application-1",
        providerIds: ["provider-a"],
      },
      { onError: expect.any(Function), onSuccess: expect.any(Function) },
    );
    expect(screen.getByText("1 Application Sent!")).toBeInTheDocument();
  });

  test("shows an error and keeps send enabled when sending application to providers fails", async () => {
    const user = userEvent.setup();
    testDoubles.currentApplication = {
      eligibleProviders: [
        {
          provider: {
            email: "provider-a@example.com",
            id: "provider-a",
            name: "Provider A",
          },
          providerLocation: {
            acceptedGenders: ["MALE"],
            acceptsRiders: true,
            acceptsSexOffenders: false,
            acceptsViolentCriminals: false,
            district: "District 1",
            faithBased: true,
            id: "provider-a-location",
          },
          isSelected: true,
        },
      ],
      formData: testDoubles.currentFormValues,
      providerApplications: [],
      sentToProvidersAt: null,
    };
    testDoubles.sendApplicationToProviders.mockImplementation(
      (_input, options) => {
        options?.onError?.(new Error("Send failed"));
      },
    );

    const { rerender } = render(
      <StaffPreviewModal isOpen onClose={vi.fn()} onDuplicated={vi.fn()} />,
    );

    await act(async () => {
      await user.click(screen.getByRole("button", { name: /^Providers\b/ }));
    });
    rerender(
      <StaffPreviewModal isOpen onClose={vi.fn()} onDuplicated={vi.fn()} />,
    );

    const selectedSendButton = screen.getByRole("button", {
      name: "Send Application to 1 Provider",
    });

    await act(async () => {
      await user.click(selectedSendButton);
    });

    expect(testDoubles.sendApplicationToProviders).toHaveBeenCalledWith(
      {
        applicationId: "application-1",
        providerIds: ["provider-a"],
      },
      { onError: expect.any(Function), onSuccess: expect.any(Function) },
    );
    expect(toast.error).toHaveBeenCalledWith(
      "Failed to send application to providers.",
    );
    expect(selectedSendButton).toBeEnabled();
  });

  test("shows provider responses view when application was already sent to providers", async () => {
    const user = userEvent.setup();
    testDoubles.currentApplication = {
      eligibleProviders: [
        {
          provider: {
            email: "provider-a@example.com",
            id: "provider-a",
            name: "Provider A",
          },
          providerLocation: {
            acceptedGenders: ["MALE"],
            acceptsRiders: true,
            acceptsSexOffenders: false,
            acceptsViolentCriminals: false,
            district: "District 1",
            faithBased: true,
            id: "provider-a-location",
          },
        },
      ],
      formData: testDoubles.currentFormValues,
      providerApplications: [{ providerId: "provider-a" }],
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
    };

    const { rerender } = render(
      <StaffPreviewModal isOpen onClose={vi.fn()} onDuplicated={vi.fn()} />,
    );

    await act(async () => {
      await user.click(screen.getByRole("button", { name: /^Providers\b/ }));
    });
    rerender(
      <StaffPreviewModal isOpen onClose={vi.fn()} onDuplicated={vi.fn()} />,
    );

    expect(screen.getByText("No provider responses.")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Application sent" }),
    ).not.toBeInTheDocument();
    expect(testDoubles.sendApplicationToProviders).not.toHaveBeenCalled();
  });

  test("shows provider response cards in staff Providers tab after application is sent", async () => {
    const user = userEvent.setup();
    testDoubles.currentApplication = {
      eligibleProviders: [],
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
    };
    testDoubles.useStaffApplicationProviders.mockReturnValue({
      data: {
        providers: [
          {
            contactPhone: "208-555-0101",
            email: "pending@example.com",
            openInfoRequest: null,
            providerApplicationId: "provider-app-pending",
            providerId: "provider-pending",
            providerLocation: {
              acceptedGenders: ["MALE"],
              acceptsRiders: true,
              acceptsSexOffenders: false,
              acceptsViolentCriminals: false,
              addressUsedForPPInvestigation: false,
              city: "Boise",
              district: "District 1",
              faithBased: true,
              housingType: null,
              id: "provider-pending-location",
              populationsServed: null,
              providerId: "provider-pending",
              state: "ID",
              streetAddress: "1 Main St",
              zip: "83702",
            },
            providerName: "Pending Provider",
            stage: "APPLICATION",
            status: "ACTION_NEEDED",
            subStage: "PROVIDER_REVIEW",
          },
          {
            contactPhone: "208-555-0102",
            email: "info@example.com",
            openInfoRequest: {
              id: "info-request-1",
              body: "Please provide medication details.",
              createdAt: new Date("2026-06-12T00:00:00.000Z"),
              canReply: true,
              canEdit: false,
            },
            providerApplicationId: "provider-app-info",
            providerId: "provider-info",
            providerLocation: {
              acceptedGenders: ["MALE"],
              acceptsRiders: true,
              acceptsSexOffenders: false,
              acceptsViolentCriminals: false,
              addressUsedForPPInvestigation: false,
              city: "Boise",
              district: "District 1",
              faithBased: true,
              housingType: null,
              id: "provider-info-location",
              populationsServed: null,
              providerId: "provider-info",
              state: "ID",
              streetAddress: "2 Main St",
              zip: "83702",
            },
            providerName: "Info Provider",
            stage: "APPLICATION",
            status: "WAITING",
            subStage: "INFO_NEEDED",
          },
          {
            contactPhone: "208-555-0103",
            email: "declined@example.com",
            openInfoRequest: null,
            providerApplicationId: "provider-app-declined",
            providerId: "provider-declined",
            providerLocation: {
              acceptedGenders: ["MALE"],
              acceptsRiders: true,
              acceptsSexOffenders: false,
              acceptsViolentCriminals: false,
              addressUsedForPPInvestigation: false,
              city: "Boise",
              district: "District 1",
              faithBased: true,
              housingType: null,
              id: "provider-declined-location",
              populationsServed: null,
              providerId: "provider-declined",
              state: "ID",
              streetAddress: "3 Main St",
              zip: "83702",
            },
            providerName: "Declined Provider",
            stage: "CLOSED",
            status: "DONE",
            subStage: "DECLINED",
          },
        ],
      },
      isError: false,
      isLoading: false,
    });

    const { rerender } = render(
      <StaffPreviewModal isOpen onClose={vi.fn()} onDuplicated={vi.fn()} />,
    );

    await act(async () => {
      await user.click(screen.getByRole("button", { name: /^Providers\b/ }));
    });
    rerender(
      <StaffPreviewModal isOpen onClose={vi.fn()} onDuplicated={vi.fn()} />,
    );

    expect(screen.getByText("Providers (3)")).toBeInTheDocument();
    expect(screen.getByText("Pending Provider")).toBeInTheDocument();
    expect(screen.getByText("Info Provider")).toBeInTheDocument();
    expect(screen.getByText("Declined Provider")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(screen.getByText("Info Needed")).toBeInTheDocument();
    expect(screen.getByText("Declined")).toBeInTheDocument();
    expect(
      screen.getByText("Please provide medication details."),
    ).toBeInTheDocument();
  });

  test("Provide Info opens that provider's thread in reply mode", async () => {
    const user = userEvent.setup();
    const providerMessage = "Please provide medication details.";
    testDoubles.currentApplication = {
      eligibleProviders: [],
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
    };
    testDoubles.useStaffApplicationProviders.mockReturnValue({
      data: {
        providers: [
          {
            contactPhone: "208-555-0102",
            email: "info@example.com",
            openInfoRequest: {
              id: "info-request-1",
              body: providerMessage,
              createdAt: new Date("2026-06-12T00:00:00.000Z"),
              canReply: true,
              canEdit: false,
            },
            providerApplicationId: "provider-app-info",
            providerId: "provider-info",
            providerLocation: {
              acceptedGenders: ["MALE"],
              acceptsRiders: true,
              acceptsSexOffenders: false,
              acceptsViolentCriminals: false,
              addressUsedForPPInvestigation: false,
              city: "Boise",
              district: "District 1",
              faithBased: true,
              housingType: null,
              id: "provider-info-location",
              populationsServed: null,
              providerId: "provider-info",
              state: "ID",
              streetAddress: "2 Main St",
              zip: "83702",
            },
            providerName: "Info Provider",
            stage: "APPLICATION",
            status: "WAITING",
            subStage: "INFO_NEEDED",
          },
        ],
      },
      isError: false,
      isLoading: false,
    });

    const { rerender } = render(
      <StaffPreviewModal isOpen onClose={vi.fn()} onDuplicated={vi.fn()} />,
    );

    await act(async () => {
      await user.click(screen.getByRole("button", { name: /^Providers\b/ }));
    });
    rerender(
      <StaffPreviewModal isOpen onClose={vi.fn()} onDuplicated={vi.fn()} />,
    );

    expect(screen.getAllByText(providerMessage).length).toBeGreaterThan(0);
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "Provide Info" }));
    });

    // Straight to that provider's thread, replying to the request.
    expect(testDoubles.setActiveTab).toHaveBeenLastCalledWith("messages");
    expect(messagesState.composerIntent).toBe("replyInfoRequest");
    expect(messagesState.messagesProviderApplicationId).toBe(
      "provider-app-info",
    );
    expect(testDoubles.postStaffInfoReply).not.toHaveBeenCalled();
  });

  const responseActions = () =>
    screen.getByRole("group", { name: "Application response" });

  // Sub-stage copy like "Declined" renders in both the sidebar stage tracker
  // and the response badge, so badge assertions skip the sidebar.
  const outsideSidebar = (text: string) => {
    const sidebar = screen.getByRole("complementary");
    return screen.getAllByText(text).filter((el) => !sidebar.contains(el));
  };

  test("shows provider response actions in application details", () => {
    testDoubles.currentApplication = {
      id: "application-1",
      eligibleProviders: [],
      providerApplicationId: "provider-application-1",
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
      stage: "APPLICATION",
      subStage: "PROVIDER_REVIEW",
    };

    renderProviderPreviewModal();

    expect(screen.getByText("Application details")).toBeInTheDocument();
    expect(
      within(responseActions()).getByRole("button", {
        name: "Conditionally Approve",
      }),
    ).toBeEnabled();
    expect(
      within(responseActions()).getByRole("button", { name: "Request Info" }),
    ).toBeEnabled();
    expect(
      within(responseActions()).getByRole("button", { name: "Decline" }),
    ).toBeEnabled();
    expect(
      screen.queryByRole("button", { name: "Submit response" }),
    ).not.toBeInTheDocument();
  });

  test("submits conditionally approve response after confirmation", async () => {
    const user = userEvent.setup();
    testDoubles.currentApplication = {
      id: "application-1",
      eligibleProviders: [],
      providerApplicationId: "provider-application-1",
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
      stage: "APPLICATION",
      subStage: "PROVIDER_REVIEW",
    };

    renderProviderPreviewModal();

    await act(async () => {
      await user.click(
        within(responseActions()).getByRole("button", {
          name: "Conditionally Approve",
        }),
      );
    });

    expect(
      screen.getByText("Conditionally Approve application?"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "The Application will be marked as Conditionally Approved. You can update this decision later if needed.",
      ),
    ).toBeInTheDocument();
    expect(testDoubles.submitProviderResponse).not.toHaveBeenCalled();

    const approveButtons = screen.getAllByRole("button", {
      name: "Conditionally Approve",
    });
    expect(approveButtons).toHaveLength(2);
    await act(async () => {
      await user.click(approveButtons[1]);
    });

    expect(testDoubles.submitProviderResponse).toHaveBeenCalledWith(
      {
        applicationId: "application-1",
        response: "CONDITIONALLY_APPROVE",
      },
      { onSuccess: expect.any(Function) },
    );
  });

  test("submits nothing when going back from the approval confirmation", async () => {
    const user = userEvent.setup();
    testDoubles.currentApplication = {
      id: "application-1",
      eligibleProviders: [],
      providerApplicationId: "provider-application-1",
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
      stage: "APPLICATION",
      subStage: "PROVIDER_REVIEW",
    };

    renderProviderPreviewModal();

    await act(async () => {
      await user.click(
        within(responseActions()).getByRole("button", {
          name: "Conditionally Approve",
        }),
      );
    });
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "Go back" }));
    });

    expect(
      screen.queryByText("Conditionally Approve application?"),
    ).not.toBeInTheDocument();
    expect(testDoubles.submitProviderResponse).not.toHaveBeenCalled();
  });

  test("Request Info opens Messages with an empty, focused composer", async () => {
    const user = userEvent.setup();
    testDoubles.currentApplication = {
      id: "application-1",
      eligibleProviders: [],
      provider: { name: "Acme Housing Partners" },
      providerApplicationId: "provider-application-1",
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
      stage: "APPLICATION",
      subStage: "PROVIDER_REVIEW",
    };
    const view = renderProviderPreviewModal();

    await act(async () => {
      await user.click(
        within(responseActions()).getByRole("button", { name: "Request Info" }),
      );
    });
    rerenderProviderPreviewModal(view);

    expect(testDoubles.setActiveTab).toHaveBeenCalledWith("messages");
    const composer = screen.getByRole("textbox", { name: "Message" });
    expect(composer).toHaveValue("");
    expect(composer).toHaveFocus();
    expect(
      screen.getByText("You're requesting more information"),
    ).toBeInTheDocument();
    // Blocked while empty: a request needs text.
    expect(screen.getByRole("button", { name: "Request Info" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
  });

  test("Request Info sends the request as an Info Needed response", async () => {
    const user = userEvent.setup();
    testDoubles.currentApplication = {
      id: "application-1",
      eligibleProviders: [],
      provider: { name: "Acme Housing Partners" },
      providerApplicationId: "provider-application-1",
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
      stage: "APPLICATION",
      subStage: "PROVIDER_REVIEW",
    };
    testDoubles.submitProviderResponse.mockImplementation(
      (_input, options: { onSuccess: () => void }) => options.onSuccess(),
    );
    testDoubles.activeTab = "messages";
    messagesState.set("requestInfo");
    renderProviderPreviewModal();

    await act(async () => {
      await user.type(
        screen.getByRole("textbox", { name: "Message" }),
        "Please share the medication list.",
      );
      await user.click(screen.getByRole("button", { name: "Request Info" }));
    });

    expect(testDoubles.submitProviderResponse).toHaveBeenCalledWith(
      {
        applicationId: "application-1",
        message: "Please share the medication list.",
        response: "INFO_NEEDED",
      },
      { onSuccess: expect.any(Function), onError: expect.any(Function) },
    );
    expect(testDoubles.postProviderMessage).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalled();
    expect(messagesState.composerIntent).toBe("none");
  });

  test("Cancel leaves info-request mode without changing the application", async () => {
    const user = userEvent.setup();
    testDoubles.activeTab = "messages";
    messagesState.set("requestInfo");
    renderProviderPreviewModal();

    await act(async () => {
      await user.click(screen.getByRole("button", { name: "Cancel" }));
    });

    expect(messagesState.composerIntent).toBe("none");
    expect(testDoubles.submitProviderResponse).not.toHaveBeenCalled();
  });

  test("Decline opens Messages in decline mode with the starter text", async () => {
    const user = userEvent.setup();
    testDoubles.currentApplication = {
      id: "application-1",
      eligibleProviders: [],
      provider: { name: "Acme Housing Partners" },
      providerApplicationId: "provider-application-1",
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
      stage: "APPLICATION",
      subStage: "PROVIDER_REVIEW",
    };
    const view = renderProviderPreviewModal();

    await act(async () => {
      await user.click(
        within(responseActions()).getByRole("button", { name: "Decline" }),
      );
    });
    rerenderProviderPreviewModal(view);

    expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue(
      DECLINE_STARTER,
    );
    expect(
      screen.getByText("You're declining this application"),
    ).toBeInTheDocument();
    // The starter sentence alone is not a reason.
    expect(
      screen.getByRole("button", { name: "Decline & send" }),
    ).toBeDisabled();
    expect(testDoubles.submitProviderResponse).not.toHaveBeenCalled();
  });

  test("Decline & send declines and saves the reason together", async () => {
    const user = userEvent.setup();
    testDoubles.currentApplication = {
      id: "application-1",
      eligibleProviders: [],
      provider: { name: "Acme Housing Partners" },
      providerApplicationId: "provider-application-1",
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
      stage: "APPLICATION",
      subStage: "PROVIDER_REVIEW",
    };
    testDoubles.activeTab = "messages";
    messagesState.set("decline");
    renderProviderPreviewModal();

    await act(async () => {
      await user.type(
        screen.getByRole("textbox", { name: "Message" }),
        " we have no beds.",
      );
      await user.click(screen.getByRole("button", { name: "Decline & send" }));
    });

    expect(testDoubles.submitProviderResponse).toHaveBeenCalledWith(
      {
        applicationId: "application-1",
        message: `${DECLINE_STARTER} we have no beds.`,
        response: "DECLINE",
      },
      { onSuccess: expect.any(Function), onError: expect.any(Function) },
    );
    expect(testDoubles.postProviderMessage).not.toHaveBeenCalled();
  });

  test("Cancel leaves decline mode without sending anything", async () => {
    const user = userEvent.setup();
    testDoubles.currentApplication = {
      id: "application-1",
      eligibleProviders: [],
      provider: { name: "Acme Housing Partners" },
      providerApplicationId: "provider-application-1",
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
      stage: "APPLICATION",
      subStage: "PROVIDER_REVIEW",
    };
    testDoubles.activeTab = "messages";
    messagesState.set("decline");
    const view = renderProviderPreviewModal();

    await act(async () => {
      await user.click(screen.getByRole("button", { name: "Cancel" }));
    });
    rerenderProviderPreviewModal(view);

    expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue("");
    expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
    expect(
      screen.queryByText("You're declining this application"),
    ).not.toBeInTheDocument();
    expect(testDoubles.submitProviderResponse).not.toHaveBeenCalled();
  });

  test("shows submitted conditionally approved state", () => {
    testDoubles.currentApplication = {
      id: "application-1",
      eligibleProviders: [],
      providerApplicationId: "provider-application-1",
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
      stage: "APPLICATION",
      subStage: "CONDITIONALLY_APPROVED",
      updatedAt: new Date("2026-06-12T00:00:00.000Z"),
    };

    renderProviderPreviewModal();

    expect(screen.getAllByText("Conditionally Approved")).toHaveLength(2);
    expect(
      screen.getByRole("button", {
        name: "Revoke conditional approval",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Edit request" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("group", { name: "Application response" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Request Info" }),
    ).not.toBeInTheDocument();
  });

  test("shows submitted request info state", () => {
    const message = "Please provide medication details.";
    testDoubles.currentApplication = {
      id: "application-1",
      eligibleProviders: [],
      providerApplicationId: "provider-application-1",
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
      stage: "APPLICATION",
      subStage: "INFO_NEEDED",
      updatedAt: new Date("2026-06-12T00:00:00.000Z"),
    };
    testDoubles.currentApplication = {
      ...testDoubles.currentApplication,
      openInfoRequest: {
        id: "info-request-1",
        body: message,
        createdAt: new Date("2026-06-12T00:00:00.000Z"),
        canEdit: true,
        canReply: false,
      },
    };

    renderProviderPreviewModal();

    expect(screen.getByText("Info Requested")).toBeInTheDocument();
    // In the submitted-response summary; the thread itself lives in Messages.
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Edit request" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("group", { name: "Application response" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Send info request" }),
    ).not.toBeInTheDocument();
  });

  describe("editing a submitted info request", () => {
    const message = "Please provide medication details.";

    const renderSubmittedInfoRequest = () => {
      testDoubles.currentApplication = {
        id: "application-1",
        eligibleProviders: [],
        providerApplicationId: "provider-application-1",
        sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
        stage: "APPLICATION",
        subStage: "INFO_NEEDED",
        updatedAt: new Date("2026-06-12T00:00:00.000Z"),
      };
      testDoubles.currentApplication = {
        ...testDoubles.currentApplication,
        openInfoRequest: {
          id: "info-request-1",
          body: message,
          createdAt: new Date("2026-06-12T00:00:00.000Z"),
          canEdit: true,
          canReply: false,
        },
      };

      return renderProviderPreviewModal();
    };

    test("swaps Request Info for an Edit that opens Messages in edit mode", async () => {
      const user = userEvent.setup();
      renderSubmittedInfoRequest();

      await act(async () => {
        await user.click(screen.getByRole("button", { name: "Edit request" }));
      });

      expect(
        within(responseActions()).queryByRole("button", {
          name: "Request Info",
        }),
      ).not.toBeInTheDocument();
      await act(async () => {
        await user.click(
          within(responseActions()).getByRole("button", {
            name: "Edit info request",
          }),
        );
      });

      expect(testDoubles.setActiveTab).toHaveBeenLastCalledWith("messages");
      expect(messagesState.composerIntent).toBe("editInfoRequest");
      // Changing to another response stays possible.
      expect(
        within(responseActions()).getByRole("button", { name: "Decline" }),
      ).toBeEnabled();
    });
  });

  test("shows submitted decline state", () => {
    testDoubles.currentApplication = {
      id: "application-1",
      eligibleProviders: [],
      providerApplicationId: "provider-application-1",
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
      stage: "CLOSED",
      subStage: "DECLINED",
      updatedAt: new Date("2026-06-12T00:00:00.000Z"),
    };

    renderProviderPreviewModal();

    expect(outsideSidebar("Declined")).toHaveLength(1);
    expect(
      screen.queryByText(
        "The client no longer needs housing and/or has other plans",
      ),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Edit request" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("group", { name: "Application response" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Request Info" }),
    ).not.toBeInTheDocument();
  });

  test("shows revoke button instead of edit button when conditionally approved", () => {
    testDoubles.currentApplication = {
      id: "application-1",
      eligibleProviders: [],
      providerApplicationId: "provider-application-1",
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
      stage: "APPLICATION",
      subStage: "CONDITIONALLY_APPROVED",
      updatedAt: new Date("2026-06-12T00:00:00.000Z"),
    };

    renderProviderPreviewModal();

    expect(
      screen.getByRole("button", {
        name: "Revoke conditional approval",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Edit request" }),
    ).not.toBeInTheDocument();
  });

  test("shows edit button instead of revoke button when info needed", () => {
    testDoubles.currentApplication = {
      id: "application-1",
      eligibleProviders: [],
      providerApplicationId: "provider-application-1",
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
      stage: "APPLICATION",
      subStage: "INFO_NEEDED",
      updatedAt: new Date("2026-06-12T00:00:00.000Z"),
    };
    testDoubles.currentApplication = {
      ...testDoubles.currentApplication,
      openInfoRequest: {
        id: "info-request-1",
        body: "Need medication docs",
        createdAt: new Date("2026-06-12T00:00:00.000Z"),
        canEdit: true,
        canReply: false,
      },
    };

    renderProviderPreviewModal();

    expect(
      screen.getByRole("button", { name: "Edit request" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: "Revoke conditional approval",
      }),
    ).not.toBeInTheDocument();
  });

  // Only the selected home plan's revoke closes the case (isHomePlanRevoke).
  test.each([
    { stage: "APPLICATION", subStage: "CONDITIONALLY_APPROVED", closes: false },
    { stage: "APPROVALS", subStage: "SELECTED", closes: true },
  ])(
    "Revoke as $subStage opens revoke mode; warns the case closes: $closes",
    async ({ stage, subStage, closes }) => {
      const user = userEvent.setup();
      testDoubles.currentApplication = {
        id: "application-1",
        eligibleProviders: [],
        provider: { name: "Acme Housing Partners" },
        providerApplicationId: "provider-application-1",
        sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
        stage,
        subStage,
        updatedAt: new Date("2026-06-12T00:00:00.000Z"),
      };
      const view = renderProviderPreviewModal();

      await act(async () => {
        await user.click(
          screen.getByRole("button", { name: "Revoke conditional approval" }),
        );
      });
      rerenderProviderPreviewModal(view);

      expect(screen.getByRole("textbox", { name: "Message" })).toHaveValue(
        REVOKE_STARTER,
      );
      expect(
        screen.getByText("You're revoking your conditional approval"),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Revoke & send" }),
      ).toBeDisabled();
      expect(screen.queryByText(/closes this application/) != null).toBe(
        closes,
      );
    },
  );

  test("Revoke & send revokes with the finished reason", async () => {
    const user = userEvent.setup();
    testDoubles.currentApplication = {
      id: "application-1",
      eligibleProviders: [],
      provider: { name: "Acme Housing Partners" },
      providerApplicationId: "provider-application-1",
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
      stage: "APPLICATION",
      subStage: "CONDITIONALLY_APPROVED",
      updatedAt: new Date("2026-06-12T00:00:00.000Z"),
    };
    testDoubles.activeTab = "messages";
    messagesState.set("revoke");
    renderProviderPreviewModal();

    await act(async () => {
      await user.type(
        screen.getByRole("textbox", { name: "Message" }),
        " the bed is no longer available.",
      );
      await user.click(screen.getByRole("button", { name: "Revoke & send" }));
    });

    expect(testDoubles.submitProviderResponse).toHaveBeenCalledWith(
      {
        applicationId: "application-1",
        message: `${REVOKE_STARTER} the bed is no longer available.`,
        response: "REVOKE_CONDITIONAL_APPROVAL",
      },
      { onSuccess: expect.any(Function), onError: expect.any(Function) },
    );
  });

  describe("after revoking before a home plan is picked", () => {
    beforeEach(() => {
      testDoubles.currentApplication = {
        id: "application-1",
        eligibleProviders: [],
        providerApplicationId: "provider-application-1",
        sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
        stage: "APPLICATION",
        subStage: "CONDITIONAL_APPROVAL_REVOKED",
        updatedAt: new Date("2026-06-12T00:00:00.000Z"),
      };
    });

    test("shows the revoked badge and an Edit response button, without the reason", () => {
      renderProviderPreviewModal();

      expect(outsideSidebar("Approval Canceled")).toHaveLength(1);
      expect(
        screen.getByRole("button", { name: "Edit response" }),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(
          "This case is now closed because you revoked the conditional approval. For any follow-ups, contact the Case Manager directly.",
        ),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("group", { name: "Application response" }),
      ).not.toBeInTheDocument();
    });

    test("Edit response brings back all three responses", async () => {
      const user = userEvent.setup();
      renderProviderPreviewModal();

      await act(async () => {
        await user.click(screen.getByRole("button", { name: "Edit response" }));
      });

      const responses = screen.getByRole("group", {
        name: "Application response",
      });
      for (const name of ["Conditionally Approve", "Request Info", "Decline"]) {
        expect(within(responses).getByRole("button", { name })).toBeEnabled();
      }
    });
  });

  test.each([
    { stage: "APPROVALS", canRevoke: true },
    { stage: "RELEASE", canRevoke: false },
  ])(
    "home plan provider in $stage: revoke shown is $canRevoke, never Edit",
    ({ stage, canRevoke }) => {
      testDoubles.currentApplication = {
        id: "application-1",
        eligibleProviders: [],
        providerApplicationId: "provider-application-1",
        sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
        stage,
        subStage: "SELECTED",
        updatedAt: new Date("2026-06-12T00:00:00.000Z"),
      };

      renderProviderPreviewModal();

      expect(
        screen.queryByRole("button", { name: "Revoke conditional approval" }) !=
          null,
      ).toBe(canRevoke);
      expect(
        screen.queryByRole("button", { name: /^Edit/ }),
      ).not.toBeInTheDocument();
    },
  );

  test("shows the closed footnote and no actions after the home plan provider revokes", () => {
    testDoubles.currentApplication = {
      id: "application-1",
      eligibleProviders: [],
      providerApplicationId: "provider-application-1",
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
      stage: "CLOSED",
      subStage: "CONDITIONAL_APPROVAL_REVOKED",
      updatedAt: new Date("2026-06-12T00:00:00.000Z"),
    };

    renderProviderPreviewModal();

    expect(outsideSidebar("Approval Canceled")).toHaveLength(1);
    expect(
      screen.getByText(
        "This case is now closed because you revoked the conditional approval. For any follow-ups, contact the Case Manager directly.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Revoke conditional approval" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Edit/ }),
    ).not.toBeInTheDocument();
  });

  test("shows application details when provider opens a sent application", async () => {
    const user = userEvent.setup();
    testDoubles.currentApplication = {
      id: "application-1",
      eligibleProviders: [],
      providerApplicationId: "provider-application-1",
      sentToProvidersAt: new Date("2026-06-11T00:00:00.000Z"),
      stage: "APPLICATION",
      subStage: "PROVIDER_REVIEW",
    };

    renderProviderPreviewModal();

    expect(
      screen.getByRole("button", { name: "Application Details" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Application details")).toBeInTheDocument();
    expect(
      within(responseActions()).getByRole("button", {
        name: "Conditionally Approve",
      }),
    ).toBeEnabled();
    expect(
      within(responseActions()).getByRole("button", { name: "Request Info" }),
    ).toBeEnabled();
    expect(
      within(responseActions()).getByRole("button", { name: "Decline" }),
    ).toBeEnabled();

    await act(async () => {
      await user.click(screen.getByRole("button", { name: "Expand all" }));
    });

    const cmPoNameField = screen.getByText("CM/PO Name").closest("div");
    expect(cmPoNameField).not.toBeNull();
    expect(
      within(cmPoNameField as HTMLElement).getByText("Casey Manager"),
    ).toBeInTheDocument();

    const fullNameField = screen.getByText("Full Name").closest("div");
    expect(fullNameField).not.toBeNull();
    expect(
      within(fullNameField as HTMLElement).getByText("John Doe"),
    ).toBeInTheDocument();

    const idocNumberField = screen.getByText("IDOC#").closest("div");
    expect(idocNumberField).not.toBeNull();
    expect(
      within(idocNumberField as HTMLElement).getByText("999999"),
    ).toBeInTheDocument();
  });
});
