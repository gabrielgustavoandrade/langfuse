import { v4 as uuidv4 } from "uuid";
import { z } from "zod/v4";
import { TRPCError } from "@trpc/server";
import {
  ChatMessageRole,
  ChatMessageType,
  type ChatMessage,
} from "@langfuse/shared";
import { type MessageSender } from "@langfuse/shared/src/db";
import {
  LLMAdapter,
  LangfuseInternalTraceEnvironment,
  logger,
  fetchLLMCompletion,
} from "@langfuse/shared/src/server";
import { throwIfNoProjectAccess } from "@/src/features/rbac/utils/checkProjectAccess";
import {
  createTRPCRouter,
  protectedProjectProcedure,
} from "@/src/server/api/trpc";
import {
  addMessage,
  createConversation,
  deleteConversation,
  generateConversationTitle,
  getConversationWithMessages,
  listConversations,
} from "@/src/features/assistant/server/conversationService";

const serializeConversation = (conversation: {
  id: string;
  title: string | null;
  startedAt: Date;
  projectId: string;
  userId: string;
}) => ({
  id: conversation.id,
  title: conversation.title,
  startedAt: conversation.startedAt.toISOString(),
  projectId: conversation.projectId,
  userId: conversation.userId,
});

const serializeMessage = (message: {
  id: string;
  conversationId: string;
  sender: MessageSender;
  content: string;
  timestamp: Date;
}) => ({
  id: message.id,
  conversationId: message.conversationId,
  sender: message.sender,
  content: message.content,
  timestamp: message.timestamp.toISOString(),
});

const inputConversationSchema = z.object({
  projectId: z.string(),
  conversationId: z.string(),
});

const llmConnection = {
  baseURL: "http://localhost:11434/v1",
  secretKey:
    "79e6f49db3170abf917702e4:26ebcd333d41844bef02:8ba2d634d4cfbd6128aa339253926f47",
};

export const assistantRouter = createTRPCRouter({
  listConversations: protectedProjectProcedure
    .input(
      z.object({
        projectId: z.string(),
      }),
    )
    .query(async ({ input, ctx }) => {
      throwIfNoProjectAccess({
        session: ctx.session,
        projectId: input.projectId,
        scope: "project:read",
      });

      const conversations = await listConversations({
        projectId: input.projectId,
        userId: ctx.session.user.id,
      });

      return conversations.map(serializeConversation);
    }),

  createConversation: protectedProjectProcedure
    .input(
      z.object({
        projectId: z.string(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      throwIfNoProjectAccess({
        session: ctx.session,
        projectId: input.projectId,
        scope: "project:update",
      });

      const conversation = await createConversation({
        projectId: input.projectId,
        userId: ctx.session.user.id,
      });

      return serializeConversation(conversation);
    }),

  getConversation: protectedProjectProcedure
    .input(inputConversationSchema)
    .query(async ({ input, ctx }) => {
      throwIfNoProjectAccess({
        session: ctx.session,
        projectId: input.projectId,
        scope: "project:read",
      });

      const conversation = await getConversationWithMessages({
        conversationId: input.conversationId,
        projectId: input.projectId,
        userId: ctx.session.user.id,
      });

      if (!conversation) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Conversation not found",
        });
      }

      return {
        ...serializeConversation(conversation),
        messages: conversation.messages.map(serializeMessage),
      };
    }),

  deleteConversation: protectedProjectProcedure
    .input(inputConversationSchema)
    .mutation(async ({ input, ctx }) => {
      throwIfNoProjectAccess({
        session: ctx.session,
        projectId: input.projectId,
        scope: "project:update",
      });

      const deleted = await deleteConversation({
        conversationId: input.conversationId,
        projectId: input.projectId,
        userId: ctx.session.user.id,
      });

      if (!deleted) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Conversation not found",
        });
      }

      return { ok: true };
    }),

  sendMessage: protectedProjectProcedure
    .input(
      z.object({
        projectId: z.string(),
        conversationId: z.string(),
        content: z.string().min(1),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      throwIfNoProjectAccess({
        session: ctx.session,
        projectId: input.projectId,
        scope: "project:update",
      });

      try {
        const conversation = await getConversationWithMessages({
          conversationId: input.conversationId,
          projectId: input.projectId,
          userId: ctx.session.user.id,
        });

        if (!conversation) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Conversation not found",
          });
        }

        await addMessage({
          conversationId: input.conversationId,
          sender: "user",
          content: input.content,
        });

        const MAX_CONTEXT_MESSAGES = 50;
        const recentMessages =
          conversation.messages.slice(-MAX_CONTEXT_MESSAGES);

        const chatMessages: ChatMessage[] = [
          ...recentMessages.map((msg) => {
            if (msg.sender === "user") {
              return {
                type: ChatMessageType.User as const,
                role: ChatMessageRole.User as const,
                content: msg.content,
              };
            }
            return {
              type: ChatMessageType.AssistantText as const,
              role: ChatMessageRole.Assistant as const,
              content: msg.content,
            };
          }),
          {
            type: ChatMessageType.User as const,
            role: ChatMessageRole.User as const,
            content: input.content,
          },
        ];

        const traceId = uuidv4();
        const fullResponse = await fetchLLMCompletion({
          messages: chatMessages,
          modelParams: {
            provider: LLMAdapter.OpenAI,
            adapter: LLMAdapter.OpenAI,
            model: "gemma3:1b",
          },
          llmConnection,
          traceSinkParams: {
            targetProjectId: input.projectId,
            traceId,
            traceName: "assistant-chat",
            environment: LangfuseInternalTraceEnvironment.Assistant,
            userId: ctx.session.user.id,
            metadata: { conversationId: input.conversationId },
          },
          streaming: false,
        });

        const assistantMessage = await addMessage({
          conversationId: input.conversationId,
          sender: "assistant",
          content: fullResponse,
        });

        return serializeMessage(assistantMessage);
      } catch (error) {
        if (error instanceof TRPCError) {
          throw error;
        }
        logger.error("Failed to handle assistant chat", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message:
            error instanceof Error
              ? error.message
              : "An unknown error occurred",
        });
      }
    }),

  generateTitle: protectedProjectProcedure
    .input(
      z.object({
        projectId: z.string(),
        conversationId: z.string(),
        content: z.string().min(1),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      throwIfNoProjectAccess({
        session: ctx.session,
        projectId: input.projectId,
        scope: "project:update",
      });

      const conversation = await getConversationWithMessages({
        conversationId: input.conversationId,
        projectId: input.projectId,
        userId: ctx.session.user.id,
      });

      if (!conversation) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Conversation not found",
        });
      }

      await generateConversationTitle({
        conversationId: input.conversationId,
        content: input.content,
        llmConnection,
        modelParams: {
          provider: "openai",
          adapter: "openai",
          model: "gemma3:1b",
        },
      });

      return { ok: true };
    }),
});
