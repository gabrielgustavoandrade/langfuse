# Assistant Feature

A built-in chat interface within Langfuse projects that lets users converse with an LLM. Each conversation is persisted, scoped to a project + user, and automatically traced in Langfuse for observability.

## Database

### Schema

Two new tables were added via Prisma:

**`conversations`**
| Column | Type | Description |
|---|---|---|
| `id` | TEXT (PK) | cuid |
| `title` | TEXT (nullable) | LLM-generated from first message, falls back to truncation (80 chars) |
| `started_at` | TIMESTAMP | Defaults to `now()` |
| `user_id` | TEXT (FK → users) | Owner of the conversation |
| `project_id` | TEXT (FK → projects) | Scoped to a project |

**`messages`**
| Column | Type | Description |
|---|---|---|
| `id` | TEXT (PK) | cuid |
| `conversation_id` | TEXT (FK → conversations) | Parent conversation |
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
cp .env.dev.example .env          # create env file from template
pnpm i                            # install dependencies
pnpm run infra:dev:up             # start Docker services (Postgres, ClickHouse, Redis, MinIO)
pnpm run db:migrate               # apply all Prisma migrations (including conversations)
pnpm run db:seed                  # seed demo data
```

Or use the all-in-one command (installs deps, resets Docker + DBs, seeds, starts dev):

```sh
pnpm run dx
```

### LLM Backend

The assistant currently uses a local [Ollama](https://ollama.com) instance as the LLM backend:

```sh
ollama pull gemma3:1b
ollama serve                      # runs on localhost:11434
```

> The LLM connection is configured in `web/src/pages/api/conversations/[id]/messages.ts` — see the commented-out sections for switching to an external provider (e.g. Google AI Studio) via project LLM API keys.

### Start the Dev Server

```sh
pnpm run dev                      # starts web (localhost:3000) + worker
```

> `pnpm run dev` starts both the Next.js web server and the background worker. The web server handles the API routes and UI, while the worker processes the assistant's LLM traces so they appear in the project's tracing dashboard.

### Access

Navigate to:

```
http://localhost:3000/project/<PROJECT_ID>/assistant
```

With seed data, use the demo project:

```
http://localhost:3000/project/7a88fb47-b4e2-43b8-a06c-a5ce950dc53a/assistant
```

Login: `demo@langfuse.com` / `password`

The Assistant page appears in the left sidebar under the **Prompt Management** group (MessageCircle icon).

## API Endpoints

All endpoints require session-based authentication (NextAuth) and `project:read` RBAC scope.

### List Conversations

```
GET /api/conversations?projectId={projectId}
```

**Response** `200`:

```json
[
  {
    "id": "cm7abcd1234",
    "title": "What is Langfuse?",
    "startedAt": "2026-02-14T16:20:13.000Z",
    "projectId": "7a88fb47-b4e2-43b8-a06c-a5ce950dc53a",
    "userId": "user-1"
  }
]
```

### Create Conversation

```
POST /api/conversations
Content-Type: application/json

{
  "projectId": "7a88fb47-b4e2-43b8-a06c-a5ce950dc53a"
}
```

**Response** `201`:

```json
{
  "id": "cm7efgh5678",
  "title": null,
  "startedAt": "2026-02-16T10:00:00.000Z",
  "projectId": "7a88fb47-b4e2-43b8-a06c-a5ce950dc53a",
  "userId": "user-1"
}
```

> The `title` is `null` on creation. After the first message, a separate async call to `generate-title` uses the LLM to generate a short title (max 6 words). If the LLM call fails, it falls back to truncating the message content to 80 characters.

### Get Conversation with Messages

```
GET /api/conversations/{conversationId}?projectId={projectId}
```

**Response** `200`:

```json
{
  "id": "cm7efgh5678",
  "title": "What is Langfuse?",
  "startedAt": "2026-02-16T10:00:00.000Z",
  "projectId": "7a88fb47-b4e2-43b8-a06c-a5ce950dc53a",
  "userId": "user-1",
  "messages": [
    {
      "id": "cm7msg0001",
      "conversationId": "cm7efgh5678",
      "sender": "user",
      "content": "What is Langfuse?",
      "timestamp": "2026-02-16T10:00:05.000Z"
    },
    {
      "id": "cm7msg0002",
      "conversationId": "cm7efgh5678",
      "sender": "assistant",
      "content": "Langfuse is an open-source LLM engineering platform...",
      "timestamp": "2026-02-16T10:00:07.000Z"
    }
  ]
}
```

### Delete Conversation

```
DELETE /api/conversations/{conversationId}?projectId={projectId}
```

**Response** `204`: No content. Deletes the conversation and all its messages (cascade).

### Send Message

Persists the user message, calls the LLM with conversation history (last 50 messages for context), persists the assistant reply, and returns it. Title generation is handled separately via the `generate-title` endpoint (called async by the frontend after the first message).

```
POST /api/conversations/{conversationId}/messages
Content-Type: application/json

