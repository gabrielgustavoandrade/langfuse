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
import { api, type RouterOutputs } from "@/src/utils/api";
import { ConversationList } from "./components/ConversationList";
import { ChatView } from "./components/ChatView";
import { EmptyState } from "./components/EmptyState";

type GetConversationInput = {
  projectId: string;
  conversationId: string;
};

type AssistantMessage =
  RouterOutputs["assistant"]["getConversation"]["messages"][number];

export default function AssistantPage() {
  const projectId = useProjectIdFromURL();
  const isMobile = useIsMobile();
  const utils = api.useUtils();
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const conversationsQuery = api.assistant.listConversations.useQuery(
    { projectId: projectId ?? "" },
    { enabled: Boolean(projectId), retry: false },
  );

  const getConversationInput: GetConversationInput | null =
    projectId && activeConversationId
      ? { projectId, conversationId: activeConversationId }
      : null;

  const conversationQuery = api.assistant.getConversation.useQuery(
    getConversationInput ?? { projectId: "", conversationId: "" },
    {
      enabled: Boolean(getConversationInput),
    },
  );

  const createConversationMutation =
    api.assistant.createConversation.useMutation({
      onSuccess: (conversation) => {
        utils.assistant.getConversation.setData(
          {
            projectId: conversation.projectId,
            conversationId: conversation.id,
          },
          {
            ...conversation,
            messages: [],
          },
        );
        void utils.assistant.listConversations.invalidate({
          projectId: conversation.projectId,
        });
      },
    });

  const deleteConversationMutation =
    api.assistant.deleteConversation.useMutation({
      onSuccess: (_data, variables) => {
        void utils.assistant.listConversations.invalidate({
          projectId: variables.projectId,
        });
      },
    });

  const generateTitleMutation = api.assistant.generateTitle.useMutation({
    onSuccess: (_data, variables) => {
      void utils.assistant.listConversations.invalidate({
        projectId: variables.projectId,
      });
    },
  });

  const sendMessageMutation = api.assistant.sendMessage.useMutation({
    onMutate: async (variables) => {
      const input = {
        projectId: variables.projectId,
        conversationId: variables.conversationId,
      };

      await utils.assistant.getConversation.cancel(input);

      const previousConversation =
        utils.assistant.getConversation.getData(input);
      if (!previousConversation) {
        return { input, previousConversation };
      }

      const optimisticUserMessage: AssistantMessage = {
        id: `temp-${Date.now()}`,
        conversationId: variables.conversationId,
        sender: "user",
        content: variables.content,
        timestamp: new Date().toISOString(),
      };

      utils.assistant.getConversation.setData(input, {
        ...previousConversation,
        messages: [...previousConversation.messages, optimisticUserMessage],
      });

      return { input, previousConversation };
    },
    onError: (_error, _variables, context) => {
      if (context?.previousConversation) {
        utils.assistant.getConversation.setData(
          context.input,
          context.previousConversation,
        );
      }
    },
    onSuccess: (assistantMessage, variables, context) => {
      if (context?.input) {
        const currentConversation = utils.assistant.getConversation.getData(
          context.input,
        );

        if (currentConversation) {
          utils.assistant.getConversation.setData(context.input, {
            ...currentConversation,
            messages: [...currentConversation.messages, assistantMessage],
          });
        }

        void utils.assistant.getConversation.invalidate(context.input);
      }

      void utils.assistant.listConversations.invalidate({
        projectId: variables.projectId,
      });
    },
  });

  const conversations = conversationsQuery.data ?? [];
  const messages = conversationQuery.data?.messages ?? [];
  const isLoadingConversations =
    (conversationsQuery.isFetching && conversations.length === 0) ||
    createConversationMutation.isPending;
  const isLoading = conversationQuery.isLoading;
  const isSending = sendMessageMutation.isPending;
  const conversationsError = conversationsQuery.error?.message ?? null;
  const error =
    sendMessageMutation.error?.message ??
    conversationQuery.error?.message ??
    null;

  const handleNewConversation = async () => {
    if (!projectId) return;
    const conv = await createConversationMutation
      .mutateAsync({ projectId })
      .catch(() => null);
    if (conv) {
      setActiveConversationId(conv.id);
      setSidebarOpen(false);
    }
  };

  const handleDeleteConversation = async (conversationId: string) => {
    if (!projectId) return;

    const deleted = await deleteConversationMutation
      .mutateAsync({ projectId, conversationId })
      .then(() => true)
      .catch(() => false);

    if (deleted && activeConversationId === conversationId) {
      setActiveConversationId(null);
    }
  };

  const handleSelectConversation = (id: string) => {
    setActiveConversationId(id);
    setSidebarOpen(false);
  };

  const handleSendMessage = async (content: string) => {
    if (!projectId || !activeConversationId) return;

    const isFirstMessage = messages.length === 0;
    if (isFirstMessage) {
      generateTitleMutation.mutate({
        projectId,
        conversationId: activeConversationId,
        content,
      });
    }

    await sendMessageMutation
      .mutateAsync({
        projectId,
        conversationId: activeConversationId,
        content,
      })
      .catch(() => undefined);
  };

  const conversationList = (
    <ConversationList
      conversations={conversations}
      activeConversationId={activeConversationId}
      onSelectConversation={handleSelectConversation}
      onDeleteConversation={handleDeleteConversation}
      onNewConversation={handleNewConversation}
      isLoading={isLoadingConversations}
      error={conversationsError}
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
