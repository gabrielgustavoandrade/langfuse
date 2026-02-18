import type { NextApiRequest, NextApiResponse } from "next";

import { getServerAuthSession } from "@/src/server/auth";
import { hasProjectAccess } from "@/src/features/rbac/utils/checkProjectAccess";
import {
  listConversations,
  createConversation,
} from "@/src/features/assistant/server/conversationService";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  const session = await getServerAuthSession({ req, res });
  if (!session?.user) {
    return res.status(401).json({ error: "Unauthenticated" });
  }

  if (req.method === "GET") {
    const projectId = req.query.projectId as string | undefined;
    if (!projectId) {
      return res.status(400).json({ error: "projectId query param required" });
    }

    if (!hasProjectAccess({ session, projectId, scope: "project:read" })) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const conversations = await listConversations({
      projectId,
      userId: session.user.id,
    });

    return res.status(200).json(
      conversations.map((c) => ({
        id: c.id,
        title: c.title,
        startedAt: c.startedAt.toISOString(),
        projectId: c.projectId,
        userId: c.userId,
      })),
    );
  }

  if (req.method === "POST") {
    const { projectId } = req.body as { projectId?: string };
    if (!projectId) {
      return res.status(400).json({ error: "projectId required in body" });
    }

    if (!hasProjectAccess({ session, projectId, scope: "project:read" })) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const conversation = await createConversation({
      projectId,
      userId: session.user.id,
    });

    return res.status(201).json({
      id: conversation.id,
      title: conversation.title,
      startedAt: conversation.startedAt.toISOString(),
      projectId: conversation.projectId,
      userId: conversation.userId,
    });
  }

  res.setHeader("Allow", "GET, POST");
  return res.status(405).json({ error: "Method not allowed" });
}
