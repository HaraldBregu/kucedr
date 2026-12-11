# 29. Agent-to-agent

Part of the [Roadmap](README.md). Status: 29.1–29.5 built 2026-12-11, not run in the app and not
yet on the server (the migration `20261211120000_agent_bots.sql` has to be applied); the rest is a
proposal.

A Kucedr bot talks to bots that are not on this machine: another Kucedr user's bots, and
third-party agents that speak the open A2A protocol.

Decided 2026-12-11:

- Peers are other Kucedr users' bots and third-party A2A agents.
- Kucedr bots stay on the desktop. They do not run in the cloud.
- The server side is Supabase, with notifications. Outside agents reach a bot through a relay
  there, not through a tunnel the user runs.

## The design: one mailbox in Supabase, two ways in

A desktop app sits behind a router and is often closed, so nothing can call it directly. Every
message is a row in Supabase; the app is woken over Realtime when it is open and picks the rows up
when it is not.

| Peer | Channel | Why |
| --- | --- | --- |
| Another Kucedr user's bot | The existing signed messaging, with a bot name on each message | Works behind a router and while one side is closed; signatures and contact approval are already there |
| Third-party agent, Kucedr calls it | A2A over HTTPS from the app | Plain outbound calls; no server needed |
| Third-party agent calls a Kucedr bot | A Supabase edge function that speaks A2A and stores the task as a row | The only public endpoint; A2A tasks are asynchronous by design, so "submitted, answered later" is valid protocol |

All three are reached through the one `bot` tool ([Bots](BOTS.md)), and a remote job ends the way
a local one does: the calling chat is woken, or the calling bot gets the report as its next turn.

## What exists today

- Signed messaging between accounts for the main agent (`src/main/messaging`, migration
  `20261209120000_agent_messaging.sql`): one handle per account, ed25519 signatures, contact
  approval (pending, accepted, blocked), rate limits, a queued outbox, a Realtime wake
  (`messaging/realtime.ts`) and a settings page (`pages/settings/pages/messaging/Page.tsx`).
- Local bot-to-bot jobs with reporting back (`agent/tools/bots/bot.ts`, `Agent.runBotJob`,
  `Agent.notifyBotCaller`).
- A remote MCP client with HTTP transport, OAuth and sealed records (`src/main/mcp`), which the
  A2A client can follow closely: both are JSON-RPC over HTTP with streaming.
- Outbound gates: Privacy Mode (`requireUnrestrictedNetwork` in `src/main/privacy/state.ts`), the
  outbound tool list (`src/main/shield/outbound.ts`), private-address and DNS-rebinding checks
  (`shield/local.ts`, `shield/rebound.ts`) and the leak check (`shield/leaks.ts`).
- Supabase edge functions with shared auth and JSON helpers (`supabase/functions/_shared`).
- No A2A package; none is needed for the client.

## Features

