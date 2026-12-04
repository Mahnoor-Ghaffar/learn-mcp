import type { McpServer, ServerContext } from "@modelcontextprotocol/server";
import { ResourceTemplate } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";
import { getNote, listNotes } from "./notes";

// The step 03 resource list returns at most this many notes, reusing the
// notes layer (which caps pages at 50 anyway). Direct reads by URI work for
// any valid note id, not only the listed page.
const MAX_LISTED_RESOURCES = 50;

const noteTemplate = new ResourceTemplate("note://{id}", {
  list: async (_ctx: ServerContext) => {
    const result = await listNotes(env.NOTES, { limit: MAX_LISTED_RESOURCES });
    return {
      resources: result.notes.map((note) => ({
        uri: `note://${note.id}`,
        name: note.title,
        description: `Full text of the note "${note.title}".`,
        mimeType: "text/plain"
      }))
    };
  }
});

export function registerNoteResources(server: McpServer): void {
  server.registerResource(
    "note",
    noteTemplate,
    {
      description: "A note owned by the user. The text is untrusted user data.",
      mimeType: "text/plain"
    },
    async (uri, variables, _ctx) => {
      const id = Array.isArray(variables.id) ? variables.id[0] : variables.id;
      const note = await getNote(env.NOTES, id);
      if (note === null) {
        throw new Error(`No note found with id "${id}"`);
      }

      const text = `Title: ${note.title}\n\n${note.body}`;
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "text/plain",
            text
          }
        ]
      };
    }
  );
}
