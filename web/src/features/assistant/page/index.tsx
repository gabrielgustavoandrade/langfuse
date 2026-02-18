import { useState } from "react";
import { Menu } from "lucide-react";
import Page from "@/src/components/layouts/page";
import { Button } from "@/src/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/src/components/ui/sheet";
import { useIsMobile } from "@/src/hooks/use-mobile";
import useProjectIdFromURL from "@/src/hooks/useProjectIdFromURL";
import { useConversations } from "./hooks/useConversations";
import { useConversationMessages } from "./hooks/useConversationMessages";
import { useGenerateTitle } from "./hooks/useGenerateTitle";
import { ConversationList } from "./components/ConversationList";
import { ChatView } from "./components/ChatView";
import { EmptyState } from "./components/EmptyState";

export default function AssistantPage() {
  const projectId = useProjectIdFromURL();
  const isMobile = useIsMobile();
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const {
    conversations,
    isLoading: isLoadingConversations,
    createConversation,
    deleteConversation,
    refetch: refetchConversations,
  } = useConversations({ projectId });

  const { messages, isLoading, isSending, error, sendMessage } =
    useConversationMessages({
      conversationId: activeConversationId,
      projectId,
      onMessageSent: refetchConversations,
    });

  const { generateTitle } = useGenerateTitle({
    projectId,
    onTitleGenerated: refetchConversations,
  });

  const handleNewConversation = async () => {
    const conv = await createConversation();
    if (conv) {
      setActiveConversationId(conv.id);
      setSidebarOpen(false);
    }
  };

  const handleDeleteConversation = async (conversationId: string) => {
    const deleted = await deleteConversation(conversationId);
    if (deleted && activeConversationId === conversationId) {
      setActiveConversationId(null);
    }
  };

  const handleSelectConversation = (id: string) => {
    setActiveConversationId(id);
    setSidebarOpen(false);
  };

  const handleSendMessage = async (content: string) => {
    if (!activeConversationId) return;
    const isFirstMessage = messages.length === 0;
    if (isFirstMessage) {
      void generateTitle({
        conversationId: activeConversationId,
        content,
      });
    }
    await sendMessage(content);
  };

  const conversationList = (
    <ConversationList
      conversations={conversations}
      activeConversationId={activeConversationId}
      onSelectConversation={handleSelectConversation}
      onDeleteConversation={handleDeleteConversation}
      onNewConversation={handleNewConversation}
      isLoading={isLoadingConversations}
    />
  );

  return (
    <Page
      scrollable={false}
      withPadding={false}
      headerProps={{
        title: "Assistant",
        help: {
          description: "Chat with an AI assistant within your project context.",
        },
        actionButtonsLeft: isMobile ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="h-4 w-4" />
          </Button>
        ) : undefined,
      }}
    >
      <div className="flex flex-1 overflow-hidden">
        {isMobile ? (
          <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
            <SheetContent side="left" className="w-80 p-0">
              <SheetHeader className="border-b px-4 py-3">
                <SheetTitle>Conversations</SheetTitle>
              </SheetHeader>
              {conversationList}
            </SheetContent>
          </Sheet>
        ) : (
          <div className="w-64 flex-shrink-0 lg:w-80">{conversationList}</div>
        )}
        <div className="flex flex-1 flex-col">
          {activeConversationId ? (
            <ChatView
              messages={messages}
              isLoading={isLoading}
              isSending={isSending}
              error={error}
              onSendMessage={handleSendMessage}
            />
          ) : (
            <EmptyState />
          )}
        </div>
      </div>
    </Page>
  );
}
