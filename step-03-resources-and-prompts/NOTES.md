# Step 03: Resources and Prompts — The Other Two MCP Primitives

Live MCP endpoint

https://learn-mcp-step-03.nexamindai.workers.dev/mcp

## Objective and architecture

The objective of Step 03 was to add two MCP primitives to the notes server from Step 02: **resources** and **prompts**. Each note is now published as a resource with the URI pattern `note://{id}`, and one prompt (`summarize_notes`) with an optional `tag` argument is offered alongside the existing four tools. The server remains stateless: a module-level MCP handler creates a fresh MCP server per request and resolves the `NOTES` Workers KV binding inside each callback. Notes are stored in Workers KV through the `NOTES` binding, never in Worker memory.

This step completes the three MCP primitives:
- **Tools** — model-chosen actions (`list_notes`, `get_note`, `create_note`, `delete_note`).
- **Resources** — app- or user-chosen data with a fixed address (`note://{id}`).
- **Prompts** — user-chosen message templates (`summarize_notes`).

## Tools implemented

### `list_notes`

- **Purpose:** List note summaries (id, title, creation time, and a short preview) for one page. Notes are sorted newest first within the page only; KV pages are ordered by key, not by creation time, so this is not a global newest-first list.
- **Input:** optional `limit` integer from 1 to 50 (default 20); optional `cursor` string.
- **Output:** structured `notes`, `count`, `unreadableNoteIds` and required `nextCursor`; text summary returned alongside structured content.
- **Annotations:** read-only.
- **Error behaviour:** recoverable errors and corrupt-record handling; unreadable stored notes are reported rather than failing the page.

### `get_note`

- **Purpose:** Return one note's full title and body by id.
- **Input:** `id` as a UUID.
- **Output:** structured `{ note }` containing the full note; short text summary alongside structured content.
- **Annotations:** read-only.
- **Error behaviour:** recoverable missing-note, invalid-id and storage errors.

### `create_note`

- **Purpose:** Create and save a new note with a short title and body.
- **Input:** `title` string, trimmed, between 1 and 120 characters; `body` string, between 1 and 10,000 characters.
- **Output:** structured `{ note }` containing the full created note; text summary alongside structured content.
- **Annotations:** not read-only; not destructive.
- **Error behaviour:** recoverable invalid-input and storage errors.
- **Side effect:** after a successful write, the handler awaits `ctx.mcpReq.notify({ method: "notifications/resources/list_changed" })` to tell the calling client that the `note://{id}` resource list has changed. See the Notification delivery section below.

### `delete_note`

- **Purpose:** Permanently delete one note by id.
- **Input:** `id` as a UUID.
- **Output:** structured `{ id, deleted: true }`; text summary returned.
- **Annotations:** destructive.
- **Error behaviour:** recoverable missing-note and storage errors.
- **Side effect:** after a successful delete, the handler awaits `ctx.mcpReq.notify({ method: "notifications/resources/list_changed" })` to tell the calling client that the `note://{id}` resource list has changed. A failed delete sends nothing. See the Notification delivery section below.

## Note resources

- **Resource template:** `note://{id}` — a `ResourceTemplate` with a `list` callback that reuses the notes layer with a limit of 50 (`MAX_LISTED_RESOURCES = 50`).
- **Read:** via `resources/read`; unknown id returns a clear not-found error.
- **Lifecycle:** create → appears as `note://{id}` → read content via `resources/read` → delete → disappears from `resources/list`.
- **Listing limit:** 50 notes per page; the list reuses the notes layer with `limit: 50`.

## Notification delivery: `notifications/resources/list_changed`

