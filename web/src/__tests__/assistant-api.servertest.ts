/** @jest-environment node */

import { prisma } from "@langfuse/shared/src/db";
import {
  listConversations,
  createConversation,
  getConversationWithMessages,
  addMessage,
  deleteConversation,
} from "@/src/features/assistant/server/conversationService";

// Seed IDs matching packages/shared/prisma/seed.ts
const projectId = "7a88fb47-b4e2-43b8-a06c-a5ce950dc53a";
const userId = "user-1";

async function cleanupConversation(conversationId: string) {
  await prisma.message.deleteMany({ where: { conversationId } });
  await prisma.conversation.delete({ where: { id: conversationId } });
}

describe("Assistant conversation service", () => {
  it("should create a conversation and return it", async () => {
    const conversation = await createConversation({ projectId, userId });

    try {
      expect(conversation.id).toBeDefined();
      expect(conversation.projectId).toBe(projectId);
      expect(conversation.userId).toBe(userId);
      expect(conversation.startedAt).toBeInstanceOf(Date);
    } finally {
      await cleanupConversation(conversation.id);
    }
  });

  it("should list conversations for the correct user/project", async () => {
    const c1 = await createConversation({ projectId, userId });
    const c2 = await createConversation({ projectId, userId });

    try {
      const conversations = await listConversations({ projectId, userId });
      const ids = conversations.map((c) => c.id);
      expect(ids).toContain(c1.id);
      expect(ids).toContain(c2.id);
    } finally {
      await cleanupConversation(c1.id);
      await cleanupConversation(c2.id);
    }
  });

  it("should return conversations in descending order by startedAt", async () => {
    const c1 = await createConversation({ projectId, userId });
    // Small delay to ensure different timestamps
    await new Promise((r) => setTimeout(r, 10));
    const c2 = await createConversation({ projectId, userId });

    try {
      const conversations = await listConversations({ projectId, userId });
      const c1Index = conversations.findIndex((c) => c.id === c1.id);
      const c2Index = conversations.findIndex((c) => c.id === c2.id);
      // c2 is newer, should appear first in desc order
      expect(c2Index).toBeLessThan(c1Index);
    } finally {
      await cleanupConversation(c1.id);
      await cleanupConversation(c2.id);
    }
  });

  it("should add messages and retrieve full ordered history", async () => {
    const conversation = await createConversation({ projectId, userId });

    try {
      await addMessage({
        conversationId: conversation.id,
        sender: "user",
        content: "Hello",
      });
      await addMessage({
        conversationId: conversation.id,
        sender: "assistant",
        content: "Hi there!",
      });
      await addMessage({
        conversationId: conversation.id,
        sender: "user",
        content: "How are you?",
      });

      const result = await getConversationWithMessages({
        conversationId: conversation.id,
        projectId,
        userId,
      });

      expect(result).not.toBeNull();
      expect(result!.messages).toHaveLength(3);
      expect(result!.messages[0].sender).toBe("user");
      expect(result!.messages[0].content).toBe("Hello");
      expect(result!.messages[1].sender).toBe("assistant");
      expect(result!.messages[1].content).toBe("Hi there!");
      expect(result!.messages[2].sender).toBe("user");
      expect(result!.messages[2].content).toBe("How are you?");

      // Verify ascending order by timestamp
      for (let i = 1; i < result!.messages.length; i++) {
        expect(result!.messages[i].timestamp.getTime()).toBeGreaterThanOrEqual(
          result!.messages[i - 1].timestamp.getTime(),
        );
      }
    } finally {
      await cleanupConversation(conversation.id);
    }
  });

  it("should not return conversation for a different user", async () => {
    const otherUserId = "user-isolation-test";
    await prisma.user.upsert({
      where: { id: otherUserId },
      update: {},
      create: { id: otherUserId, name: "Other User" },
    });

    const conversation = await createConversation({ projectId, userId });

    try {
      await addMessage({
        conversationId: conversation.id,
        sender: "user",
        content: "Secret message",
      });

      // Other user should not see this conversation
      const result = await getConversationWithMessages({
        conversationId: conversation.id,
        projectId,
        userId: otherUserId,
      });
      expect(result).toBeNull();

      // Other user should not see this in the list
      const otherList = await listConversations({
        projectId,
        userId: otherUserId,
      });
      expect(otherList.find((c) => c.id === conversation.id)).toBeUndefined();
    } finally {
      await cleanupConversation(conversation.id);
    }
  });

  it("should delete a conversation and its messages", async () => {
    const conversation = await createConversation({ projectId, userId });
    await addMessage({
      conversationId: conversation.id,
      sender: "user",
      content: "Test message",
    });

    const deleted = await deleteConversation({
      conversationId: conversation.id,
      projectId,
      userId,
    });
    expect(deleted).toBe(true);

    // Conversation and messages should be gone
    const result = await getConversationWithMessages({
      conversationId: conversation.id,
      projectId,
      userId,
    });
    expect(result).toBeNull();
  });

  it("should not delete conversation belonging to another user", async () => {
    const otherUserId = "user-delete-isolation-test";
    await prisma.user.upsert({
      where: { id: otherUserId },
      update: {},
      create: { id: otherUserId, name: "Other Delete User" },
    });

    const conversation = await createConversation({ projectId, userId });

    try {
      const deleted = await deleteConversation({
        conversationId: conversation.id,
        projectId,
        userId: otherUserId,
      });
      expect(deleted).toBe(false);

      // Original user should still see it
      const result = await getConversationWithMessages({
        conversationId: conversation.id,
        projectId,
        userId,
      });
      expect(result).not.toBeNull();
    } finally {
      await cleanupConversation(conversation.id);
    }
  });
});
