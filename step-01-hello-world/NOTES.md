https://learn-mcp-step-01.nexamindai.workers.dev/mcp

# Step 01: Hello World — Remote MCP Server Notes

## Project overview

This project is a minimal remote MCP server built as Step 01 of the CCDV-F Bootcamp. It establishes the foundation for the Stockroom ecommerce MCP App. It runs on Cloudflare Workers and exposes an MCP endpoint at `/mcp`. The server provides two small tools, `greet` and `get_time`, so a model can call a tool and return a result in Claude or ChatGPT.

- **Worker name:** `learn-mcp-step-01`
- **Runtime:** Cloudflare Workers
- **MCP endpoint:** `/mcp`
- **Authentication:** none in Step 01
- **Live MCP URL:** https://learn-mcp-step-01.nexamindai.workers.dev/mcp

## Architecture

- **MCP SDK v2**, using Cloudflare's stateless `createMcpHandler` from `agents/mcp/server` (not the deprecated `McpAgent` class).
- The handler is created **once** when the Worker starts.
- The handler calls a factory for **every request**, and the factory returns a **fresh `McpServer`** with the tools registered.
- Nothing about a request is stored in module scope, so any request can be answered by any Worker instance. This is what "stateless" means here.
- The Worker routes requests whose pathname is `/mcp` to the MCP handler.

## Available tools

| Tool | Input | Output |
| --- | --- | --- |
| `greet` | `name` (required string) | A friendly greeting such as `Hello, Ayesha!` |
| `get_time` | `timezone` (optional IANA timezone, for example `Asia/Karachi`; defaults to UTC) | The current date and time in that timezone |

Both tools are read-only. `get_time` returns an error message when the timezone is not valid.

## Setup

Run these commands from inside `step-01-hello-world/` in a Windows Command Prompt (`cmd`):

```cmd
npm install
```

This installs the pinned dependencies. Node.js 20 or later is required.

## Local testing

Start the local Worker:

```cmd
npm run dev
```

The local MCP endpoint is then `http://localhost:8787/mcp`.

Check the TypeScript types and run the automated tests:

```cmd
npm run typecheck
npm test
```

`npm run typecheck` runs `wrangler types && tsc`. `npm test` runs Vitest inside the Workers runtime.

Open the MCP Inspector against the local server:

```cmd
npx @modelcontextprotocol/inspector --server-url http://localhost:8787/mcp --transport http
```

In the Inspector, initialize the connection and call both tools. Stop the dev server with `Ctrl+C` when you are finished.

## Deployment

Deploy the Worker to your own Cloudflare account:

```cmd
npm run deploy
```

Wrangler prints the public URL after a successful deploy. For this project it is:

```
https://learn-mcp-step-01.nexamindai.workers.dev/mcp
```

Use that URL when connecting the server to Claude or ChatGPT.

## Verification results

- **TypeScript typecheck:** passed.
- **Automated Vitest test:** passed; 20 concurrent `greet` requests were verified, each returning its own name.
- **Local MCP Inspector:** initialization and both tools passed.
- **Live Cloudflare deployment:** successful.
- **Live MCP Inspector:** connected; both tools passed.
- **ChatGPT:** connected without authentication; `greet` and `get_time` (with `Asia/Karachi`) passed.
- **Claude:** Claude connector connected successfully. `greet` returned `Hello, Mahnoor Abdul Ghaffar!`, and `get_time` with timezone `Asia/Karachi` returned `03/12/2026, 00:00:36`.

## Remaining tasks

- [x] Test the live server in Claude (claude.ai or Claude Desktop) and call `greet` and `get_time`.
- [x] Save a screenshot of the ChatGPT test as `chatgpt.png` in this folder.
- [x] Save a screenshot of the Claude test as `claude.png` in this folder.
- [ ] Crop out anything private before committing the screenshots.
- [ ] Review the changes and commit them in GitHub Desktop.
- [ ] Tag the commit `step-01-done` and push the tag to your fork.
- [ ] Submit the fork URL and the live `/mcp` URL through the bootcamp form.
