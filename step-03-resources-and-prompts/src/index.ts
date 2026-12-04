import { createMcpHandler } from "agents/mcp/server";
import { McpServer } from "@modelcontextprotocol/server";
import { registerNoteResources } from "./resources";
import { registerNoteTools } from "./tools";
import { registerSummarizeNotesPrompt } from "./prompts";

// Stateless MCP server: the handler is created once, and every request gets a
// fresh McpServer. Notes live in Workers KV through the NOTES binding, never in
// Worker memory.
function createMcpServer() {
  const server = new McpServer({
    name: "learn-mcp-step-03",
    version: "0.1.0"
  });

  registerNoteResources(server);
  registerNoteTools(server);
  registerSummarizeNotesPrompt(server);
  return server;
}

const mcpHandler = createMcpHandler(createMcpServer);

export default {
  async fetch(request: Request, env: unknown, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/mcp") {
      return mcpHandler(request, env, ctx);
    }

    return new Response("learn-mcp-step-03 notes server", {
      status: 200,
      headers: { "content-type": "text/plain; charset=utf-8" }
    });
  }
};
