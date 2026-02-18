import { MessageCircle } from "lucide-react";

export function EmptyState() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-muted-foreground">
      <MessageCircle className="h-12 w-12" />
      <div className="text-center">
        <p className="text-lg font-medium">No conversation selected</p>
        <p className="text-sm">
          Select a conversation or start a new one to begin chatting.
        </p>
      </div>
    </div>
  );
}
