import { createMcpHandler } from "agents/mcp/server";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

// Stage 3: stateless MCP server with two read-only tools.
// The handler is created once when the Worker starts. createMcpServer() runs
// for each request and must not retain request-specific state.
function createMcpServer() {
  const server = new McpServer({
    name: "learn-mcp-step-01",
    version: "0.1.0"
  });

  server.registerTool(
    "greet",
    {
      description: "Return a friendly greeting for the supplied name.",
      inputSchema: z.object({
        name: z.string().min(1)
      }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true
      }
    },
    async ({ name }) => ({
      content: [{ type: "text", text: `Hello, ${name}!` }]
    })
  );

  server.registerTool(
    "get_time",
    {
      description:
        "Return the current date and time. If timezone is omitted, UTC is used. timezone must be a valid IANA timezone such as America/New_York.",
      inputSchema: z.object({
        timezone: z.string().optional()
      }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true
      }
    },
    async ({ timezone }) => {
      if (timezone !== undefined && !isValidTimezone(timezone)) {
        return {
          content: [
            {
              type: "text",
              text: `Invalid timezone: ${timezone}. Use a valid IANA timezone, for example America/New_York.`
            }
          ],
          isError: true
        };
      }

      const timeZone = timezone ?? "UTC";
      const now = new Date();
      const formatted = new Intl.DateTimeFormat("en-GB", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
      }).format(now);

      return {
        content: [
          {
            type: "text",
            text: `Current time in ${timeZone}: ${formatted}`
          }
        ]
      };
    }
  );

  return server;
}

const mcpHandler = createMcpHandler(createMcpServer);

export default {
  async fetch(request: Request, env: unknown, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/mcp") {
      return mcpHandler(request, env, ctx);
    }

    return new Response("learn-mcp-step-01 scaffold", {
      status: 200,
      headers: { "content-type": "text/plain; charset=utf-8" }
    });
  }
};

function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}