- **What changed:** a successful `create_note` or `delete_note` signals the client that the `note://{id}` resource list changed. The signal is sent with the request-scoped notifier `await ctx.mcpReq.notify({ method: "notifications/resources/list_changed" })`.
- **Why standalone notifications were dropped:** the server uses Cloudflare's stateless `createMcpHandler`, which serves each POST with a fresh `PerRequestHTTPServerTransport` and never opens a standalone GET/SSE stream. A notification sent with `server.sendResourceListChanged()` carries no related request id, so the per-request transport has nothing to associate it with and silently discards it. In the older WebStandard transport path the same call is dropped when no standalone SSE stream exists. This was a transport limitation, not a defect in the tool logic.
- **How the fix delivers it:** `ctx.mcpReq.notify(...)` stamps the notification with the id of the request being handled. The transport upgrades that request's response from JSON to `text/event-stream`, writes the notification frame, then writes the tool result and closes the stream. The calling client therefore receives the notification on the same HTTP exchange as the tool result.
- **Scope (important):** this is a **request-related notification to the calling client only**. It is **not** a broadcast to other connected clients, tabs, users or sessions. A second client that is idle does not receive it. True standalone or broadcast delivery needs a persistent session with a long-lived SSE stream, which requires stateful infrastructure (a Durable Object) and is deferred to the Durable Objects step.
- **Only on success:** the notification is awaited only after a successful write. A failed `create_note`, or a `delete_note` that finds no note, sends nothing.
- **Automated proof of delivery:** `test/notes.test.ts` registers a real client notification handler and asserts that the client actually receives `notifications/resources/list_changed` after a successful create and after a successful delete. It also asserts that a failed create and a failed delete emit no notification. The tests wait on an explicit event with a timeout rather than sleeping, so they prove wire delivery rather than only that a server function was called.
- **Failure isolation:** notification delivery is best effort and is wrapped in its own try/catch in both handlers. If delivery fails, the error is logged without note contents and the successful tool result is returned unchanged; the KV write or delete remains the source of truth. A notification is never sent when the underlying operation fails.
- **Client differences:** delivery to a standard MCP client is verified by the tests above. Whether a particular client automatically refreshes its resource list in its UI after receiving the notification is client-dependent and unverified. Claude and ChatGPT may handle automatic resource refresh differently; this server does not assume or claim that either refreshes automatically.

## `summarize_notes` prompt

- **Purpose:** Summarize the user's notes, optionally focused on a topic.
- **Arguments:** optional `tag` string (max 50 characters), treated as a topic/focus hint only; no Note schema change.
- **Messages:** tells the model to use the notes tools and note resources as appropriate; keep the summary short and factual.
- **Why prompts are used less today:** Prompts are still in the MCP spec and not deprecated, but MCP's maintainers report they have mostly fallen out of use. Modern AI apps increasingly ship reusable procedures as **skills** over MCP (step 10), which the model loads on demand. Skills are discoverable via `skills/list`, can be per-company, and are served through a different mechanism than prompts. Prompts remain appropriate for simple, one-off message templates, but for procedures that evolve or need per-tenant variants, skills are the preferred pattern.

## Why each feature is a Tool, Resource or Prompt

| Feature | Primitive | Who controls it | Why this category |
|---|---|---|---|
| `list_notes` | Tool | Model | The model decides when to list notes; it is an action. |
| `get_note` | Tool | Model | The model decides when to read a note; it is an action. |
| `create_note` | Tool | Model | The model decides when to create a note; it is an action. |
| `delete_note` | Tool | Model | The model decides when to delete a note; it is an action. |
| Each note (`note://{id}`) | Resource | App / User | The app or user chooses which notes to attach to the conversation; it is data. |
| `summarize_notes` | Prompt | User | The user chooses whether to run the summary; it is a template. |

## Resource listing limit of 50 notes

The `resources/list` callback reuses the notes layer with a hard limit of 50 (`MAX_LISTED_RESOURCES = 50`). This matches the `limit` parameter on `list_notes` (1–50) and prevents unbounded lists. If a tenant has more than 50 notes, the user paginates with the `cursor` returned by `list_notes`.

## Testing results

### Automated and local checks

- **TypeScript typecheck:** **PASS** (`wrangler types && tsc`).
- **Automated tests:** **30/30 passed** (vitest).
- **Local MCP Inspector:** **PASS** — all four tools verified (`list_notes`, `get_note`, `create_note`, `delete_note`); resources listing and note resource reading passed; `summarize_notes` prompt listing and execution passed (with and without `tag`); resource lifecycle confirmed (create → `note://{id}` appears, delete → disappears).

