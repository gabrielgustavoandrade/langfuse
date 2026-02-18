import { useCallback, useEffect, useState } from "react";
import { env } from "@/src/env.mjs";
import type {
  ConversationWithMessagesResponse,
  MessageResponse,
} from "@/src/features/assistant/types";

interface UseConversationMessagesParams {
  conversationId: string | null;
  projectId: string | undefined;
  onMessageSent?: () => void;
}

interface UseConversationMessagesReturn {
  messages: MessageResponse[];
  isLoading: boolean;
  isSending: boolean;
  error: string | null;
  sendMessage: (content: string) => Promise<void>;
}

export function useConversationMessages({
  conversationId,
  projectId,
  onMessageSent,
}: UseConversationMessagesParams): UseConversationMessagesReturn {
  const [messages, setMessages] = useState<MessageResponse[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const basePath = env.NEXT_PUBLIC_BASE_PATH ?? "";

  // Fetch messages when conversationId changes
  useEffect(() => {
    if (!conversationId || !projectId) {
      setMessages([]);
      return;
    }

    // Clear messages immediately to avoid stale state from a previous conversation
    setMessages([]);
    let cancelled = false;

    const fetchMessages = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `${basePath}/api/conversations/${encodeURIComponent(conversationId)}?projectId=${encodeURIComponent(projectId)}`,
        );
        if (!res.ok) {
          throw new Error(`Failed to fetch messages: ${res.status}`);
        }
        const data = (await res.json()) as ConversationWithMessagesResponse;
        if (!cancelled) {
          setMessages(data.messages);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Unknown error");
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void fetchMessages();

    return () => {
      cancelled = true;
    };
  }, [conversationId, projectId, basePath]);

  const sendMessage = useCallback(
    async (content: string) => {
      if (!conversationId || !projectId) return;

      setIsSending(true);
      setError(null);

      // Optimistic: add user message immediately
      const optimisticUserMsg: MessageResponse = {
        id: `temp-${Date.now()}`,
        conversationId,
        sender: "user",
        content,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimisticUserMsg]);

      try {
        const res = await fetch(
          `${basePath}/api/conversations/${encodeURIComponent(conversationId)}/messages`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ projectId, content }),
          },
        );

        if (!res.ok) {
          const errBody = await res.text();
          throw new Error(errBody || `Request failed: ${res.status}`);
        }

        const assistantMsg = (await res.json()) as MessageResponse;
        setMessages((prev) => [...prev, assistantMsg]);
        onMessageSent?.();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unknown error");
      } finally {
        setIsSending(false);
      }
    },
    [conversationId, projectId, basePath, onMessageSent],
  );

  return {
    messages,
    isLoading,
    isSending,
    error,
    sendMessage,
  };
}
