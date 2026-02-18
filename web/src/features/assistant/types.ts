import z from "zod/v4";

// --- Response schemas ---

export const MessageResponse = z.object({
  id: z.string(),
  conversationId: z.string(),
  sender: z.enum(["user", "assistant"]),
  content: z.string(),
  timestamp: z.string(),
});
export type MessageResponse = z.infer<typeof MessageResponse>;

export const ConversationResponse = z.object({
  id: z.string(),
  title: z.string().nullable(),
  startedAt: z.string(),
  projectId: z.string(),
  userId: z.string(),
});
export type ConversationResponse = z.infer<typeof ConversationResponse>;

export const ConversationWithMessagesResponse = z.object({
  id: z.string(),
  title: z.string().nullable(),
  startedAt: z.string(),
  projectId: z.string(),
  userId: z.string(),
  messages: z.array(MessageResponse),
});
export type ConversationWithMessagesResponse = z.infer<
  typeof ConversationWithMessagesResponse
>;

export const ConversationListResponse = z.array(ConversationResponse);
export type ConversationListResponse = z.infer<typeof ConversationListResponse>;
