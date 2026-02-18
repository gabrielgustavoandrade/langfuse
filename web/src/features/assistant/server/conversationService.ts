import {
  ChatMessageRole,
  ChatMessageType,
  type ChatMessage,
} from "@langfuse/shared";
import { prisma, type MessageSender } from "@langfuse/shared/src/db";

export function listConversations(params: {
  projectId: string;
  userId: string;
}) {
  return prisma.conversation.findMany({
    where: {
      projectId: params.projectId,
      userId: params.userId,
    },
    orderBy: { startedAt: "desc" },
  });
}

export function createConversation(params: {
  projectId: string;
  userId: string;
}) {
  return prisma.conversation.create({
    data: {
      projectId: params.projectId,
      userId: params.userId,
    },
  });
}

export function getConversationWithMessages(params: {
  conversationId: string;
  projectId: string;
  userId: string;
}) {
  return prisma.conversation.findFirst({
    where: {
      id: params.conversationId,
      projectId: params.projectId,
      userId: params.userId,
    },
    include: {
      messages: {
        orderBy: { timestamp: "asc" },
      },
    },
  });
}

export function addMessage(params: {
  conversationId: string;
  sender: MessageSender;
  content: string;
}) {
  return prisma.message.create({
    data: {
      conversationId: params.conversationId,
      sender: params.sender,
      content: params.content,
    },
  });
}

export async function deleteConversation(params: {
  conversationId: string;
  projectId: string;
  userId: string;
}): Promise<boolean> {
  const conversation = await prisma.conversation.findFirst({
    where: {
      id: params.conversationId,
      projectId: params.projectId,
      userId: params.userId,
    },
  });

  if (!conversation) return false;

  await prisma.conversation.delete({
    where: { id: params.conversationId },
  });

  return true;
}

export async function generateConversationTitle(params: {
  conversationId: string;
  content: string;
  llmConnection: {
    secretKey: string;
    extraHeaders?: string | null;
    baseURL?: string | null;
    config?: Record<string, string> | null;
  };
  modelParams: {
    provider: string;
    adapter: string;
    model: string;
  };
}) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: params.conversationId },
    select: { title: true },
  });

  if (conversation?.title) return;

  try {
    const messages: ChatMessage[] = [
      {
        type: ChatMessageType.System as const,
        role: ChatMessageRole.System as const,
        content:
          "Generate a short title (max 6 words) summarizing the user's message. Reply with ONLY the title, no quotes, no punctuation at the end.",
      },
      {
        type: ChatMessageType.User as const,
        role: ChatMessageRole.User as const,
        content: params.content,
      },
    ];

    const { fetchLLMCompletion } = await import("@langfuse/shared/src/server");
    const title = await fetchLLMCompletion({
      messages,
      modelParams: params.modelParams,
      llmConnection: params.llmConnection,
      streaming: false,
    });

    const trimmed = title.trim().slice(0, 80);

    await prisma.conversation.update({
      where: { id: params.conversationId },
      data: { title: trimmed },
    });
  } catch (err) {
    const { logger } = await import("@langfuse/shared/src/server");
    logger.error("Failed to generate conversation title", err);

    // Fallback: use truncated message content
    const fallback =
      params.content.length > 80
        ? params.content.slice(0, 80) + "..."
        : params.content;

    await prisma.conversation.update({
      where: { id: params.conversationId },
      data: { title: fallback },
    });
  }
}