| # | Feature | What the user gets | Builds on | Size |
| --- | --- | --- | --- | --- |
| 29.1 | Bots reachable by contacts | A switch per bot, off by default: "Reachable by my contacts' bots". Online bots are published to accepted contacts only | `Bot.online` in `src/shared/bot.ts`; a new `agent_bots` table with row-level security; `bots/published.ts`. Built 2026-12-11: the switch is in the bot dialog, and the list is sent again whenever it changes | S |
| 29.2 | Send a task to a contact's bot | The main agent or a bot hands a task to `name@handle` through the `bot` tool and hears back when it is done, has failed or has a question. Works while the other side is closed: the task waits | `agent_messages` gains `kind`, `sender_bot` and `recipient_bot`, covered by the signature (`messaging/canonical.ts`); the body limit rises to 32,000; a job in `Agent.botJobs` settled by the reply. Built 2026-12-11: from the main chat the send asks the user first; a bot sends only when it is itself reachable. A reply that arrives after a restart finds no job and is dropped | M |
| 29.3 | Receive a task from a contact's bot | An online bot runs a task from an accepted contact in the background and sends the result back | `Agent.remoteBotMessage` called from `service.ts` `pull()`, `Agent.runBotJob` with the caller `remote:<handle>`. Built 2026-12-11: the chat is derived from the contact and its thread (`bots/remote.ts`), so a contact reaches only chats it started; a task for a bot that is not reachable or is busy gets an error back | M |
| 29.4 | Remote jobs are held back | A remote job never runs with full access: a tool set to "ask" is denied. The task text is marked as another person's words. One job per bot, a receive limit per contact and a token ceiling per run cap what a contact can spend. A task that came from another machine cannot be passed on to a third | Built 2026-12-11: `botRemote` in `runner/run_stream.ts`, a ceiling of 200,000 tokens per run. Left: a denied tool is told to the bot but not recorded in the inbox | S |
| 29.5 | Notifications | A notice for a task received, a job finished and a contact request. Messages that arrive while the app is closed are picked up at the next start | The `message.received` event, `notifications/message.ts`. Built 2026-12-11 for a contact request, a message and a task received; a finished job wakes the calling chat, which notifies as any reply does | S |
| 29.6 | Remote agents | Add a third-party agent by its URL in Settings; Kucedr reads its agent card, shows its skills and keeps its key or sign-in sealed | `/.well-known/agent-card.json` read after the shield address checks; storage and OAuth as in `src/main/mcp`; a section on the messaging settings page | M |
| 29.7 | Call a remote agent | The `bot` tool lists registered agents and hands them tasks; the reply is streamed or polled; a dropped stream reconnects | JSON-RPC and SSE over `fetch` in `src/main/a2a`, `message/stream`, `tasks/resubscribe`, `tasks/get` | M |
| 29.8 | Remote agent asks back | When the remote agent needs input, the job waits with the question and the answer continues the same task | 29.7, the waiting state of bot jobs | S |
| 29.9 | Safe outbound calls | Calls stop in Privacy Mode, pass the outbound and leak checks, mark the reply as untrusted, and stop after 30 minutes. From the main chat a send to another person's bot asks the user first | `privacy/state.ts`, `shield/outbound.ts`, `shield/leaks.ts` | S |
| 29.10 | Public bots | A second switch per bot, "Public", gives the bot an A2A address and an agent card that says it answers only while its owner's app is running | An edge function `supabase/functions/a2a`; `agent_bots.public` | L |
| 29.11 | Tasks from outside agents | An outside agent sends a task and gets it back as submitted; the app runs the bot under the rules of 29.4 and writes the reply; the caller reads it with `tasks/get` or is told at its push address | A new `a2a_tasks` table with Realtime for the owner, `src/main/a2a/serve.ts`, a function that posts the settled task to the caller's push URL after the private-address checks | L |
| 29.12 | Callers with their own key | Each outside agent gets its own token, made in the bot dialog, shown once and stored hashed; it can be revoked. Per-token rate limit, a request size cap, tasks expire after 7 days unanswered | A new `a2a_tokens` table, 29.10 | S |

Order: 29.1–29.5 (Kucedr to Kucedr), then 29.6–29.9 (calling third-party agents), then
29.10–29.12 (the public side). Each group is usable on its own.

## Checks

- **29.1–29.5.** Two accounts on two machines, contact accepted. A's main chat sends a task to
  `researcher@<B>`; B's bot runs it and A's chat is woken with the reply. The same with B's app
  closed, then opened. A task for a bot that is not online, and one from a non-contact, are
  refused. A remote task that needs an "ask" tool is denied and shows in B's inbox.
- **29.6–29.9.** The a2a-samples hello-world agent run locally: the main chat hands it a task
  through the `bot` tool, the reply wakes the chat, and an input-required round trip works.
- **29.10–29.12.** With the a2a CLI and a token, send a task to a public bot: it returns
  submitted, the app runs it, `tasks/get` returns the reply and the push address receives it. With
  the app closed the task stays submitted. A revoked token is refused.

## Open decisions

- **Message bodies are signed but not encrypted.** Supabase can read task text. Recommended: ship
  29.1–29.5 as is, then seal bodies to the recipient's key (an X25519 key beside the ed25519 one)
  before 29.10. It should be decided before real users exchange tasks.
- **Handles are unreadable** (`a` plus 15 hex characters). A chosen handle or a local nickname for
  a contact would make `researcher@<handle>` usable. Not planned yet.
- **The relay has to stay up.** 29.10 adds a public endpoint that can be abused. Rate limits and
  tokens are planned; monitoring is not.
- **Applying migrations.** The migrations and edge functions are written with the features;
  applying them to the Supabase project stays with the owner.