{
  "projectId": "7a88fb47-b4e2-43b8-a06c-a5ce950dc53a",
  "content": "What is Langfuse?"
}
```

**Response** `200`:

```json
{
  "id": "cm7msg0002",
  "conversationId": "cm7efgh5678",
  "sender": "assistant",
  "content": "Langfuse is an open-source LLM engineering platform...",
  "timestamp": "2026-02-16T10:00:07.000Z"
}
```

### Generate Title

Generates a conversation title using the LLM (max 6 words). Called asynchronously by the frontend after the first message. Falls back to truncating the message content (80 chars) if the LLM call fails.

```
POST /api/conversations/{conversationId}/generate-title
Content-Type: application/json

{
  "projectId": "7a88fb47-b4e2-43b8-a06c-a5ce950dc53a",
  "content": "What is Langfuse and how does it help with LLM observability?"
}
```

**Response** `200`:
```json
{ "ok": true }
```

### Example: Full Flow with cURL

```sh
# 1. Create a conversation
curl -X POST http://localhost:3000/api/conversations \
  -H "Content-Type: application/json" \
  -H "Cookie: <session-cookie>" \
  -d '{"projectId": "7a88fb47-b4e2-43b8-a06c-a5ce950dc53a"}'

# 2. Send a message (replace CONVERSATION_ID with the id from step 1)
curl -X POST http://localhost:3000/api/conversations/CONVERSATION_ID/messages \
  -H "Content-Type: application/json" \
  -H "Cookie: <session-cookie>" \
  -d '{
    "projectId": "7a88fb47-b4e2-43b8-a06c-a5ce950dc53a",
    "content": "Explain tracing in 2 sentences."
  }'

# 3. Retrieve the full conversation
curl "http://localhost:3000/api/conversations/CONVERSATION_ID?projectId=7a88fb47-b4e2-43b8-a06c-a5ce950dc53a" \
  -H "Cookie: <session-cookie>"

# 4. Delete a conversation
curl -X DELETE "http://localhost:3000/api/conversations/CONVERSATION_ID?projectId=7a88fb47-b4e2-43b8-a06c-a5ce950dc53a" \
  -H "Cookie: <session-cookie>"
```

### Error Responses

| Status | Meaning                              |
| ------ | ------------------------------------ |
| `400`  | Missing or invalid parameters        |
| `401`  | Not authenticated                    |
| `403`  | No access to the project             |
| `404`  | Conversation not found               |
| `405`  | HTTP method not allowed              |
| `500`  | Server error (e.g. LLM call failure) |

## Architecture

```
web/src/features/assistant/
├── types.ts                          # Zod v4 request/response schemas
├── server/
│   └── conversationService.ts        # Prisma CRUD (list, create, get, delete, addMessage, generateTitle)
└── page/
    ├── index.tsx                      # Main page: sidebar + chat split view
    ├── hooks/
    │   ├── useConversations.ts        # Fetch & create conversations
    │   ├── useConversationMessages.ts # Fetch messages & send with optimistic UI
    │   └── useGenerateTitle.ts        # Async title generation after first message
    └── components/
        ├── ConversationList.tsx        # Sidebar conversation list
        ├── ConversationListItem.tsx    # Single conversation row
        ├── ChatView.tsx               # Message list + input area
        ├── ChatMessage.tsx            # Individual message bubble
        ├── ChatInput.tsx              # Auto-expanding textarea + send
        └── EmptyState.tsx             # Placeholder when no conversation selected

web/src/pages/
├── project/[projectId]/assistant.tsx  # Next.js page entry point
└── api/conversations/
    ├── index.ts                       # GET (list) + POST (create)
    └── [id]/
        ├── index.ts                   # GET (conversation + messages) + DELETE
        ├── messages.ts                # POST (send message → LLM → reply)
        └── generate-title.ts          # POST (LLM-generated title with fallback)
```

## Testing

### Server Tests

API endpoint tests live in `web/src/__tests__/`. Run from the `web/` directory:

```sh
# Async server tests (API routes)
pnpm test -- --testPathPatterns="assistant"

