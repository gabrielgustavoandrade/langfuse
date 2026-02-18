import z from "zod/v4";

// --- Request schemas ---

export const CreateConversationBody = z.object({
  projectId: z.string(),
});
export type CreateConversationBody = z.infer<typeof CreateConversationBody>;

export const ListConversationsQuery = z.object({
  projectId: z.string(),
});
export type ListConversationsQuery = z.infer<typeof ListConversationsQuery>;

export const GetConversationParams = z.object({
  id: z.string(),
});
export type GetConversationParams = z.infer<typeof GetConversationParams>;

export const GetConversationQuery = z.object({
  projectId: z.string(),
});
export type GetConversationQuery = z.infer<typeof GetConversationQuery>;

export const PostMessageBody = z.object({
  projectId: z.string(),
  content: z.string().min(1),
});
export type PostMessageBody = z.infer<typeof PostMessageBody>;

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
