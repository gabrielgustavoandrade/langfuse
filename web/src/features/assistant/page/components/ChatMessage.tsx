import { cn } from "@/src/utils/tailwind";
import { MarkdownView } from "@/src/components/ui/MarkdownViewer";
import type { MessageResponse } from "@/src/features/assistant/types";

interface ChatMessageProps {
  message: MessageResponse;
}

export function ChatMessage({ message }: ChatMessageProps) {
  const isUser = message.sender === "user";
  const timestamp = new Date(message.timestamp);

  return (
    <div
      className={cn("flex w-full", isUser ? "justify-end" : "justify-start")}
    >
      <div
        className={cn(
          "max-w-[80%] rounded-lg px-4 py-2",
          isUser
            ? "bg-primary text-primary-foreground"
            : "bg-muted text-muted-foreground",
        )}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap break-words text-sm">
            {message.content}
          </p>
        ) : (
          <MarkdownView markdown={message.content} />
        )}
        <time
          className={cn(
            "mt-1 block text-xs opacity-60",
            isUser ? "text-right" : "text-left",
          )}
          dateTime={timestamp.toISOString()}
        >
          {timestamp.toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </time>
      </div>
    </div>
  );
}
