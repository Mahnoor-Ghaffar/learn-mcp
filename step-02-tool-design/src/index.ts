import { createMcpHandler } from "agents/mcp/server";
import { McpServer } from "@modelcontextprotocol/server";
import { registerNoteTools } from "./tools";

// Stateless MCP server: the handler is created once, and every request gets a
// fresh McpServer. Notes live in Workers KV through the NOTES binding, never in
// Worker memory.
function createMcpServer() {
  const server = new McpServer({
    name: "learn-mcp-step-02",
    version: "0.1.0"
  });

  registerNoteTools(server);
  return server;
}

const mcpHandler = createMcpHandler(createMcpServer);

export default {
  async fetch(request: Request, env: unknown, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/mcp") {
      return mcpHandler(request, env, ctx);
    }

    return new Response("learn-mcp-step-02 notes server", {
      status: 200,
      headers: { "content-type": "text/plain; charset=utf-8" }
    });
  }
};
