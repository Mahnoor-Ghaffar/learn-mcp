import { describe, expect, it } from "vitest";
import { SELF } from "cloudflare:test";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

// These tests run inside the Workers runtime, so SELF.fetch() reaches the
// Worker's real /mcp route instead of importing the server directly.
function createClient() {
  const client = new Client(
    { name: "step-01-test", version: "0.1.0" },
    // Pin the 2026-07-28 era so each request uses the modern per-request
    // envelope instead of the removed initialize handshake.
    { versionNegotiation: { mode: { pin: "2026-07-28" } } }
  );

  // SELF.fetch sends no Host header, and the handler's DNS-rebinding guard
  // rejects localhost URLs without one. A non-localhost hostname skips that
  // guard, and the path is all the Worker routes on.
  const transport = new StreamableHTTPClientTransport(new URL("http://example.com/mcp"), {
    fetch: (url, init) => SELF.fetch(url, init)
  });

  return { client, transport };
}

describe("stateless MCP server", () => {
  it("keeps 20 concurrent greet calls separate", async () => {
    const { client, transport } = createClient();
    await client.connect(transport);

    try {
      const names = Array.from({ length: 20 }, (_, index) => `caller-${index}`);

      const results = await Promise.all(
        names.map((name) => client.callTool({ name: "greet", arguments: { name } }))
      );

      results.forEach((result, index) => {
        expect(result.isError).toBeFalsy();
        expect(result.content).toEqual([
          { type: "text", text: `Hello, ${names[index]}!` }
        ]);
      });
    } finally {
      await client.close();
    }
  });
});
