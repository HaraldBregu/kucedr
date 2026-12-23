# Application Architecture

Kucedr is an Electron desktop application with a React interface and a main-process agent.
This reference describes the current checkout; see [Development](DEVELOPMENT.md) for commands,
[Providers](PROVIDERS.md) for model integrations, and [Plugins](PLUGINS.md) for plugins and their apps.

## Process and service boundaries

| Layer                  | Responsibility                                                                                | Source                                     |
| ---------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Main entry and runtime | Single-instance lock, auth deep links, lifecycle, tray, shortcuts, scheduling, shutdown       | `src/main/index.ts`, `src/main/runtime.ts` |
| Composition root       | Creates agent, coding, account, cloud-record, storage, terminal, window, and channel services | `src/main/bootstrap.ts`                    |
| Main IPC               | Registers operations and validates access to privileged services                              | `src/main/ipc`                             |
| Preload                | Exposes typed capabilities through Electron context bridges                                   | `src/preload/index.ts`                     |
| Renderer               | React pages, settings, chat, voice, localization, and interaction state                       | `src/renderer/src`                         |
| Shared contracts       | Types, IPC channel names, and serialization shared across processes and SDK                   | `src/shared`                               |
| Bots                   | The bots' own harness, apart from the main agent's; see [Bots](#bots)                         | `src/main/bots`                            |
| Agents daemon          | Runs bots' terminal programs and coding-agent turns apart from the app (not on Windows)        | `src/main/daemon`                          |

The renderer invokes preload methods rather than importing Node filesystem or provider SDKs.
Main services publish state through the event bus and IPC. Window closure cancels associated
agent/coding work and voice activity. Shutdown stops terminals and agent work, closes windows,
settles backup operations, and then destroys cloud/account/channel services. What bots do in the
agents daemon outlives the app and is followed again at the next start; see
[Agents daemon](TERMINAL.md#agents-daemon).

## Agent execution

`src/main/agent/agent.ts` coordinates sessions, run admission, cancellation, tasks, goals, and
streamed responses. The runner in `src/main/agent/runner` builds model context and dispatches
available tools. Main conversations, channel conversations, scheduled tasks, health runs,
subagents, and voice sessions have explicit session categories and scheduling priorities.
[Agent state, hooks and modes](AGENT_STATE.md) reviews run state and modes and proposes their refactor.

Tools live under `src/main/agent/tools`; provider-specific text, speech, image, audio, video,
embedding, and realtime adapters live under `src/main/models`. MCP servers provide additional
tools and skills contribute reusable instructions.
Coding has a separate service under `src/main/coding`.

Permissions and command sandboxing are enforced by `src/main/agent/permissions` and
`src/main/agent/sandbox.ts`. A tool being installed does not imply unrestricted filesystem or
command access. The terminal service is a separate typed IPC capability; see
[Terminal IPC Architecture](TERMINAL.md).

## Bots

The bots have a harness of their own, `src/main/bots/harness.ts`, apart from the main agent's. It
holds everything a bot runs with: its chats and memory, a queue of the bots' own, the tools, MCP
tools and skills picked for each bot, the work handed to them and between them, their background
tasks and the listeners that start those (`src/main/bots/listeners`). There are two types of bot, on a
model and on a coding agent (`Bot.harness`), and either can have terminals. The chat decides, not the
bot: one whose `info.json` names a program is a terminal, every other runs on what the bot runs on.
Each way is an engine in `src/main/bots/engines`:

| Engine     | The chat runs on                                                 | Tools                                                                           |
| ---------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `model`    | A model, through the shared run loop                             | Those picked for the bot, one tool per action                                   |
| `coding`   | A coding agent through its SDK, one turn at a time               | The agent's own, and the app's bot tools (`src/main/bots/tools/host.ts`)        |
| `terminal` | A coding agent's own program in a terminal, one program per chat | The program's own, and the app's bot tools through an MCP server or a plugin     |

- **The app's bot tools** are one set for all three (`src/main/bots/tools/own.ts`): the other bots
  (`bot_send` and the rest), `terminal_open` and `terminal_stop` for terminals of its own, `caller` for
  whoever handed the bot its task, and in a chat with the user `setup` for its background tasks. Coding agents reach them over the app's loopback hook server, each
  chat with a token of its own (`src/main/bots/tools/serve.ts`).
- **Messages between bots** return at once. The reply, a question or a permission request comes back as
  a message in the sender's own chat; for a terminal it is typed into the program once that is idle.
- **A terminal a bot opens** (`src/main/bots/tools/terminal.ts`) is a job the bot is its own caller of: the
  result, a failure or a question comes back in the chat that opened it. The program works as the bot and
  always asks the user before it writes or runs anything (`asks` in `src/main/terminal/bot.ts`), whatever
  the bot's own permissions are. A bot reaches only terminals it opened itself, at most four at work.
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

Workspace instruction files include `AGENTS.md`, `BOOTSTRAP.md`, `HEALTH.md`, `IDENTITY.md`,
`SOUL.md`, and `USER.md`. The standalone memory module stores its configuration and
UUID-named Markdown run snapshots and consolidated `MEMORY.md` under `~/.kucedr/memory`; the memory processor reads these snapshots instead of the session store. Conversation history and memory remain separate from the
searchable RAG index.

RAG configuration selects source folders, an embedding provider/model, a vector database, and
an index name. Indexing validates source paths, rejects symlinks and unsafe content, reads
bounded UTF-8 text, and chunks it with exact source ranges and bounded overlap. Local SQLite is
available independently of remote databases. Embedding access requires recipient-bound consent;
remote mirroring separately requires consent for plaintext chunks, paths, and vectors.

`rag_index.ts` reuses unchanged source embeddings, optionally uploads a remote generation, and atomically maintains the local SQLite
index. `rag_search.ts` embeds the query and searches local vectors, returning source paths,
line ranges, checksums, timestamps, text, and scores. The `knowledge` tool returns these
results as evidence, or an explicit limitation/abstention when disabled or empty. Local vector
search therefore still involves the selected embedding service for each query. The current
tool is not an automatic cited-wiki compiler. Provider adapters preserve input order, use document/query task modes, reject malformed vectors and silent truncation, and bound request batches. Published manifests track embedding recipients and source folders separately for each index; searches reject stale selections. Manual and cron runs use one cancellable coordinator with status and timezone-aware scheduling while the app is running.

## Local data

The application profile defaults to `~/.kucedr` on all platforms, resolved from the user's home
directory. `KUCEDR_E2E_DATA_ROOT` overrides it for isolated tests. Electron runtime data such as
Chromium state and crash dumps uses Electron's own platform-specific paths. An app run from the
repository uses `~/.kucedr_debug` and a `Kucedr_debug` folder for its Electron runtime data instead,
so it shares neither data nor the single-instance lock with an installed app.

| Profile path         | Purpose                                                                    |
| -------------------- | -------------------------------------------------------------------------- |
| `settings/`          | App, agent, RAG, task, account, and integration configuration              |
| `providers/`         | Provider manifests and saved model, database, search, and storage settings |
| `memory/`            | Memory configuration, run snapshots, processing state, and `MEMORY.md`     |
| `workspace/`         | Default agent working directory and personalization Markdown files         |
| `sessions/`          | Conversation/session persistence                                           |
| `agents/`            | Socket and token of the agents daemon                                      |
| `skills/`            | Installed skill instructions                                               |
| `apps/`              | Managed application files and per-app data                                 |
| `library/`           | Default generated media, recordings, browser screenshots/PDFs, and imported files |
| `rag/vectors.sqlite` | Local RAG vectors and source records                                       |

Model, database, and search API keys are encrypted with secure device storage in
`providers/settings.json`; keys saved as entered by earlier versions are encrypted the first time
they are read. Storage secret keys use secure device storage. Account sessions are encrypted when secure
storage is available, otherwise retained only in memory. Do not assume the entire profile is
encrypted. See [Account and Cloud Architecture](CLOUD.md) for account binding and backup scope.

## Account, backup, and external services

Account authentication and cloud records use provider-neutral ports with Supabase adapters in
`src/main/cloud`. Their environment configuration belongs to the distributor/main process.
Folder backup independently uses a user-selected S3-compatible provider through
`src/main/storage`; account sign-in is not required. Backup and restore retain unmatched files
and are not bidirectional synchronization. Vector database configuration belongs to RAG and
does not configure folder backups.

## Embedded apps, SDK, CLI, and website

Managed apps are discovered and loaded by `src/main/apps`. Registered external debug folders
execute from their selected location rather than being copied into managed storage. App entry
validation and resource protocols constrain file access; installed apps keep their own data.

The SDK in `packages/sdk` exposes typed embedded bridges and a separate `connect()` HTTP client.
The latter defaults to `http://127.0.0.1:8765`, uses a bearer token, and expects a compatible server.
The current desktop runtime does not start that SDK server or generate its token. SDK smoke tests
use a test server and do not prove a desktop HTTP endpoint exists. Embedded app integration is
documented in the [SDK README](../packages/sdk/README.md).

The [CLI](../packages/cli/README.md) launches the desktop app, installs plugins, and provides a
terminal UI. It is independently packaged from Electron and the SDK. The website is developed
and released from its own repository, [kucedr-web](https://github.com/HaraldBregu/kucedr-web).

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
Documentation-only changes should verify source references and relative links. The CI and
Electron release workflows run automatically; the npm publish definition is still
`.yml.disabled`.
