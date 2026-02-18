import type { NextApiRequest, NextApiResponse } from "next";
import { v4 as uuidv4 } from "uuid";

import {
  ChatMessageRole,
  ChatMessageType,
  type ChatMessage,
} from "@langfuse/shared";
import {
  LLMAdapter,
  LangfuseInternalTraceEnvironment,
  logger,
  fetchLLMCompletion,
} from "@langfuse/shared/src/server";

import { getServerAuthSession } from "@/src/server/auth";
import { hasProjectAccess } from "@/src/features/rbac/utils/checkProjectAccess";
import {
  getConversationWithMessages,
  addMessage,
} from "@/src/features/assistant/server/conversationService";
import { PostMessageBody } from "@/src/features/assistant/types";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const session = await getServerAuthSession({ req, res });
    if (!session?.user) {
      return res.status(401).json({ error: "Unauthenticated" });
    }

    const conversationId = req.query.id as string;
    const parsed = PostMessageBody.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.message });
    }

    const { projectId, content } = parsed.data;

    if (!hasProjectAccess({ session, projectId, scope: "project:read" })) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const llmConnection = {
      baseURL: "http://localhost:11434/v1",
      secretKey:
        "79e6f49db3170abf917702e4:26ebcd333d41844bef02:8ba2d634d4cfbd6128aa339253926f47",
    };
    const modelParams = {
      provider: LLMAdapter.OpenAI,
      adapter: LLMAdapter.OpenAI,
      model: "gemma3:1b",
    };

    // 1. Persist user message
    await addMessage({
      conversationId,
      sender: "user",
      content,
    });

    // 2. Load full conversation history
    const conversation = await getConversationWithMessages({
      conversationId,
      projectId,
      userId: session.user.id,
    });

    if (!conversation) {
      return res.status(404).json({ error: "Conversation not found" });
    }

    // 3. Look up project's LLM API key (external provider, e.g. Google AI Studio)
    // const llmApiKey = await prisma.llmApiKeys.findFirst({
    //   where: {
    //     projectId,
    //     provider: "google-ai-studio",
    //   },
    // });
    //
    // if (!llmApiKey) {
    //   return res.status(400).json({
    //     error:
    //       "No Google API key found in project. Please add one in the project settings.",
    //   });
    // }
    //
    // const parsedKey = LLMApiKeySchema.safeParse(llmApiKey);
    // if (!parsedKey.success) {
    //   return res
    //     .status(500)
    //     .json({ error: `Could not parse API key: ${parsedKey.error.message}` });
    // }

    // 4. Build chat messages from conversation history (capped to last N messages)
    const MAX_CONTEXT_MESSAGES = 50;
    const recentMessages = conversation.messages.slice(-MAX_CONTEXT_MESSAGES);

    const chatMessages: ChatMessage[] = recentMessages.map((msg) => {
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
    });

    // 5. Call LLM with tracing (using local Ollama; swap to parsedKey.data for external provider)
    //
    // --- External trace alternative (using Langfuse JS SDK) ---
    // Instead of traceSinkParams (internal), you can use the public SDK to create
    // traces visible in the same project. This uses the standard ingestion API.
    //
    // import Langfuse from "langfuse";
    //
    // const langfuse = new Langfuse({
    //   publicKey: "pk-lf-...",   // project public key
    //   secretKey: "sk-lf-...",   // project secret key
    //   baseUrl: "http://localhost:3000", // or your Langfuse host
    // });
    //
    // const trace = langfuse.trace({
    //   name: "assistant-chat",
    //   userId: session.user.id,
    //   input: content,              // user message
    //   metadata: { conversationId },
    // });
    //
    // const generation = trace.generation({
    //   name: "llm-call",
    //   model: "gemma3:1b",
    //   input: chatMessages,
    // });
    //
    // const fullResponse = await fetchLLMCompletion({ ... , streaming: false });
    //
    // generation.end({ output: fullResponse });
    // trace.update({ output: fullResponse });
    // await langfuse.flushAsync();
    // --- End external trace alternative ---

    const traceId = uuidv4();
    const fullResponse = await fetchLLMCompletion({
      messages: chatMessages,
      modelParams,
      llmConnection,
      // External provider alternative:
      // modelParams: {
      //   provider: "google-ai-studio",
      //   adapter: parsedKey.data.adapter,
      //   model: "gemini-2.5-flash",
      // },
      // llmConnection: parsedKey.data,
      traceSinkParams: {
        targetProjectId: projectId,
        traceId,
        traceName: "assistant-chat",
        environment: LangfuseInternalTraceEnvironment.Assistant,
        userId: session.user.id,
        metadata: { conversationId },
      },
      streaming: false,
    });

    // 6. Persist assistant reply
    const assistantMessage = await addMessage({
      conversationId,
      sender: "assistant",
      content: fullResponse,
    });

    return res.status(200).json({
      id: assistantMessage.id,
      conversationId: assistantMessage.conversationId,
      sender: assistantMessage.sender,
      content: assistantMessage.content,
      timestamp: assistantMessage.timestamp.toISOString(),
    });
  } catch (err) {
    logger.error("Failed to handle assistant chat", err);
    return res.status(500).json({
      error: err instanceof Error ? err.message : "An unknown error occurred",
    });
  }
}
