import type { McpServer } from "@modelcontextprotocol/server";
import { env } from "cloudflare:workers";
import { z } from "zod";

// INTENTIONALLY BAD TOOL DESIGN — do not register this in src/index.ts.
//
// This file exists only to compare against create_note in
// TOOL-DESIGN-COMPARISON.md. It has a vague name, no description, a loose
// schema, no annotations, no output schema and no structured content.
export function registerBadNoteTool(server: McpServer): void {
  server.registerTool(
    "save",
    {
      inputSchema: z.object({
        data: z.any()
      })
    },
    async ({ data }) => {
      await env.NOTES.put(`bad:${Date.now()}`, JSON.stringify(data));
      return { content: [{ type: "text", text: "saved" }] };
    }
  );
}
