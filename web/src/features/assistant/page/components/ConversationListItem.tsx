import { type MouseEvent } from "react";
import { Trash2 } from "lucide-react";
import { cn } from "@/src/utils/tailwind";
import { Button } from "@/src/components/ui/button";
import type { ConversationResponse } from "@/src/features/assistant/types";

interface ConversationListItemProps {
  conversation: ConversationResponse;
  isActive: boolean;
  onClick: () => void;
  onDelete: () => void;
}

export function ConversationListItem({
  conversation,
  isActive,
  onClick,
  onDelete,
}: ConversationListItemProps) {
  const date = new Date(conversation.startedAt);

  const handleDelete = (e: MouseEvent) => {
    e.stopPropagation();
    onDelete();
  };

  return (
    <div className="group flex w-full items-center gap-1 overflow-hidden">
      <Button
        variant="ghost"
        onClick={onClick}
        className={cn(
          "h-auto flex-1 flex-col items-start gap-0.5 overflow-hidden whitespace-normal rounded-md px-3 py-2 text-left text-sm hover:bg-muted/50",
          isActive && "bg-muted font-medium hover:bg-muted",
        )}
      >
        <span className="max-w-56 truncate">
          {conversation.title ?? "New conversation"}
        </span>
        <span className="text-xs text-muted-foreground">
          {date.toLocaleDateString([], {
            month: "short",
            day: "numeric",
          })}
          {" - "}
          {date.toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      </Button>
      <Button
        variant="ghost"
        size="icon-xs"
        className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100"
        onClick={handleDelete}
        aria-label="Delete conversation"
      >
        <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
      </Button>
    </div>
  );
}
