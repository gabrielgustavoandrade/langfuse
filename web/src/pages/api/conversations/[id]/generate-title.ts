import type { NextApiRequest, NextApiResponse } from "next";

import { LLMAdapter } from "@langfuse/shared/src/server";

import { getServerAuthSession } from "@/src/server/auth";
import { hasProjectAccess } from "@/src/features/rbac/utils/checkProjectAccess";
import { generateConversationTitle } from "@/src/features/assistant/server/conversationService";
import { PostMessageBody } from "@/src/features/assistant/types";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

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

  await generateConversationTitle({
    conversationId,
    content,
    llmConnection: {
      baseURL: "http://localhost:11434/v1",
      secretKey:
        "79e6f49db3170abf917702e4:26ebcd333d41844bef02:8ba2d634d4cfbd6128aa339253926f47",
    },
    modelParams: {
      provider: LLMAdapter.OpenAI,
      adapter: LLMAdapter.OpenAI,
      model: "gemma3:1b",
    },
  });

  return res.status(200).json({ ok: true });
}
