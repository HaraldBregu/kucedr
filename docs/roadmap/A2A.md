# 29. Agent-to-agent

Part of the [Roadmap](README.md). Status: proposal, written 2026-12-10.
Kucedr speaks the open A2A protocol: the agent sends a request to a remote agent and listens for
the reply (client), and other agents can call Kucedr's bots (server).

## What exists today

- A remote MCP client with HTTP transport, OAuth and sealed records (`src/main/mcp`), which A2A can
  follow closely: both are JSON-RPC over HTTP with streaming.
- MCP tools become agent tools by prefix (`src/main/agent/tools/mcp`).
- Outbound gates: Privacy Mode (`requireUnrestrictedNetwork` in `src/main/privacy/state.ts`), the
  outbound tool list (`src/main/shield/outbound.ts`), private-address and DNS-rebinding checks
  (`shield/local.ts`, `shield/rebound.ts`) and the leak check (`shield/leaks.ts`).
- Only loopback servers (`src/main/tasks/tasks_hook_serve.ts`, the sign-in callback); no public
  endpoint. A desktop app behind a router cannot be reached from outside on its own.
- Signed messaging over Supabase (`src/main/messaging`).
- No A2A package; none is needed for the client.

## Features

| # | Feature | What the user gets | Builds on | Size |
| --- | --- | --- | --- | --- |
| 29.1 | Remote agents | Add an agent by its URL in Settings; Kucedr reads its agent card, shows its skills and keeps its key or sign-in sealed | `/.well-known/agent-card.json` read after the shield address checks; storage and OAuth as in `src/main/mcp` | M |
| 29.2 | Call a remote agent | The chat agent sends a request to a remote agent as a tool (`a2a__<name>`) and reads the streamed reply; a dropped stream reconnects | JSON-RPC and SSE over `fetch` in `src/main/a2a`, `message/stream`, `tasks/resubscribe`, `tasks/get` | M |
| 29.3 | Remote agent asks back | When the remote agent needs input, the question comes to the user in the chat and the answer continues the same task | 29.2, the ask tool | S |
| 29.4 | Safe outbound calls | Calls stop in Privacy Mode, pass the outbound and leak checks, mark the reply as untrusted, and stop after 30 minutes | `privacy/state.ts`, `shield/outbound.ts`, `shield/leaks.ts` | S |
| 29.5 | Bots reachable by other agents | Bots with A2A access are published in an agent card; another agent sends them a request and gets a streamed reply; each run shows in the bot's chats | [Bots](BOTS.md) (28.3), a loopback A2A server on the `tasks_hook_serve.ts` pattern | L |
| 29.6 | Callers with their own key | Each outside agent gets its own token, made in the bot's settings and kept sealed; an unattended ask is refused and goes to the inbox | 29.5, the keystore | S |

## Open decisions

- **How outside agents reach Kucedr (29.5).** A Supabase relay, a small public endpoint that
  forwards to the app over the existing messaging channel, or a tunnel the user runs (Cloudflare,
  ngrok) in front of the local server. Recommended: the relay; it costs hosting and has to stay up.
  Either way the agent card says the bot answers only while the app runs.
