import type { NextApiRequest, NextApiResponse } from "next";

import { getServerAuthSession } from "@/src/server/auth";
import { hasProjectAccess } from "@/src/features/rbac/utils/checkProjectAccess";
import {
  getConversationWithMessages,
  deleteConversation,
} from "@/src/features/assistant/server/conversationService";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  const session = await getServerAuthSession({ req, res });
  if (!session?.user) {
    return res.status(401).json({ error: "Unauthenticated" });
  }

  const conversationId = req.query.id as string;
  const projectId = req.query.projectId as string | undefined;

  if (!projectId) {
    return res.status(400).json({ error: "projectId query param required" });
  }

  if (!hasProjectAccess({ session, projectId, scope: "project:read" })) {
    return res.status(403).json({ error: "Forbidden" });
  }

  if (req.method === "GET") {
    const conversation = await getConversationWithMessages({
      conversationId,
      projectId,
      userId: session.user.id,
    });

    if (!conversation) {
      return res.status(404).json({ error: "Conversation not found" });
    }

    return res.status(200).json({
      id: conversation.id,
      title: conversation.title,
      startedAt: conversation.startedAt.toISOString(),
      projectId: conversation.projectId,
      userId: conversation.userId,
      messages: conversation.messages.map((m) => ({
        id: m.id,
        conversationId: m.conversationId,
        sender: m.sender,
        content: m.content,
        timestamp: m.timestamp.toISOString(),
      })),
    });
  }

  if (req.method === "DELETE") {
    const deleted = await deleteConversation({
      conversationId,
      projectId,
      userId: session.user.id,
    });

    if (!deleted) {
      return res.status(404).json({ error: "Conversation not found" });
    }

    return res.status(204).end();
  }

  res.setHeader("Allow", "GET, DELETE");
  return res.status(405).json({ error: "Method not allowed" });
}