### Live production verification

- **Production endpoint:** `https://learn-mcp-step-03.nexamindai.workers.dev/mcp`.
- **Live production MCP connectivity:** **PASS** — an MCP client connected to the deployed endpoint and `tools/list` returned `list_notes`, `get_note`, `create_note`, and `delete_note`.
- **Production `create_note` notification:** `notifications/resources/list_changed` was **received and verified in MCP Inspector**.
- **Production `delete_note` notification:** `notifications/resources/list_changed` was **received and verified in MCP Inspector**.
- **Production verification note cleanup:** the temporary note created for production verification was deleted, and a subsequent list confirmed it was absent.
- **ChatGPT live integration:** user confirmed all tests cleared.
- **Claude live integration:** user confirmed all tests cleared.

### Verified versus limitations

- **Verified:** the notification is delivered to the calling client on the same request/response exchange for a successful `create_note` and `delete_note`, as observed in MCP Inspector on the production endpoint.
- **Not claimed:** this is **not** a broadcast to every connected client, tab, user, or session. It is request-related delivery to the caller only.
- **Not claimed:** Claude and ChatGPT were **not** independently verified to display or act on the notification. Their live integration tests cleared tools, resources and prompts; notification delivery was verified in MCP Inspector.
- **Client-dependent:** automatic resource-list refresh in Claude or ChatGPT remains client-dependent and unverified.

### Screenshot evidence

Screenshots from the earlier Claude and ChatGPT integration testing are saved in this step folder and exist as evidence for that testing (not for the notification-specific MCP Inspector check):

- Claude: `claude01.png`, `claude02.png`, `claude03.png`, `claude04.png`
- ChatGPT: `chatgpt.png`, `chatgpt01.png`, `chatgpt02.png`, `chatgpt03.png`

## Deployment readiness check

| Item | Status |
|---|---|
| `wrangler.jsonc` name: `learn-mcp-step-03` | ✅ Correct |
| `kv_namespaces` binding `NOTES` | ✅ Correct |
| `package.json` scripts: `dev`, `deploy`, `typecheck`, `test` | ✅ All present |
| `package.json` dependencies: `@modelcontextprotocol/server@2.4.0`, `agents@0.34.1`, `zod@4.6.7` | ✅ Pinned |
| `tsconfig.json` strict mode, ES modules | ✅ Configured |
| `vitest.config.ts` test setup | ✅ Configured |
| `.dev.vars.example` placeholder only, no real secrets | ✅ Safe |
| `.gitignore` | ✅ **Present** — excludes `node_modules/`, `.wrangler/`, `dist/`, `.dev.vars`, `.env`, `.env.*` |
| Application code unchanged from Step 02 copy | ✅ Verified (only new `src/resources.ts`, `src/prompts.ts`, registrations in `src/index.ts`, notifications in `src/tools.ts`) |
| Step 02 files untouched | ✅ Verified via git status |

**Blockers:** None.

**Remaining limitations:**
- The notification is request-related to the calling client, not a broadcast to every connected client.
- Claude and ChatGPT were not independently verified to display or act on the notification; their live integration tests cleared tools, resources and prompts.
- Automatic resource-list refresh in Claude or ChatGPT remains client-dependent and unverified.

**Exact deployment command:**

```bash
cd step-03-resources-and-prompts
npm install    # (already done)
npm run typecheck   # PASS
npm test        # 30/30 PASS
npm run dev     # local Worker on http://localhost:8787/mcp
# then, in another terminal:
npm run deploy  # wrangler deploy — publishes to https://learn-mcp-step-03.nexamindai.workers.dev
```

Deployment is complete. The notification implementation was deployed to `learn-mcp-step-03` (Version ID `f8c967c2-ad2c-47ba-9a4e-7c81621b4844`) and is live at `https://learn-mcp-step-03.nexamindai.workers.dev/mcp`. Production connectivity and the `create_note`/`delete_note` resource-list-change notifications were verified in MCP Inspector. Screenshots from the earlier Claude and ChatGPT integration testing are saved in this step folder. Claude/ChatGPT notification display and automatic resource-list refresh remain client-dependent and unverified.