https://learn-mcp-step-02.nexamindai.workers.dev/mcp

# Step 02: Designing Good Tools — Submission Notes

## Live MCP endpoint

https://learn-mcp-step-02.nexamindai.workers.dev/mcp

## Objective and architecture

The objective of Step 02 was to replace a minimal demo toolset with a small, well-designed notes toolset for the fictional client Stockroom: `list_notes`, `get_note`, `create_note` and `delete_note`.

The server kept the Step 01 stateless MCP server architecture: a module-level MCP handler that creates a fresh MCP server per request and resolves the `NOTES` Workers KV binding inside each tool callback. Notes are stored in Workers KV through the `NOTES` binding, not in Worker memory.

## Tools implemented

### `list_notes`

- **Purpose:** list note summaries for one page.
- **Input:** optional `limit` integer from 1 to 50, defaulting to 20; optional `cursor` string with a minimum length of 1.
- **Output:** structured `notes`, `count`, `unreadableNoteIds` and required `nextCursor`; text summary returned alongside structured content.
- **Annotations:** read-only.
- **Error behaviour:** recoverable errors and corrupt-record handling; unreadable stored notes are reported rather than failing the page.

### `get_note`

- **Purpose:** read one full note by id.
- **Input:** `id` as a UUID.
- **Output:** structured `{ note }` containing the full note; short text summary alongside structured content.
- **Annotations:** read-only.
- **Error behaviour:** recoverable missing-note, invalid-id and storage errors.

### `create_note`

- **Purpose:** create a new note with a title and body.
- **Input:** `title` string, trimmed, between 1 and 120 characters; `body` string, between 1 and 10,000 characters.
- **Output:** structured `{ note }` containing the full created note; text summary alongside structured content.
- **Annotations:** not read-only; not destructive.
- **Error behaviour:** recoverable invalid-input and storage errors.

### `delete_note`

- **Purpose:** permanently delete one note by id.
- **Input:** `id` as a UUID.
- **Output:** structured `{ id, deleted: true }`; text summary returned.
- **Annotations:** destructive.
- **Error behaviour:** recoverable missing-note and storage errors.

The shared error behaviour across tools is a recoverable `isError` tool result for invalid input, missing records, corrupt stored data or storage failures, rather than an opaque thrown failure for handled cases.

## Workers KV storage and eventual consistency

Notes use the `NOTES` Workers KV namespace, namespace ID `23c8403bc3ee45bf97dc700a89a2f200`, with `note:<uuid>` style keys.

The notes server is stateless and keeps no note state in Worker memory. Workers KV provides shared storage across Worker copies.

Workers KV is eventually consistent, which was noted as acceptable for this step’s notes example.

## Bad tool versus good tool design

- The intentionally bad tool is implemented in `src/bad-tools.ts` as an unregistered `save` tool using a loose `z.object({ data: z.any() })` input schema, with no useful description, annotations, output schema or structured content.
- `src/index.ts` does not register it, so the model does not see it.
- The good-versus-bad design comparison is documented in `TOOL-DESIGN-COMPARISON.md`.

## Local setup, commands and testing

From `step-02-tool-design`:

```bash
npm install
npm run dev
npm test
npm run typecheck
npm run deploy
```

- `npm run dev` runs the local Worker.
- `npm test` runs the automated test suite.
- `npm run typecheck` runs Wrangler type generation and TypeScript checking.
- `npm run deploy` runs the Cloudflare Worker deployment.

MCP Inspector was used for manual verification.

- Local MCP Inspector: local Worker / MCP endpoint, typically `http://localhost:8787/mcp` while `npm run dev` is running.
- Live MCP Inspector: `https://learn-mcp-step-02.nexamindai.workers.dev/mcp`.

## Verified test results

- TypeScript typecheck: **passed**.
- Automated tests: **20/20 passed**.
- Local MCP Inspector: **all four tools manually tested**.
- Live MCP Inspector: **all four implemented operations verified**.
- Negative tests: **eight passed according to manual test results**.
- Claude: **five realistic prompts tested successfully**.
- ChatGPT: **five realistic prompts tested successfully**.

Screenshots were saved during the manual testing pass. The saved files in the step folder are:

- `claude.png`
- `claude01.png`
- `claude02.png`
- `claude03.png`
- `chatgpt.png`
- `chatgpt01.png`
- `chatgpt02.png`
- `chatgpt03.png`
- `chatgpt04.png`

The screenshots were not moved or renamed.

## Security and known limitations

Step 02 is a public notes server and does not yet implement authentication or multi-tenant isolation. Those concerns are addressed in later bootcamp steps.

The implementation avoided committing secrets. Only the placeholder `.dev.vars.example` was present, and no real secrets were included.

Known limitations in this step include the use of Workers KV, eventual consistency, and the intentionally public nature of the notes demo before later authentication and tenancy work.

## Completion checklist

- [x] Live MCP endpoint is live and reachable.
- [x] Typecheck passed.
- [x] Automated tests passed.
- [x] MCP Inspector testing completed.
- [x] Claude and ChatGPT manual testing completed.
- [x] Screenshots saved and referenced correctly.

- [ ] Git commit.
- [ ] Tag `step-02-done`.
- [ ] Push.
- [ ] Submit through the submission form.
