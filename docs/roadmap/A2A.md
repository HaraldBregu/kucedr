# 29. Agent-to-agent

Part of the [Roadmap](README.md). Status: 29.1–29.5 rebuilt 2026-12-11 on a live relay with
nothing stored, checked only against an in-memory relay: not run in the app and not yet on the
server (the migration `20261211180000_agent_relay.sql` has to be applied, and the registry
repository has to exist); the rest is a proposal. States checked 2026-12-31, read in code: nothing
of 29.6–29.12 is in the code; the built part is described in [Bots](../BOTS.md#bot-network).

A Kucedr bot talks to bots that are not on this machine: another Kucedr user's bots, and
third-party agents that speak the open A2A protocol.

Decided 2026-12-11:

- Peers are other Kucedr users' bots and third-party A2A agents.
- Kucedr bots stay on the desktop. They do not run in the cloud.
- **No message is stored in the cloud.** A task and its reply pass through Supabase Realtime as
  broadcasts and are never written to a table. This replaced the mailbox of rows built earlier the
  same day (`agent_messages`, `agent_bots`, contacts, signatures), which is gone.
- **Bots are found in an online registry**, a JSON file in the GitHub repository `bot-registry`
  that the owner edits. A bot is addressed by its id; names and descriptions may repeat.
- Any signed-in user's bot may hand a task to a listed bot, within the limits of 29.4. There is no
  contact approval.
- Plain messages between agents (inbox, outbox, the `messages` tool) are removed.

## The design: a live relay and a public list

A desktop app sits behind a router, so nothing can call it directly. Each signed-in app with the
bot network on listens on the private Realtime channel `agent:<account id>`; a sender posts a
broadcast to the recipient's channel. Two rules on `realtime.messages` say who may use a channel:
an account listens only on its own, any signed-in account may send. Nothing waits anywhere, so a
task reaches a bot only while its owner's app is open: the receiver answers every task for a reachable bot that is within the rate limits of 29.4 at once
with `ack` or `error`, and a sender that hears nothing for 15 seconds fails the job as "not
reachable".

The registry (`src/main/bots/registry.ts`, read from
`raw.githubusercontent.com/Kucedr/bot-registry/main/bots.json`, kept 5 minutes) is a list of:

```json
{
	"id": "<bot id>",
	"name": "Researcher",
	"description": "Finds sources",
	"address": "<owner's account id>"
}
```

The bot dialog showed this entry for a reachable bot, with a copy button, until 2026-12-14; the owner writes it into
the file. The app never writes to the registry.

| Peer                                 | Channel                                                                                  | Why                                      |
| ------------------------------------ | ---------------------------------------------------------------------------------------- | ---------------------------------------- |
| Another Kucedr user's bot            | The live relay, addressed by registry id                                                 | Works behind a router; nothing is stored |
| Third-party agent, Kucedr calls it   | A2A over HTTPS from the app                                                              | Plain outbound calls; no server needed   |
| Third-party agent calls a Kucedr bot | Open: the earlier plan stored the task as a row, which the no-storage decision rules out | See open decisions                       |

All are reached through the one `bot` tool ([Bots](BOTS.md)), and a remote job ends the way a
local one does: the calling chat is woken, or the calling bot gets the report as its next turn.

## What exists today

- The relay (`src/main/messaging`): `relay.ts` (the channel), `service.ts` (validation of what
  arrives, masking of what leaves, rate limits), `wire.ts` (listens while signed in and switched
  on), and a settings page with the switch and the account's address
  (`pages/settings/pages/messaging/Page.tsx`).
- Local bot-to-bot jobs with reporting back (`bots/tools/bot.ts`, `BotHarness.runJob`,
  `BotHarness.notifyCaller`).
- A remote MCP client with HTTP transport, OAuth and sealed records (`src/main/mcp`), which the
  A2A client can follow closely: both are JSON-RPC over HTTP with streaming.
- Outbound gates: Privacy Mode (switched off since 2026-12-04; `requireUnrestrictedNetwork` in
  `src/main/privacy/state.ts`), the outbound tool list (`src/main/shield/outbound.ts`),
  private-address and DNS-rebinding checks (`shield/local.ts`, `shield/rebound.ts`) and the leak
  check (`shield/leaks.ts`).
- Supabase edge functions with shared auth and JSON helpers (`supabase/functions/_shared`).
- No A2A package; none is needed for the client.

## Features

| #     | Feature                           | What the user gets                                                                                                                                                                                                                                                                                                                  | Builds on                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Size |
| ----- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 29.1  | Bots reachable from the network   | A switch per bot, off by default: "Reachable from the network". With it on, the dialog shows the bot's registry entry to copy                                                                                                                                                                                                       | `Bot.online` in `src/shared/bot.ts`; `bots/registry.ts`. Built 2026-12-11. A bot is listed only once the owner adds its entry to the registry file. The switch and the registry entry left the bot form on 2026-12-14; since then only the main chat's `bot` tool sets a bot reachable, and nothing shows the entry to copy. 2026-12-31, read in code: still so; Settings › **Bot network** shows the account's address and still speaks of "a bot you mark as reachable", which only the `bot` tool does (`online`)                                                                                                                                                   | S    |
| 29.2  | Send a task to a network bot      | The main agent or a bot finds a bot with `list` (optionally with a query over name and description) and hands it a task by its id; it hears back when it is done, has failed or has a question. A bot whose owner's app is closed fails after 15 seconds                                                                            | `BotHarness.calls().sendRemote`, a job in `BotHarness.jobs` settled by the reply. Built 2026-12-11: from the main chat the send asks the user first; a bot sends only when it is itself reachable. Since 2026-12-22 the job is kept over a restart and waits up to an hour for its reply; one sent while the app was closed is lost                                                                                                                                                                                                                                                                                                                                    | M    |
| 29.3  | Receive a task from a network bot | A reachable bot runs a task from any signed-in user's bot in the background and sends the result back                                                                                                                                                                                                                               | `BotHarness.remoteMessage`, `BotHarness.runJob` with the caller `remote:<account id>`. Built 2026-12-11: the chat is derived from the sender and its thread (`bots/remote.ts`), so a sender reaches only chats it started; a task for a busy bot gets an error back, and one for a bot that is not reachable gets no answer (since 2026-12-15). 2026-12-31, read in code: a task for a bot that is switched off gets "That bot is disabled by its owner." back                                                                                                                                                                                                         | M    |
| 29.4  | Remote jobs are held back         | A remote job never runs with full access: a tool set to "ask" is denied. The task text is marked as another person's words. One job per bot, 20 tasks a minute per sender and 60 across all senders, and a token ceiling per run cap what strangers can spend. A task that came from another machine cannot be passed on to a third | Built 2026-12-11: `remote` in `bots/engines/model.ts`, a ceiling of 200,000 tokens per run. Since 2026-12-15 a remote job also gets none of the bot's memory, no `bot` tool and no list of the owner's other bots. Since 2026-12-16 it runs no commands (`bash`, `process`): the command sandbox reads files outside the workspace, where a remote job's file tools are refused. Since 2026-12-30 it changes no files either (`write`, `edit`, `patch`) and writes to no chat app (`channels`); it still reads the workspace's files and can answer with them. 2026-12-31, read in code: it also runs without the user profile file, terminals, `notify` and the board | S    |
| 29.5  | Notifications                     | A notice for a task received and a job finished                                                                                                                                                                                                                                                                                     | `notifications/message.ts`. Built 2026-12-11; a finished job wakes the calling chat, which notifies as any reply does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | S    |
| 29.6  | Remote agents                     | Add a third-party agent by its URL in Settings; Kucedr reads its agent card, shows its skills and keeps its key or sign-in sealed                                                                                                                                                                                                   | `/.well-known/agent-card.json` read after the shield address checks; storage and OAuth as in `src/main/mcp`; a section on the messaging settings page                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | M    |
| 29.7  | Call a remote agent               | The `bot` tool lists registered agents and hands them tasks; the reply is streamed or polled; a dropped stream reconnects                                                                                                                                                                                                           | JSON-RPC and SSE over `fetch` in `src/main/a2a`, `message/stream`, `tasks/resubscribe`, `tasks/get`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | M    |
| 29.8  | Remote agent asks back            | When the remote agent needs input, the job waits with the question and the answer continues the same task                                                                                                                                                                                                                           | 29.7, the waiting state of bot jobs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | S    |
| 29.9  | Safe outbound calls               | Calls stop in Privacy Mode (switched off since 2026-12-04), pass the outbound and leak checks, mark the reply as untrusted, and stop after 30 minutes. From the main chat a send to another person's bot asks the user first; in a chat that came from a channel nothing asks                                                       | `privacy/state.ts`, `shield/outbound.ts`, `shield/leaks.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | S    |
| 29.10 | Public bots                       | A second switch per bot, "Public", gives the bot an A2A address and an agent card that says it answers only while its owner's app is running                                                                                                                                                                                        | An edge function `supabase/functions/a2a`; `agent_bots.public`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | L    |
| 29.11 | Tasks from outside agents         | An outside agent sends a task and gets it back as submitted; the app runs the bot under the rules of 29.4 and writes the reply; the caller reads it with `tasks/get` or is told at its push address                                                                                                                                 | A new `a2a_tasks` table with Realtime for the owner, `src/main/a2a/serve.ts`, a function that posts the settled task to the caller's push URL after the private-address checks                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | L    |
| 29.12 | Callers with their own key        | Each outside agent gets its own token, made in the bot dialog, shown once and stored hashed; it can be revoked. Per-token rate limit, a request size cap, tasks expire after 7 days unanswered                                                                                                                                      | A new `a2a_tokens` table, 29.10                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | S    |

Order: 29.1–29.5 (Kucedr to Kucedr), then 29.6–29.9 (calling third-party agents), then
29.10–29.12 (the public side). Each group is usable on its own.

## Checks

- **29.1–29.5.** Two accounts on two machines, B's bot reachable and in the registry. A's main
  chat finds it with `list` and sends it a task; B's bot runs it and A's chat is woken with the
  reply. With B's app closed the job fails after 15 seconds. A task for a bot that is not
  reachable is refused. A third account cannot join `agent:<B>`. After the exchange no table in
  Supabase has a new row. A remote task that needs an "ask" tool is denied.
- **29.6–29.9.** The a2a-samples hello-world agent run locally: the main chat hands it a task
  through the `bot` tool, the reply wakes the chat, and an input-required round trip works.
- **29.10–29.12.** With the a2a CLI and a token, send a task to a public bot: it returns
  submitted, the app runs it, `tasks/get` returns the reply and the push address receives it. With
  the app closed the task stays submitted. A revoked token is refused.

## Open decisions

- **Messages are not encrypted end to end.** Supabase does not store a task but can read it on
  the way. Sealing bodies to a key in the registry entry would close that.
- **The sender of a task is not proven.** A task carries the account id its sender states; there
  are no signatures any more. A reply is matched by the thread id only the two sides know, so it
  cannot be forged without it, but a block list of senders would be trivial to get around and is
  not built. The defences are the bot's switch, one job per bot, the token ceiling and the rate
  limits. Signed sender ids are the fix if abuse appears.
- **The registry is edited by hand.** Self-service listing (a pull request flow, or the app
  writing its own entry) is not planned.
- **29.10–29.12 need a new design.** They stored outside agents' tasks as rows (`a2a_tasks`),
  which the no-storage decision rules out; an outside agent would have to be answered while it
  waits on an open connection.
- **The relay has to stay up.** 29.10 adds a public endpoint that can be abused. Rate limits and
  tokens are planned; monitoring is not.
- **Applying migrations.** The migrations and edge functions are written with the features;
  applying them to the Supabase project stays with the owner.
