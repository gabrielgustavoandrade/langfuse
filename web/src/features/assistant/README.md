# Assistant Feature

A built-in chat interface within Langfuse projects that lets users converse with an LLM. Each conversation is persisted, scoped to a project + user, and automatically traced in Langfuse for observability.

## Database

### Schema

Two new tables were added via Prisma.

**`conversations`**
| Column | Type | Description |
|---|---|---|
| `id` | TEXT (PK) | cuid |
| `title` | TEXT (nullable) | LLM-generated from first message, falls back to truncation (80 chars) |
| `started_at` | TIMESTAMP | Defaults to `now()` |
| `user_id` | TEXT (FK -> users) | Owner of the conversation |
| `project_id` | TEXT (FK -> projects) | Scoped to a project |

**`messages`**
| Column | Type | Description |
|---|---|---|
| `id` | TEXT (PK) | cuid |
| `conversation_id` | TEXT (FK -> conversations) | Parent conversation |
| `sender` | TEXT | `"user"` or `"assistant"` |
| `content` | TEXT | Message body |
| `timestamp` | TIMESTAMP | Defaults to `now()` |

### Running Migrations

The migration file lives at `packages/shared/prisma/migrations/20260214162013_add_conversations/migration.sql`.

From the repo root (turbo delegates to the `packages/shared` workspace):

```sh
pnpm run db:migrate
```

To fully reset the database and re-seed (destroys all data):

```sh
cd packages/shared
pnpm run db:reset
```

## Running & Accessing the Assistant Page

### First-Time Setup

The fastest way to get everything running from scratch:

```sh
cp .env.dev.example .env
pnpm i
pnpm run infra:dev:up
pnpm run db:migrate
pnpm run db:seed
```

Or use the all-in-one command (installs deps, resets Docker + DBs, seeds, starts dev):

```sh
pnpm run dx
```

### LLM Backend

The assistant currently uses a local [Ollama](https://ollama.com) instance as the LLM backend:

```sh
ollama pull gemma3:1b
ollama serve
```

The LLM connection and model are configured in `web/src/server/api/routers/assistant.ts`.

### Start the Dev Server

```sh
pnpm run dev
```

`pnpm run dev` starts both the Next.js web server and the background worker. The web server serves the UI and tRPC endpoint (`/api/trpc`), while the worker processes assistant LLM traces so they appear in the tracing dashboard.

### Access

Navigate to:

```txt
http://localhost:3000/project/<PROJECT_ID>/assistant
```

With seed data, use:

```txt
http://localhost:3000/project/7a88fb47-b4e2-43b8-a06c-a5ce950dc53a/assistant
```

Login: `demo@langfuse.com` / `password`

## tRPC Procedures

The assistant now uses tRPC procedures under the `assistant` router (`web/src/server/api/routers/assistant.ts`), exposed via `/api/trpc`.

All procedures:

- require a valid session
- require project membership (`protectedProjectProcedure`)
- enforce `project:read` RBAC scope via `throwIfNoProjectAccess`

### Procedures

| Procedure | Type | Input |
|---|---|---|
| `assistant.listConversations` | query | `{ projectId: string }` |
| `assistant.createConversation` | mutation | `{ projectId: string }` |
| `assistant.getConversation` | query | `{ projectId: string, conversationId: string }` |
| `assistant.deleteConversation` | mutation | `{ projectId: string, conversationId: string }` |
| `assistant.sendMessage` | mutation | `{ projectId: string, conversationId: string, content: string }` |
| `assistant.generateTitle` | mutation | `{ projectId: string, conversationId: string, content: string }` |

### Frontend Usage Example

```ts
import { api } from "@/src/utils/api";

const list = api.assistant.listConversations.useQuery({ projectId });

const send = api.assistant.sendMessage.useMutation();
await send.mutateAsync({
  projectId,
  conversationId,
  content: "Explain tracing in two sentences.",
});
```

### Error Behavior

| tRPC code | HTTP status | Meaning |
|---|---|---|
| `BAD_REQUEST` | `400` | Missing/invalid input |
| `UNAUTHORIZED` | `401` | Missing session or no project membership |
| `FORBIDDEN` | `403` | Missing `project:read` scope |
| `NOT_FOUND` | `404` | Conversation not found |
| `INTERNAL_SERVER_ERROR` | `500` | Server/LLM error |

## Architecture

```txt
web/src/features/assistant/
|- types.ts                          # response schemas used by UI components/tests
|- server/
|  |- conversationService.ts         # Prisma CRUD + title generation
|- page/
|  |- index.tsx                      # Main page using tRPC hooks directly
|  |- components/
|     |- ConversationList.tsx
|     |- ConversationListItem.tsx
|     |- ChatView.tsx
|     |- ChatMessage.tsx
|     |- ChatInput.tsx
|     |- EmptyState.tsx

web/src/server/api/
|- routers/
|  |- assistant.ts                   # assistant tRPC router
|- root.ts                           # appRouter registration
```

## Testing

Tests live in `web/src/__tests__/`.

```sh
# Async server tests
pnpm test -- --testPathPatterns="assistant"

# Client-side component tests
pnpm test-client --testPathPatterns="assistant"
```

Manual checks:

1. Start dev server and Ollama.
2. Open Assistant page.
3. Create a conversation.
4. Send a message and confirm assistant response appears.
5. Verify an `assistant-chat` trace is created in the project.

## Decisions & Trade-offs

### tRPC over Custom REST Routes

The feature now follows the frontend standard in this codebase: typed tRPC procedures + React Query hooks, instead of manual `fetch` wrappers and dedicated REST route files.

### `projectId` in Every Procedure

`projectId` remains explicit in every procedure input for multi-tenant isolation and RBAC enforcement.

### Internal Tracing via `traceSinkParams`

Assistant message generation uses `fetchLLMCompletion` with `traceSinkParams` so LLM calls are automatically captured as internal traces with richer metadata.

### No Streaming

Current implementation is non-streaming. The user sees loading until the full assistant message is returned.

### Other Decisions

- Optimistic UI for user message append.
- Context window capped at 50 messages.
- Async LLM-generated title after first message.
- Cascade delete of messages with conversation delete.

## Future Improvements

- Streaming responses for lower perceived latency.
- Configurable provider/model via project settings.
- Message editing/regeneration.
- Token/cost display in chat UI.
- Conversation search.

## Tracing Integration

Every assistant LLM call is traced with:

- Name: `assistant-chat`
- Environment: `assistant`
- Metadata: `{ conversationId }`
- UserId: authenticated user id
