import { useCallback } from "react";
import { env } from "@/src/env.mjs";

interface UseGenerateTitleParams {
  projectId: string | undefined;
  onTitleGenerated?: () => void;
}

export function useGenerateTitle({
  projectId,
  onTitleGenerated,
}: UseGenerateTitleParams) {
  const basePath = env.NEXT_PUBLIC_BASE_PATH ?? "";

  const generateTitle = useCallback(
    async (params: { conversationId: string; content: string }) => {
      if (!projectId) return;

      try {
        const res = await fetch(
          `${basePath}/api/conversations/${encodeURIComponent(params.conversationId)}/generate-title`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ projectId, content: params.content }),
          },
        );

        if (res.ok) {
          onTitleGenerated?.();
        }
      } catch {
        // Title generation is best-effort, don't propagate errors
      }
    },
    [projectId, basePath, onTitleGenerated],
  );

  return { generateTitle };
}
