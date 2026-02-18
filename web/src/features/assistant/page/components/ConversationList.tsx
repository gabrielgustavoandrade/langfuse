import { Loader2, Plus } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { ScrollArea } from "@/src/components/ui/scroll-area";
import { ConversationListItem } from "./ConversationListItem";
import type { ConversationListResponse } from "@/src/features/assistant/types";

interface ConversationListProps {
  conversations: ConversationListResponse;
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onNewConversation: () => void;
  isLoading: boolean;
  error: string | null;
}

export function ConversationList({
  conversations,
  activeConversationId,
  onSelectConversation,
  onDeleteConversation,
  onNewConversation,
  isLoading,
  error,
}: ConversationListProps) {
  return (
    <div className="flex h-full flex-col md:border-r">
      <div className="border-b p-3">
        <Button
          onClick={onNewConversation}
          disabled={isLoading}
          className="w-full"
          size="sm"
        >
          <Plus className="mr-2 h-4 w-4" />
          New Conversation
        </Button>
      </div>
      <ScrollArea className="flex-1">
        <div className="flex flex-col gap-1 p-2">
          {isLoading && (
            <div className="flex justify-center py-4">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          )}
          {conversations.length === 0 && !isLoading && (
            <p className="px-3 py-4 text-center text-sm text-muted-foreground">
              No conversations yet
            </p>
          )}
          {error && !isLoading && (
            <p className="px-3 py-2 text-center text-xs text-destructive">
              Failed to load conversations: {error}
            </p>
          )}
          {conversations.map((conv) => (
            <ConversationListItem
              key={conv.id}
              conversation={conv}
              isActive={conv.id === activeConversationId}
              onClick={() => onSelectConversation(conv.id)}
              onDelete={() => onDeleteConversation(conv.id)}
            />
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
