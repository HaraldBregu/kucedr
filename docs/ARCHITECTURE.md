# Application Architecture

Kucedr is an Electron desktop application with a React interface and a main-process agent.
This reference describes the current checkout; see [Development](DEVELOPMENT.md) for commands,
[Providers](PROVIDERS.md) for model integrations, and [Plugins](PLUGINS.md) for plugins and their apps.

## Process and service boundaries

| Layer | Responsibility | Source |
| --- | --- | --- |
| Main entry and runtime | Single-instance lock, account and plugin links, lifecycle, tray, shortcuts, scheduling, shutdown | `src/main/index.ts`, `src/main/runtime.ts` |
| Composition root | Creates the agent, bot, coding, voice, app, account, cloud-record, backup, terminal, and window services | `src/main/bootstrap.ts` |
| Main IPC | Registers operations and validates access to privileged services | `src/main/ipc` |
| Preload | Exposes typed capabilities through Electron context bridges | `src/preload/index.ts` |
| Renderer | React pages, settings, chat, voice, localization, and interaction state | `src/renderer/src` |
| Shared contracts | Types, IPC channel names, and serialization shared across processes | `src/shared` |
| Bots | The bots' own harness, apart from the main agent's; see [Bots](#bots) | `src/main/bots` |
| Agents daemon | Runs bots' terminal programs and coding-agent turns apart from the app (not on Windows) | `src/main/daemon` |
| Utility processes | Run coding-agent SDK turns, channels, and the backup and vector database scripts outside the main process | `src/main/coding/host/worker.ts`, `src/main/channels/start.ts`, `src/main/backup/fork.ts`, `src/main/database/fork.ts` |

The renderer invokes preload methods rather than importing Node filesystem or provider SDKs.
Main services publish state through the event bus and IPC. Window closure cancels associated
chats and voice activity. Shutdown stops terminals and agent work, closes windows,
settles backup operations, and then destroys the cloud-record and account services. What bots do in the
agents daemon outlives the app and is followed again at the next start; see
[Agents daemon](TERMINAL.md#agents-daemon).

## Agent execution

`src/main/agent/chats.ts` coordinates sessions, run admission, cancellation, and streamed responses;
`src/main/agent/agent.ts` builds the main agent on it, with channel chats and scheduled tasks. The
runner in `src/main/agent/runner` builds model context and dispatches available tools. Main
conversations, scheduled tasks, subagents, and voice sessions have explicit session categories and
scheduling priorities; a channel conversation is a main one.
[Agent state, hooks and modes](AGENT_STATE.md) is an earlier review of run state; agent modes have been
removed since.

Tools live under `src/main/agent/tools`; provider-specific text, speech, image, audio, video,
embedding, and realtime adapters live under `src/main/models`. MCP servers provide additional
tools and skills contribute reusable instructions.
Coding has a separate service under `src/main/coding`.

A chat of the main agent can run on a coding agent in place of a model: `harness` beside the chat's
model in its `info.json`, and beside the default model for new chats. `src/main/agent/coded.ts`
builds such a run on the engine the bots use, `src/main/agent/runner/coding.ts`. The agent answers
with its own tools in the workspace's files, and the main agent's own tools (`bot`, `plugin_tool`,
`workspace`) reach it over the app's loopback hook server. A call of one of those goes through
`runToolCall` as a model's does, so the tool settings, the approval in the chat and the plugin hooks
apply. Anonymous chats, chats in a sealed case, subagents and voice stay on a model; the channel that
talks to the main agent and a background task can have a coding agent of their own, outside a sealed
case. A task gets neither the profile files nor the memory there, as on a model.

Permissions and command sandboxing are enforced by `src/main/agent/permissions` and
`src/main/agent/sandbox.ts`. A tool being installed does not imply unrestricted filesystem or
command access. The terminal service is a separate typed IPC capability; see
[Terminal IPC Architecture](TERMINAL.md).

## Bots

The bots have a harness of their own, `src/main/bots/harness.ts`, apart from the main agent's. It
holds everything a bot runs with: its chats and memory, a queue of the bots' own, the tools, MCP
tools and skills picked for each bot, the work handed to them and between them, their background
tasks and the listeners that start those (`src/main/bots/listeners`). A bot has no type (since
2026-12-28): it has a default model, and each chat keeps what answers in it. A chat whose `info.json`
names a program is a terminal; one whose saved model names a coding agent (`model.harness`) runs on
that agent; every other runs on the bot's model. Whoever starts the chat decides: the main agent or a
bot with `harness` in a send, a background task with its own `harness`, or the user in the chat's
model list. Each way is an engine, `model` and `terminal` in `src/main/bots/engines` and `coding` in
`src/main/agent/runner/coding.ts`, which the main agent runs on too:

| Engine     | The chat runs on                                                 | Tools                                                                           |
| ---------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `model`    | A model, through the shared run loop                             | Those picked for the bot, one tool per action                                   |
| `coding`   | A coding agent through its SDK, one turn at a time               | The agent's own, and the app's bot tools (`src/main/agent/runner/offer.ts`)     |
| `terminal` | A coding agent's own program in a terminal, one program per chat | The program's own, and the app's bot tools through an MCP server or a plugin     |

- **The app's bot tools** are one set for all three (`src/main/bots/tools/own.ts`): the other bots
  (`bot_send` and the rest, which every bot has whatever was picked for it), `terminal_open` and `terminal_stop` for terminals of its own, `caller` for
  whoever handed the bot its task, and in a chat with the user `setup` for its background tasks. Coding agents reach them over the app's loopback hook server, each
  chat with a token of its own (`src/main/bots/tools/serve.ts`).
- **Messages between bots** return at once. The reply, a question or a permission request comes back as
  a message in the sender's own chat; for a terminal it is typed into the program once that is idle.
- **A terminal a bot opens** (`src/main/bots/tools/terminal.ts`) is a job the bot is its own caller of: the
  result, a failure or a question comes back in the chat that opened it. The program works as the bot and
  changes files and runs commands without asking (`opened` in `src/main/bots/engines/terminal.ts`), whatever
  the bot's own permissions are; in plan it only reads. A bot reaches only terminals it opened itself, at most four at work.
- **What a terminal does** is told by the program itself (`src/main/terminal/listen.ts` and one file
  per program): a turn's start and end, each command with its exit code, and anything that waits for
  the user. These become the work events that start other bots' tasks (`src/main/events`).

The main agent leads the bots through one tool and knows them only as `Staff`
(`src/main/agent/staff.ts`). Lint keeps the two apart: `src/main/agent` imports nothing from
`src/main/bots`, and the bots do not import the main agent. Both build on `Chats`
(`src/main/agent/chats.ts`) and on the run loop in `src/main/agent/runner`, which takes what an agent
brings as `RunParts`, and they share the locks on files and chats and the sandbox. Windows, settings and
wakes reach a chat through `src/main/chats.ts`, which picks the harness the chat belongs to.

## Knowledge, memory, and RAG

The profile files `IDENTITY.md`, `SOUL.md`, and `USER.md` live in `~/.kucedr/system` and go into the
prompt of the main agent's chats. A first run also writes `BOOTSTRAP.md`, a one-time setup workflow, to
the default workspace folder; it is not put in the prompt, and the `profile` tool deletes it when setup is
complete.

The standalone memory module stores its configuration and UUID-named Markdown run snapshots and
consolidated `MEMORY.md` under `~/.kucedr/memory`; the memory processor reads these snapshots instead of
the session store. Each bot has a memory of its own in `memory/bots/<id>`. Conversation history and memory
remain separate from the searchable RAG index.

RAG configuration selects source folders, an embedding provider/model, a vector database, and
an index name. Indexing validates source paths, skips symlinks and files that hold credentials, reads
bounded text from UTF-8, HTML, PDF, and Office files, and chunks it with exact source ranges and bounded
overlap. Local SQLite is available independently of remote databases. Embedding access requires recipient-bound consent;
remote mirroring separately requires consent for plaintext chunks, paths, and vectors.

`rag_index.ts` reuses unchanged source embeddings, optionally uploads a remote generation, and atomically maintains the local SQLite
index. `rag_search.ts` embeds up to three phrasings of a query, ranks local chunks by vector and by
keyword, and merges the rankings, returning source paths, line ranges, checksums, timestamps, text, and
scores. The `knowledge` tool returns these results as evidence, or an explicit limitation/abstention when disabled or empty. Local vector
search therefore still involves the selected embedding service for each query. The current
tool is not an automatic cited-wiki compiler. Provider adapters preserve input order, use document/query task modes, reject malformed vectors and silent truncation, and bound request batches. Published manifests track embedding recipients and source folders separately for each index; searches reject stale selections. Manual and cron runs use one cancellable coordinator with status and timezone-aware scheduling while the app is running.

## Local data

The application profile defaults to `~/.kucedr` on all platforms, resolved from the user's home
directory. `KUCEDR_E2E_DATA_ROOT` overrides it for isolated tests. Electron runtime data such as
Chromium state and crash dumps uses Electron's own platform-specific paths. An app run from the
repository uses `~/.kucedr_debug` and a `Kucedr_debug` folder for its Electron runtime data instead,
so it shares neither data nor the single-instance lock with an installed app.

| Profile path | Purpose |
| --- | --- |
| `settings/` | App, agent, bot, channel, task, account, workspace, and permission settings |
| `providers/` | Provider manifests the user adds, and saved model, database, search, and storage settings |
| `plugins/` | Installed plugins and their settings |
| `mcp/` | Configured MCP servers, local server folders, and the known tools of each server |
| `system/` | Profile files: `IDENTITY.md`, `SOUL.md`, and `USER.md` |
| `memory/` | Memory configuration, run snapshots, processing state, `MEMORY.md`, and each bot's memory |
| `workspace/` | Folder of the default workspace, the agent's working directory; other workspaces use a folder the user picks |
| `sessions/` | Conversation/session persistence |
| `attachments/` | Attached files with no path of their own, such as pasted images, until their chat is deleted |
| `agents/` | Socket and token of the agents daemon |
| `coder/` | Coding-agent projects and sessions, and each agent's own home and sign-in, except Claude's account sign-in on macOS, which is in the Keychain, and the sign-ins OpenCode shares with the `opencode` command |
| `terminal/` | Files that connect terminal programs to the app |
| `browser/` | Browser pane tabs, history, bookmarks, and saved passwords, with a folder per workspace |
| `skills/` | Installed skill instructions |
| `apps/` | Managed application files and per-app data |
| `library/` | Default generated media, recordings, browser screenshots/PDFs, and imported files |
| `rag/` | Knowledge configuration and `vectors.sqlite`, the local vectors and source records |
| `storage/` | Folder backup settings and state |
| `proposals/` | File changes a scheduled task proposes, until they are accepted or discarded |
| `sealed/<id>/` | A sealed case's own memory, knowledge index, library, and case log |
| `logs/` | App log and run, tool, and event records |
| `cache/` | Fetched model lists |
| `sandbox/`, `readonly/` | Temporary files of sandboxed commands |

Model, database, and search API keys are encrypted with secure device storage in
`providers/settings.json`, or in `plugins/settings.json` for a provider whose plugin has a key
setting; keys saved as entered by earlier versions are encrypted the first time
they are read. Storage secret keys use secure device storage. Account sessions are encrypted when secure
storage is available, otherwise retained only in memory. Chats, memory, and other parts of the profile
are encrypted on the device by default, but not all of it: see
[Data on this device](../SECURITY.md#data-on-this-device) for what is covered and
[Account and Cloud Architecture](CLOUD.md) for account binding and backup scope.

## Account, backup, and external services

Account authentication and cloud records use provider-neutral ports with Supabase adapters in
`src/main/cloud`. Their environment configuration belongs to the distributor/main process.
Folder backup (`src/main/backup`) independently runs a `STORAGE` plugin script against the storage
provider the user selected, S3-compatible with the bundled script; account sign-in is not required.
A backup deletes stored files that are gone from their folder, and a restore keeps unmatched local
files; neither is bidirectional synchronization. Vector database configuration belongs to RAG and
does not configure folder backups.

## Plugins, embedded apps, and website

Plugins bring apps, MCP servers, providers, skills, scripts, themes, and channels.
`src/main/plugins` installs them from the plugin catalogue or a folder and lists what each one
contributes; only `bootstrap` and `kucedr` ship with the app. See [Plugins](PLUGINS.md).

Managed apps are discovered and loaded by `src/main/apps`. Registered external debug folders
execute from their selected location rather than being copied into managed storage. App entry
validation and resource protocols constrain file access; installed apps keep their own data. The
bridge an app can call is described in [Apps](APPS.md).

The website is developed and released from its own repository,
[kucedr-web](https://github.com/HaraldBregu/kucedr-web).

## Security boundaries

Window defaults enable sandboxing, context isolation, and web security, and disable Node
integration. Main IPC has trusted-renderer checks for sensitive operations. App resource loading
validates entry paths and containment; navigation is constrained by the window factory. Agent
file/command operations apply their own permission checks and sandbox policy.

External services receive the data needed by configured capabilities, including prompts,
attachments, tool arguments, embedding text, and selected backup files. RAG consent and account
sign-in are distinct controls. The hosted account backend must enforce ownership and private
storage policies independently of client checks; see [Supabase](SUPABASE.md) and
[Security policy](../SECURITY.md).

## Maintenance checks

Verify architecture changes across main services, shared contracts, preload bridges, IPC, and
renderer consumers. Run the relevant tests and `npm run typecheck:app` for code changes.
Documentation-only changes should verify source references and relative links. Checks and releases
run in one workflow, `.github/workflows/pipeline.yml`.
