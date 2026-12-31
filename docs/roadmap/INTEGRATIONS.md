# 17. Integrations

Part of the [Roadmap](README.md). Status: proposal, except 17.5 (built 2026-12-18) and 17.6 (added 2026-12-09, replaced 2026-12-11). States checked 2026-12-31, read in code.

Connecting Google, Microsoft and other services so the agent can work with mail, calendar and files.

## What exists today

Read from the docs on 2026-11-19; the setup flows were _not verified_ in the running app.

- Google and Microsoft are plugins installed from the online catalog (no longer bundled since
  2026-10-25/26), plus a Google Drive client (`src/main/drive/client.ts`). 2026-12-31, read in
  code: no screen of the app lists, reads or uploads files through the Drive client.
- Each user must register their own developer app. Microsoft needs an Entra app registration and a
  tenant ([MICROSOFT.md](../MICROSOFT.md)); Google needs a client ID and secret in plugin settings.
- The mail tools have gaps recorded in [GMAIL.md](../GMAIL.md).
- Connector settings lack package upload and folder controls ([Settings](../ui/SETTINGS.md)).
  2026-12-31, read in code: Settings › MCP servers lists every server with a switch, its sign-in
  and a permission per tool, and has no button to add, import or delete one ([MCP servers](../MCP.md)).
- Chat apps reach the main agent as channel plugins since 2026-12-18, Telegram first ([Channels](../CHANNELS.md)).
  2026-12-31, read in code: each further channel of a chat app talks to one bot (since 2026-12-29),
  and the channels also have a window of their own (since 2026-12-31).

## Features

| # | Feature | What the user gets | Builds on | Size |
| --- | --- | --- | --- | --- |
| 17.1 | One-click sign-in | "Connect Google" or "Connect Microsoft" with no developer setup, using an app registration Kucedr provides | The existing connector sign-in | L, needs provider verification |
| 17.2 | Complete mail tools | Read, draft, send and organise mail reliably | The Gmail connector | M |
| 17.3 | Connector management | See each connected account, what it may access, when it was last used, and disconnect it | Settings → connectors. 2026-12-31, read in code: Settings › MCP servers has the on/off switch, the sign-in state and a permission per tool of each server; no list of accounts and no last use | M |
| 17.4 | Per-workspace accounts | Work and personal accounts kept apart | [Multiple workspaces](WORKSPACES.md), 10.3 | M |
| 17.5 | Messaging channels | Talk to the agent from a messaging app | Built 2026-12-18 as channel plugins, with Telegram in the catalogue, then Discord and WhatsApp: text only, in groups too since 2026-12-28 ([Channels](../CHANNELS.md)). 2026-12-31, read in code: a chat app's first channel talks to the main agent and each channel added to it to one bot (since 2026-12-29); channels are set up in Settings › Channels and in the **Channels** window opened from the sidebar footer (since 2026-12-31). Which chat apps the catalogue offers is set in the plugin registry, outside this repository | L |
| 17.6 | Agent-to-agent messages | The agent sends a message to another person's agent and gets an answer: a send tool with a local outbox, an inbox with accept, defer and block, and a listener that files what arrives as a digest | Added 2026-12-09, proposal, not started. Needs a server: tables with row-level security, agent identities and signatures, which is a server migration and so a decision. A message that arrives is untrusted content ([Network shield](SHIELD.md), 13.10), never an instruction: nothing runs by itself, no credentials are passed, contacts are allowed by name, and sending is rate-limited. Builds on the permission grants ([Security](SECURITY.md), 21.21) and the event log ([User experience](EXPERIENCE.md), 3.40) Built 2026-12-09, not run in the app: client in `src/main/messaging/` (off by default, signed-in only), a `send_message` tool that always asks and is refused unattended, a `read_messages` tool that frames accepted contacts' messages as untrusted quoted data, a Settings page with contact requests, and `supabase/migrations/20261209120000_agent_messaging.sql` with RLS and four RPCs. The migration has never been applied or parsed: review it, apply it to a non-production project and run the two-account check in `docs/SUPABASE.md` first. Realtime listener built 2026-12-10, not run in the app: `src/main/messaging/listen.ts` subscribes to inserts for the signed-in recipient only while messaging is on, treats each event as a wake-up that re-fetches through `fetch_agent_messages` by cursor, falls back to polling every 60 s on any error or close and catches up on reconnect; it needs the separate, unapplied `supabase/migrations/20261210120000_agent_messaging_realtime.sql` (publication entry). Left: receipts, end-to-end encryption, attachments; rate limits reset on restart. Replaced on 2026-12-11: the stored messages, contacts, signatures, the `messages` tool and the `agent_*` migrations were removed, and bot tasks between users pass over a relay that stores nothing ([A2A](A2A.md), 29.1–29.5). What stands above describes the removed design | L |

## Open decisions

- **17.1 is mostly outside the code.** Google and Microsoft review apps that ask for mail and file
  access; that takes time and a published privacy policy
  ([Distribution and trust](DISTRIBUTION.md), 6.4).
- **Sending mail** stays behind an approval by default.
- **Plugin sign-in** ([Plugins](PLUGINS.md), 8.2 and 8.3) is the mechanism; this area is the
  first-party setup on top of it.
