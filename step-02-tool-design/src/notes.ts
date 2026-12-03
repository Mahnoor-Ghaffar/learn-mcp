import { z } from "zod";

// Notes live in Workers KV, never in Worker memory. Every key starts with this
// prefix so list_notes only sees notes and future features can use other keys
// in the same namespace.
const NOTE_PREFIX = "note:";
const PREVIEW_LENGTH = 120;

export const noteSchema = z.strictObject({
  id: z.uuid(),
  title: z.string().min(1).max(120),
  body: z.string().min(1).max(10_000),
  createdAt: z.iso.datetime()
});

export const noteSummarySchema = z.strictObject({
  id: z.uuid(),
  title: z.string().min(1).max(120),
  createdAt: z.iso.datetime(),
  preview: z.string()
});

export const noteResultSchema = z.strictObject({
  note: noteSchema
});

export const listNotesResultSchema = z.strictObject({
  notes: z
    .array(noteSummarySchema)
    .describe("Note summaries on this page, newest first within the page."),
  count: z
    .number()
    .int()
    .min(0)
    .describe("Number of notes returned on this page, not the total in the store."),
  unreadableNoteIds: z
    .array(z.string())
    .describe(
      "Ids of stored notes on this page that could not be read because their stored data is invalid. They are omitted from notes."
    ),
  nextCursor: z
    .string()
    .describe(
      "Opaque cursor for the next page, or null when there are no more notes."
    )
    .nullable()
});

export const deleteNoteResultSchema = z.strictObject({
  id: z.uuid(),
  deleted: z.literal(true)
});

export type Note = z.infer<typeof noteSchema>;
export type NoteSummary = z.infer<typeof noteSummarySchema>;
export type ListNotesResult = z.infer<typeof listNotesResultSchema>;
export type DeleteNoteResult = z.infer<typeof deleteNoteResultSchema>;

export class NoteDataError extends Error {
  readonly noteId: string;

  constructor(noteId: string) {
    super(`Stored note ${noteId} is not valid for this server`);
    this.name = "NoteDataError";
    this.noteId = noteId;
  }
}

export function noteKey(id: string): string {
  return `${NOTE_PREFIX}${id}`;
}

async function readNote(kv: KVNamespace, key: string): Promise<Note | null> {
  const keyId = key.slice(NOTE_PREFIX.length);
  // Read text rather than "json" so invalid JSON can become a recoverable
  // NoteDataError instead of a raw parse failure.
  const raw = await kv.get(key);
  if (raw === null) {
    return null;
  }

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new NoteDataError(keyId);
  }

  const parsed = noteSchema.safeParse(value);
  if (!parsed.success || parsed.data.id !== keyId) {
    throw new NoteDataError(keyId);
  }
  return parsed.data;
}

export async function listNotes(
  kv: KVNamespace,
  options: { limit: number; cursor?: string }
): Promise<ListNotesResult> {
  const page = await kv.list({
    prefix: NOTE_PREFIX,
    limit: options.limit,
    cursor: options.cursor
  });

  const loaded = await Promise.allSettled(
    page.keys.map((key) => readNote(kv, key.name))
  );

  const notes: Note[] = [];
  const unreadableNoteIds: string[] = [];

  for (const outcome of loaded) {
    if (outcome.status === "fulfilled") {
      if (outcome.value !== null) {
        notes.push(outcome.value);
      }
      continue;
    }

    if (outcome.reason instanceof NoteDataError) {
      unreadableNoteIds.push(outcome.reason.noteId);
      console.error(
        `[notes] list_notes: stored note ${outcome.reason.noteId} has invalid data`
      );
      continue;
    }

    // Genuine KV failures should still surface as a recoverable error rather
    // than being hidden as "unreadable" records.
    throw outcome.reason;
  }

  const summaries = notes
    .map(toSummary)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    notes: summaries,
    count: summaries.length,
    unreadableNoteIds: [...new Set(unreadableNoteIds)].sort(),
    nextCursor: page.list_complete ? null : page.cursor
  };
}

export async function getNote(kv: KVNamespace, id: string): Promise<Note | null> {
  return readNote(kv, noteKey(id));
}

export async function createNote(
  kv: KVNamespace,
  input: { title: string; body: string }
): Promise<Note> {
  const note: Note = {
    id: crypto.randomUUID(),
    title: input.title,
    body: input.body,
    createdAt: new Date().toISOString()
  };

  await kv.put(noteKey(note.id), JSON.stringify(note));
  return note;
}

export async function deleteNote(
  kv: KVNamespace,
  id: string
): Promise<DeleteNoteResult | null> {
  const key = noteKey(id);
  const existing = await kv.get(key);
  if (existing === null) {
    return null;
  }

  await kv.delete(key);
  return { id, deleted: true };
}

function toSummary(note: Note): NoteSummary {
  const preview =
    note.body.length <= PREVIEW_LENGTH
      ? note.body
      : `${note.body.slice(0, PREVIEW_LENGTH - 3)}...`;

  return {
    id: note.id,
    title: note.title,
    createdAt: note.createdAt,
    preview
  };
}
