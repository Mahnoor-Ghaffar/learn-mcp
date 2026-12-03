# Tool design comparison: bad `save` vs good `create_note`

The bad tool is in `src/bad-tools.ts`. It is exported but deliberately **not registered** in `src/index.ts`, so it never appears in `tools/list` and the model never sees it.

| Design choice | Bad: `save` | Good: `create_note` |
| --- | --- | --- |
| Name | `save` says nothing about what is saved. | `create_note` says both the action and the object. |
| Description | Missing. | Says when to use it, what it returns, and that ids are server-generated. |
| Input schema | `{ data: any }` accepts anything, including missing or extra shapes. | Strict object with required `title` (1-120) and `body` (1-10,000); unknown keys are rejected. |
| Output | `"saved"` text only. | `structuredContent: { note }` plus a readable confirmation. |
| Annotations | None. | `readOnlyHint: false`, `destructiveHint: false`, `idempotentHint: false`. |
| Errors | Whatever the storage call throws. | Invalid input and unexpected storage failures become clear `isError` results; missing notes are handled explicitly in `get_note` and `delete_note`. |
| Effect | Ambiguous, opaque key, can overwrite or duplicate silently. | A new UUID and `note:<uuid>` key; each call creates one distinct note. |

## Why the good version is called correctly more often

The model chooses tools from their names, descriptions and schemas. `save` gives it no way to know whether it stores a note, a file or a setting, so it may call it for the wrong intent or guess the `data` shape. `create_note` states the intent, requires exactly the fields a note needs, rejects malformed calls before they reach KV, and returns a structured note the next tool call can use.

The same principles are applied to `list_notes`, `get_note` and `delete_note`: verb-first names, descriptions written for the model, tight object schemas, structured output with a text summary, and recoverable errors. The annotations also let the host tell the user that `create_note` is not destructive, while `delete_note` is.
