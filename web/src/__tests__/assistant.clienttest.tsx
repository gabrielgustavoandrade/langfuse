import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";

import type { ConversationResponse } from "@/src/features/assistant/types";
import { ChatView } from "@/src/features/assistant/page/components/ChatView";
import { ConversationList } from "@/src/features/assistant/page/components/ConversationList";
import { EmptyState } from "@/src/features/assistant/page/components/EmptyState";
import { ChatMessage } from "@/src/features/assistant/page/components/ChatMessage";

describe("Assistant UI", () => {
  describe("EmptyState", () => {
    it("renders empty state message", () => {
      render(<EmptyState />);
      expect(screen.getByText("No conversation selected")).toBeInTheDocument();
      expect(
        screen.getByText(
          "Select a conversation or start a new one to begin chatting.",
        ),
      ).toBeInTheDocument();
    });
  });

  describe("ConversationList", () => {
    const conversations: ConversationResponse[] = [
      {
        id: "conv-1",
        title: "How do I set up tracing?",
        startedAt: "2025-01-15T10:00:00Z",
        projectId: "test-project-id",
        userId: "user-1",
      },
      {
        id: "conv-2",
        title: "Explain prompt management",
        startedAt: "2025-01-14T09:00:00Z",
        projectId: "test-project-id",
        userId: "user-1",
      },
    ];

    it("renders conversation items", () => {
      render(
        <ConversationList
          conversations={conversations}
          activeConversationId={null}
          onSelectConversation={jest.fn()}
          onDeleteConversation={jest.fn()}
          onNewConversation={jest.fn()}
          isLoading={false}
        />,
      );
      expect(screen.getByText("How do I set up tracing?")).toBeInTheDocument();
      expect(screen.getByText("Explain prompt management")).toBeInTheDocument();
    });

    it("shows New Conversation button", () => {
      const onNew = jest.fn();
      render(
        <ConversationList
          conversations={[]}
          activeConversationId={null}
          onSelectConversation={jest.fn()}
          onDeleteConversation={jest.fn()}
          onNewConversation={onNew}
          isLoading={false}
        />,
      );
      const btn = screen.getByText("New Conversation");
      expect(btn).toBeInTheDocument();
      fireEvent.click(btn);
      expect(onNew).toHaveBeenCalledTimes(1);
    });

    it("shows empty state when no conversations", () => {
      render(
        <ConversationList
          conversations={[]}
          activeConversationId={null}
          onSelectConversation={jest.fn()}
          onDeleteConversation={jest.fn()}
          onNewConversation={jest.fn()}
          isLoading={false}
        />,
      );
      expect(screen.getByText("No conversations yet")).toBeInTheDocument();
    });

    it("calls onSelectConversation when item clicked", () => {
      const onSelect = jest.fn();
      render(
        <ConversationList
          conversations={conversations}
          activeConversationId={null}
          onSelectConversation={onSelect}
          onDeleteConversation={jest.fn()}
          onNewConversation={jest.fn()}
          isLoading={false}
        />,
      );
      fireEvent.click(screen.getByText("How do I set up tracing?"));
      expect(onSelect).toHaveBeenCalledWith("conv-1");
    });

    it("calls onDeleteConversation when delete button clicked", () => {
      const onDelete = jest.fn();
      render(
        <ConversationList
          conversations={conversations}
          activeConversationId={null}
          onSelectConversation={jest.fn()}
          onDeleteConversation={onDelete}
          onNewConversation={jest.fn()}
          isLoading={false}
        />,
      );
      const deleteButtons = screen.getAllByRole("button", {
        name: "Delete conversation",
      });
      fireEvent.click(deleteButtons[0]);
      expect(onDelete).toHaveBeenCalledWith("conv-1");
    });
  });

  describe("ChatMessage", () => {
    it("renders user message", () => {
      render(
        <ChatMessage
          message={{
            id: "msg-1",
            conversationId: "conv-1",
            sender: "user",
            content: "Hello assistant",
            timestamp: "2025-01-15T10:00:00Z",
          }}
        />,
      );
      expect(screen.getByText("Hello assistant")).toBeInTheDocument();
    });

    it("renders assistant message", () => {
      render(
        <ChatMessage
          message={{
            id: "msg-2",
            conversationId: "conv-1",
            sender: "assistant",
            content: "Hi, how can I help?",
            timestamp: "2025-01-15T10:01:00Z",
          }}
        />,
      );
      expect(screen.getByText("Hi, how can I help?")).toBeInTheDocument();
    });

    it("displays timestamp", () => {
      render(
        <ChatMessage
          message={{
            id: "msg-1",
            conversationId: "conv-1",
            sender: "user",
            content: "Test",
            timestamp: "2025-01-15T10:30:00Z",
          }}
        />,
      );
      const timeEl = screen.getByRole("time");
      expect(timeEl).toBeInTheDocument();
    });
  });

  describe("ChatView", () => {
    const messages = [
      {
        id: "msg-1",
        conversationId: "conv-1",
        sender: "user",
        content: "What is Langfuse?",
        timestamp: "2025-01-15T10:00:00Z",
      },
      {
        id: "msg-2",
        conversationId: "conv-1",
        sender: "assistant",
        content: "Langfuse is an open-source LLM engineering platform.",
        timestamp: "2025-01-15T10:00:05Z",
      },
    ];

    it("renders messages in order", () => {
      render(
        <ChatView
          messages={messages}
          isLoading={false}
          isSending={false}
          error={null}
          onSendMessage={jest.fn()}
        />,
      );
      expect(screen.getByText("What is Langfuse?")).toBeInTheDocument();
      expect(
        screen.getByText(
          "Langfuse is an open-source LLM engineering platform.",
        ),
      ).toBeInTheDocument();
    });

    it("shows empty message prompt when no messages", () => {
      render(
        <ChatView
          messages={[]}
          isLoading={false}
          isSending={false}
          error={null}
          onSendMessage={jest.fn()}
        />,
      );
      expect(
        screen.getByText("Send a message to start the conversation."),
      ).toBeInTheDocument();
    });

    it("disables send button while sending", () => {
      render(
        <ChatView
          messages={messages}
          isLoading={false}
          isSending={true}
          error={null}
          onSendMessage={jest.fn()}
        />,
      );
      const sendBtn = screen.getByRole("button", { name: "Send message" });
      expect(sendBtn).toBeDisabled();
    });

    it("displays error message", () => {
      render(
        <ChatView
          messages={messages}
          isLoading={false}
          isSending={false}
          error="Something went wrong"
          onSendMessage={jest.fn()}
        />,
      );
      expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    });

    it("shows loading state", () => {
      const { container } = render(
        <ChatView
          messages={[]}
          isLoading={true}
          isSending={false}
          error={null}
          onSendMessage={jest.fn()}
        />,
      );
      expect(container.querySelector(".animate-spin")).toBeInTheDocument();
    });
  });
});
