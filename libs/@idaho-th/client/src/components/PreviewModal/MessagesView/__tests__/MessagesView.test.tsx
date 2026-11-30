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

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { ThreadMessage } from "../../../../interfaces/common";
import { MessageBubble } from "../MessageBubble";
import { MessageComposer } from "../MessageComposer";

const baseMessage: ThreadMessage = {
  id: "m-1",
  senderType: "PROVIDER",
  body: "Please send the medication list",
  createdAt: new Date("2026-01-01T12:00:00Z"),
  editedAt: null,
  readAt: new Date("2026-01-01T13:00:00Z"),
  canEdit: false,
  isOwn: false,
  tag: null,
  infoRequest: null,
};

const reply: ThreadMessage = {
  ...baseMessage,
  id: "m-reply",
  senderType: "STAFF",
  body: "List attached",
};

const infoRequestMessage = (
  infoRequest: Partial<NonNullable<ThreadMessage["infoRequest"]>>,
): ThreadMessage => ({
  ...baseMessage,
  tag: "INFO_REQUEST",
  infoRequest: {
    isOpen: true,
    canReply: false,
    canEdit: false,
    reply: null,
    ...infoRequest,
  },
});

const renderBubble = (message: ThreadMessage) =>
  render(
    <MessageBubble
      message={message}
      senderName="Provider"
      showSenderName
      isMine={false}
      replySenderName="Case Manager"
      isReplyMine
      onReply={vi.fn()}
      onEdit={vi.fn()}
    />,
  );

describe("MessageBubble", () => {
  it("shows a reply expanded and lets the reader collapse it", async () => {
    renderBubble(infoRequestMessage({ isOpen: false, reply }));

    expect(screen.getByText(/List attached/)).toBeInTheDocument();
    const toggle = screen.getByRole("button", { name: /1 reply/ });
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    await userEvent.click(toggle);

    expect(screen.queryByText(/List attached/)).not.toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("labels a decline reason with a Declined chip", () => {
    renderBubble({ ...baseMessage, tag: "DECLINE_REASON" });

    expect(screen.getByText("Declined")).toBeInTheDocument();
  });
});

describe("MessageComposer", () => {
  it("explains an info request in the banner", () => {
    render(
      <MessageComposer
        intent="requestInfo"
        isSending={false}
        placeholder="Write a message"
        onSend={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    expect(
      screen.getByText("You're requesting more information"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Your message will be sent to the case manager as an info request.",
      ),
    ).toBeInTheDocument();
  });

  const typeAndSend = async (
    onSend: (body: string, onSent: () => void) => void,
  ) => {
    const user = userEvent.setup();
    render(
      <MessageComposer
        intent="none"
        isSending={false}
        placeholder="Write a message"
        onSend={onSend}
        onCancel={vi.fn()}
      />,
    );
    const textbox = screen.getByRole("textbox", { name: "Message" });
    await user.type(textbox, "Is a bed open?");
    await user.click(screen.getByRole("button", { name: "Send" }));
    return textbox;
  };

  it("keeps the draft when the send fails", async () => {
    // A failed send never calls `onSent`, so the text must stay for a retry.
    const onSend = vi.fn();

    const textbox = await typeAndSend(onSend);

    expect(onSend).toHaveBeenCalledWith("Is a bed open?", expect.any(Function));
    expect(textbox).toHaveValue("Is a bed open?");
  });

  it("clears the draft once the send succeeds", async () => {
    const textbox = await typeAndSend((_body, onSent) => onSent());

    expect(textbox).toHaveValue("");
  });
});

describe("MessageBubble late reply", () => {
  it("expands a reply that arrives after the bubble mounted", () => {
    const view = renderBubble(infoRequestMessage({ canReply: true }));

    view.rerender(
      <MessageBubble
        message={infoRequestMessage({ isOpen: false, reply })}
        senderName="Provider"
        showSenderName
        isMine={false}
        replySenderName="Case Manager"
        isReplyMine
        onReply={vi.fn()}
        onEdit={vi.fn()}
      />,
    );

    expect(screen.getByText(/List attached/)).toBeInTheDocument();
  });
});
