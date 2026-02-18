import { useCallback, useEffect, useState } from "react";
import { env } from "@/src/env.mjs";
import type {
  ConversationListResponse,
  ConversationResponse,
} from "@/src/features/assistant/types";

interface UseConversationsParams {
  projectId: string | undefined;
}

interface UseConversationsReturn {
  conversations: ConversationListResponse;
  isLoading: boolean;
  error: string | null;
  createConversation: () => Promise<ConversationResponse | null>;
  deleteConversation: (conversationId: string) => Promise<boolean>;
  refetch: () => Promise<void>;
}

export function useConversations({
  projectId,
}: UseConversationsParams): UseConversationsReturn {
  const [conversations, setConversations] = useState<ConversationListResponse>(
    [],
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const basePath = env.NEXT_PUBLIC_BASE_PATH ?? "";

  const fetchConversations = useCallback(async () => {
    if (!projectId) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `${basePath}/api/conversations?projectId=${encodeURIComponent(projectId)}`,
      );
      if (!res.ok) {
        throw new Error(`Failed to fetch conversations: ${res.status}`);
      }
      const data = (await res.json()) as ConversationListResponse;
      setConversations(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setIsLoading(false);
    }
  }, [projectId, basePath]);

  useEffect(() => {
    void fetchConversations();
  }, [fetchConversations]);

  const createConversation =
    useCallback(async (): Promise<ConversationResponse | null> => {
      if (!projectId) return null;
      try {
        const res = await fetch(`${basePath}/api/conversations`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ projectId }),
        });
        if (!res.ok) {
          throw new Error(`Failed to create conversation: ${res.status}`);
        }
        const conversation = (await res.json()) as ConversationResponse;
        setConversations((prev) => [conversation, ...prev]);
        return conversation;
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unknown error");
        return null;
      }
    }, [projectId, basePath]);

  const deleteConversation = useCallback(
    async (conversationId: string): Promise<boolean> => {
      if (!projectId) return false;
      try {
        const res = await fetch(
          `${basePath}/api/conversations/${encodeURIComponent(conversationId)}?projectId=${encodeURIComponent(projectId)}`,
          { method: "DELETE" },
        );
        if (!res.ok) {
          throw new Error(`Failed to delete conversation: ${res.status}`);
        }
        setConversations((prev) => prev.filter((c) => c.id !== conversationId));
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unknown error");
        return false;
      }
    },
    [projectId, basePath],
  );

  return {
    conversations,
    isLoading,
    error,
    createConversation,
    deleteConversation,
    refetch: fetchConversations,
  };
}