# Client-side component tests
pnpm test-client --testPathPatterns="assistant"
```

### Manual Testing

1. Start the dev server and Ollama (see [Running](#running--accessing-the-assistant-page) above)
2. Navigate to the Assistant page
3. Click "New Conversation" in the sidebar
4. Send a message and verify the assistant responds
5. Check the project's tracing dashboard — the LLM call should appear as an `assistant-chat` trace

## Decisions & Trade-offs

### Pages Router over App Router

The codebase standard is Pages Router (`CLAUDE.md`: "Pages Router, not App Router"). App Router would have enabled native `ReadableStream` responses for [streaming](https://nextjs.org/docs/app/api-reference/file-conventions/route#streaming), but we chose to stay aligned with the existing codebase and use Pages Router for all endpoints. This means no streaming — the user sees a loading spinner until the full LLM response arrives.

### Plain API Routes over tRPC

Most internal endpoints in this codebase use tRPC (which handles session auth via `createTRPCContext`). We used plain Next.js API routes (`pages/api/conversations/...`) as specified by the challenge requirements, which asked for REST API endpoints.

### `projectId` in Every Request

The `projectId` parameter is added beyond what a minimal chat API would require — it's needed for Langfuse's multi-tenant isolation pattern. Every database query filters by `projectId` to ensure users can only access conversations within projects they have access to.

### Internal Tracing via `traceSinkParams`

The challenge asks to "leverage the application's trace API to trace the input and output of each call." Two approaches were considered:

- **Internal (`traceSinkParams`)**: The LangChain callback handler automatically captures full generation data — token counts, cost calculation, latency with `completionStartTime`, prompt version linking (`promptName`/`promptVersion`), intermediate chain/span structure, and tool call parsing. All of this is extracted from the LLM response and LangChain callbacks without any manual instrumentation. Not compatible with streaming — `_exportLocalEvents` returns nothing because the callback handler hasn't received any events when the `finally` block runs (stream not yet consumed).
- **Non-internal (`processEventBatch`)**: Cleaner environment separation, but all of the above must be manually constructed — token counts, cost, prompt version linking, span structure, and timing are not automatically captured. However, it would be compatible with streaming (the internal approach is not — `_exportLocalEvents` returns nothing when the stream hasn't been consumed yet).

We chose `traceSinkParams` because it gives a stronger result — the LangChain callback handler (`getInternalTracingHandler`) automatically captures complete generation data. The trade-off is that traces appear as internal, but the data is richer.

> **Note on trace input format**: `fetchLLMCompletion` converts `ChatMessage[]` to LangChain `BaseMessage[]` objects before calling `chatModel.invoke()`. The LangChain callback handler serializes these with `lc_serializable`, `lc_kwargs`, `lc_namespace` metadata — so the actual message content is nested inside `lc_kwargs.content` in the trace input, not a plain string.

### No Streaming

Pages Router can't return a `ReadableStream` natively. Additionally, `fetchLLMCompletion` uses a LangChain callback handler for tracing — with streaming, `_exportLocalEvents` returns nothing because the handler hasn't received any events yet when `finally` runs (stream not consumed). Staying with non-streaming keeps tracing reliable.

### Other Decisions

- **Optimistic UI**: User messages appear in the chat immediately before the API responds, making the UI feel snappy at the cost of needing error handling if the request fails.
- **Context window capped at 50 messages**: Full conversation history (up to `MAX_CONTEXT_MESSAGES = 50`) is sent per request. Simple and stateless, but adds latency/cost as conversations grow.
- **Async LLM-generated titles**: After the first message, a separate endpoint asks the LLM for a short title (max 6 words). Falls back to truncating the message to 80 chars if the LLM call fails. Done asynchronously so it doesn't block the chat response.
- **Cascade deletes**: Deleting a conversation removes all messages via FK cascade. No soft-delete.

## Future Improvements

- **Streaming responses**: Migrate the message endpoint to App Router (`app/api/.../route.ts`) to enable SSE/ReadableStream, reducing perceived latency. Would need to solve the LangChain callback handler timing issue for tracing.
- **Configurable LLM provider**: Let users select model/provider from project settings instead of hardcoding Ollama in source. The commented-out code in `messages.ts` shows how to use project LLM API keys.
- **tRPC migration**: Move CRUD endpoints to tRPC routers for consistency with the rest of the codebase.
- **Message editing & regeneration**: Allow editing a sent message and re-running the LLM from that point.
- **Token usage display**: Surface the token counts and cost data already captured in traces directly in the chat UI.
- **Conversation search**: Full-text search across conversation titles and message content.

## Tracing Integration

Every LLM call made through the assistant is automatically traced in the same project using Langfuse's internal tracing (`traceSinkParams`). Traces appear with:

- **Name**: `assistant-chat`
- **Environment**: `assistant`
- **Metadata**: `{ conversationId }`
- **UserId**: the authenticated user's ID
