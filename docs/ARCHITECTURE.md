# Application architecture

Kucedr is an Electron desktop application with a React interface and a main-process agent.
This reference describes the current checkout; see [Development](DEVELOPMENT.md) for commands,
[Providers](PROVIDERS.md) for model integrations, [Plugins](PLUGINS.md) for plugins and their apps,
and the [documentation index](README.md) for every guide. Each section names a boundary and its
source and links to the guide that covers the subject in depth. The [source map](#source-map) at the
end lists every folder.

## Process and service boundaries

| Layer             | Responsibility                                                                                                                                                                                    | Source                                                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Main entry        | Single-instance lock, the `kucedr://` protocol client, the brokers for account, plugin and credit links, and recovery of a restore or a plugin install that was cut short; then loads the runtime | `src/main/index.ts`                                                                                                    |
| Runtime           | Windows, menu, tray, shortcuts, IPC registration, schedules, updater, and shutdown                                                                                                                | `src/main/runtime.ts`                                                                                                  |
| Composition root  | Creates the agent, bot, coding, voice, app, account, backup, terminal, and window services by hand, without a container                                                                           | `src/main/bootstrap.ts`                                                                                                |
| Main IPC          | Registers operations and validates access to privileged services                                                                                                                                  | `src/main/ipc`                                                                                                         |
| Preload           | Exposes typed capabilities through Electron context bridges                                                                                                                                       | `src/preload/index.ts`                                                                                                 |
| Renderer          | React pages, settings, chat, voice, localization, and interaction state                                                                                                                           | `src/renderer/src`                                                                                                     |
| Shared contracts  | Types, IPC channel names, and serialization shared across processes                                                                                                                               | `src/shared`                                                                                                           |
| Bots              | The bots' own harness, apart from the main agent's; see [Bots](#bots)                                                                                                                             | `src/main/bots`                                                                                                        |
| Agents daemon     | Runs the terminals' programs and the coding-agent turns apart from the app, so they go on when it quits (not on Windows)                                                                          | `src/main/daemon`                                                                                                      |
| Utility processes | Run channels, the backup and vector database scripts, and the coding-agent turns the agents daemon does not take, outside the main process                                                        | `src/main/coding/host/worker.ts`, `src/main/channels/start.ts`, `src/main/backup/fork.ts`, `src/main/database/fork.ts` |

`electron.vite.config.ts` builds three main bundles (`index`, the app; `coder`, the coding-agent
worker; `agents`, the agents daemon), one preload bundle, and five renderer pages.

The renderer invokes preload methods rather than importing Node filesystem or provider SDKs.
Main services publish state through the event bus (`src/main/event_bus.ts`) and IPC. Window closure
cancels associated chats and voice activity. Shutdown closes plugin app windows, ends running
commands, stops the backup and knowledge schedules, the recorders, terminals and agent work, closes
MCP connections, settles backup operations, and then destroys the account services. Terminals and
coding-agent turns in the agents daemon outlive the app, and the bots' work there is followed again
at the next start; see [Terminal](TERMINAL.md).

### Windows and renderer entries

`WindowFactory` (`src/main/window_factory.ts`) creates every window. It turns the renderer sandbox,
context isolation and web security on and Node integration off, whatever the caller passes, and
loads the one preload script into each page. [Desktop](ui/DESKTOP.md) describes the windows as the
user sees them.

| Window     | Page                         | React entry              | Created in                    | When it closes                                                                                                               |
| ---------- | ---------------------------- | ------------------------ | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Start      | `index.html`, route `/start` | `Main.tsx`               | `src/main/create_window.ts`   | Fixed at 880 × 680; closes when the main window opens                                                                        |
| Main       | `index.html`, hash router    | `Main.tsx`, `router.tsx` | `src/main/create_window.ts`   | The first one hides and the app keeps running; the others, opened with **File › New Window** or for another workspace, close |
| Bots       | `bots.html`                  | `Bots.tsx`               | `src/main/bots_window.ts`     | Hides, and closes after about a minute with nothing running in it                                                            |
| Browser    | `browser.html`               | `Browser.tsx`            | `src/main/browser_window.ts`  | One per workspace; closing it puts the browser back beside the chat                                                          |
| Channels   | `channels.html`              | `Channels.tsx`           | `src/main/channels_window.ts` | Closes; nothing runs in it                                                                                                   |
| Terminal   | `terminal.html`              | `Terminal.tsx`           | `src/main/terminal_window.ts` | Closes; its shells run on                                                                                                    |
| Plugin app | `app.html`                   | `AppWindow.tsx`          | `src/main/apps/app_render.ts` | Closes; the app's own page is a `WebContentsView` inside it                                                                  |

The main window's routes are in `src/renderer/src/router.tsx`: `/start`, `/home`,
`/bots/:botId/:sessionId`, `/workspace`, `/library`, `/tasks/:taskId?/:sessionId?`,
`/channels/:channelId` and `/settings/...`. The home page (`pages/home`) draws every chat route and
the Library, `pages/workspace` draws `/workspace`, and the one that was open stays mounted while
Settings is open. A plugin app's page loads from `kucedr-app://<app id>/` in a browser session of
its own, `persist:kucedr-apps`; see [Apps](APPS.md).

### Preload API groups

`src/preload/index.ts` exposes one object per domain on `window`, each from a file of its own in
`src/preload`. The channel names are declared once in `src/shared/ipc_channels_definitions.ts`
(35 groups), their argument and result types in `src/shared/ipc_channels_types.ts`, the `window.*`
types in `src/shared/api_types.ts`, and the `{ success, data | error }` envelope in
`src/shared/ipc_types.ts`.

| On `window`                      | Reaches                                                                                                                    |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `app`                            | App settings and state, the lock, device encryption, channels, per-app stores, updates, dialogs and folders                |
| `win`                            | The window itself: size, zoom, menus, confirmations, the navigation bar, and opening the other windows                     |
| `agent`                          | Chats of the main agent and the bots: send, stop, follow-ups, approvals, the chat list, spend, and git for a chat's folder |
| `bots`                           | Bots: create, change, move, start, their chats, tasks, memory, and the board                                               |
| `tasks`                          | The assistant's background tasks, their history, inbox, proposals and webhooks                                             |
| `coding`, `coder`                | Coding agents: list, settings, keys, sign-in, and the activity of their sessions (both names are one object)               |
| `terminalAPI`                    | Terminal sessions: create, write, resize, end, and their output                                                            |
| `browserPane`                    | The browser: tabs, commands, bookmarks, history, passwords, and imports                                                    |
| `workspaces`                     | Workspaces: list, create, switch, excluded folders, and sealed cases                                                       |
| `library`                        | The Library's files and folders                                                                                            |
| `memory`                         | Memory settings and records                                                                                                |
| `skills`, `mcp`                  | Skills and their sources; MCP servers, their tools, tests and sign-ins                                                     |
| `plugins`, `scripts`, `apps`     | Plugins and the catalogue; plugin scripts, their frames and runs; plugin apps                                              |
| `models`, `provider`, `services` | Model calls by kind and the chosen model of each; provider keys, model lists and sign-ins; services plugins bring          |
| `search`, `database`, `storage`  | Web search engines; the vector database; the folder backup                                                                 |
| `recorder`                       | Microphone, camera and screen recording                                                                                    |
| `auth`                           | The Kucedr account: sign-in, usage and credits                                                                             |
| `events`                         | Work events of bots and tasks                                                                                              |
| `dataControls`                   | Storage usage, export, deletion, and chat retention                                                                        |
| `drive`, `cloud`                 | The Drive client, of which the pages call only `status()`; account records, which no page calls                            |

Handlers live in `src/main/ipc`, one module per domain. `src/main/ipc/core` holds registration, the
error envelope, and the sender checks: `TrustedRenderer` answers only the main frame of an app page
in a window the app created, `ModelRenderer` also lets a plugin app's page make model calls, and
`AgentRenderer` also lets the bundled Notes app reach the workspace's files. Each window is bound to
one workspace (`src/main/workspaces/bind.ts`), and the error envelope runs every handler in the
workspace of the window that called it (`src/main/ipc/core/error_handler.ts`).
[Plugin IPC](plugins/ipc.md) lists what plugin pages can call.

### Main-process services

`bootstrapServices()` in `src/main/bootstrap.ts` creates these once and hands them to the IPC modules
and the runtime.

| Service                                 | What it owns                                                                       | Source                                                                        |
| --------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `Agent`                                 | The main agent: its chats, runs, background tasks and channel chats                | `src/main/agent/agent.ts`                                                     |
| `BotHarness`                            | The bots: their chats, runs, jobs, tasks, terminals and the board                  | `src/main/bots/harness.ts`                                                    |
| `EveryChat`                             | Picks the harness a chat belongs to, for windows, settings and wakes               | `src/main/chats.ts`                                                           |
| `Coding`, `CodingSessions`              | Coding agents and the sessions they run                                            | `src/main/coding`                                                             |
| `PtyManager`                            | Terminal sessions, in the app or in the agents daemon                              | `src/main/terminal/manager.ts`                                                |
| `AgentsDaemon`                          | The client of the agents daemon                                                    | `src/main/daemon/client.ts`                                                   |
| Realtime voice manager                  | Voice sessions per window                                                          | `src/main/agent/realtime_voice`                                               |
| `ExecSandbox`                           | The command sandbox both harnesses share                                           | `src/main/agent/sandbox.ts`                                                   |
| `WindowFactory`, `WindowContextManager` | Window creation and the list of the app's own windows                              | `src/main/window_factory.ts`, `src/main/window_context.ts`                    |
| `AppRegistry`, `AppStorage`             | Plugin app views and their stores                                                  | `src/main/apps`                                                               |
| `StorageOperations`                     | Folder backup and restore runs                                                     | `src/main/backup`                                                             |
| `AuthService`                           | The Kucedr account; present but `unconfigured` in a build without account settings | `src/main/cloud/service.ts`                                                   |
| Bot network                             | Tasks between the user's bots and other Kucedr users' bots                         | `src/main/messaging`                                                          |
| `EventBus`, `AppState`, `LoggerService` | Events inside the main process, quit state, and the app log                        | `src/main/event_bus.ts`, `src/main/app_state.ts`, `src/main/shared/logger.ts` |

The runtime also starts what has no object in that list: the knowledge schedule
(`src/main/agent/knowledge/rag`), the backup schedule (`src/main/backup`), chat retention
(`src/main/retention`), the idle watch of the app lock (`src/main/lock`), the updater
(`src/main/updater.ts`), and the plugin app watcher (`src/main/apps`).

## Agent execution

`src/main/agent/chats.ts` coordinates sessions, run admission, cancellation, and streamed responses;
`src/main/agent/agent.ts` builds the main agent on it, with channel chats and scheduled tasks. The
runner in `src/main/agent/runner` builds model context and dispatches available tools
(`run_stream.ts`, `run_model_turn.ts`, `run_tool_calls.ts`, `settle.ts`). Main conversations,
scheduled tasks, subagents, and voice sessions have explicit session categories (`main`, `task`,
`subagent`, `voice`) and scheduling priorities; a channel conversation is a main one.

| Limit                              | Value                                      | Source                                                                            |
| ---------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------- |
| Runs of the main agent at once     | 3 through a model, and 3 on a coding agent | `src/main/agent/chats.ts`, `src/main/agent/agent_scheduler.ts`                    |
| Model calls per provider at once   | 9                                          | `src/main/agent/chats.ts`                                                         |
| Subagents at once                  | 9                                          | `src/main/agent/chats.ts`                                                         |
| Turns of one run                   | 100                                        | `src/main/agent/session/session_init.ts`                                          |
| Tool calls of one run              | 100, of them 3 paid                        | `src/main/agent/runner/run_tool_limits.ts`, `src/main/agent/runner/run_stream.ts` |
| Tool output of one run             | 2,000,000 bytes                            | `src/main/agent/runner/run_tool_limits.ts`                                        |
| A model run with nothing happening | Ends after 11 minutes                      | `src/main/agent/chats.ts`                                                         |
| Retries of a failed model call     | 2                                          | `src/main/agent/runner/run_model_turn.ts`                                         |

A run starts with the core tools (`read`, `write`, `edit`, `patch`, `bash`, `process`, `search_web`,
`fetch_web_page`, `subagent`, `skill`, `ask`) and finds the others through `tool_search`. Tools live
under `src/main/agent/tools`; provider-specific text, speech, image, audio, video, embedding, and
realtime adapters live under `src/main/models`. MCP servers provide additional tools and skills
contribute reusable instructions. A chat is a folder, `sessions/<chat id>/` in the data folder, with
`info.json`, `messages.json` and the run log `run.jsonl`. See [Agent](AGENT.md) for a run from
message to answer, [Tools](TOOLS.md) for every tool, [Prompt cache](PROMPT_CACHE.md),
[MCP](MCP.md), [Skills](SKILLS.md) and [Media](MEDIA.md).

A chat of the main agent can run on a coding agent in place of a model: `harness` beside the chat's
model in its `info.json`, and beside the default model for new chats. `src/main/agent/coded.ts`
builds such a run on the engine the bots use, `src/main/agent/runner/coding.ts`. The agent answers
with its own tools in the workspace's files, and the main agent's own tools (`bot`, the board tools,
`plugin_tool`, `workspace`, `channels`) reach it as a tool server named `kucedr` over the app's
loopback hook server. A call of one of those goes through `runToolCall` as a model's does, so the
tool settings, the approval in the chat and the plugin hooks apply. Anonymous chats, chats in a
sealed case, subagents and voice stay on a model; the channel that talks to the main agent and a
background task can have a coding agent of their own, outside a sealed case. A task gets neither the
profile files nor the memory there, as on a model. A run on a coding agent has no 11-minute limit.

Permissions and command sandboxing are enforced by `src/main/agent/permissions` and
`src/main/agent/sandbox.ts`. A tool being installed does not imply unrestricted filesystem or
command access; see [Permissions](PERMISSIONS.md). The terminal service is a separate typed IPC
capability; see [Terminal](TERMINAL.md).

## Bots

The bots have a harness of their own, `src/main/bots/harness.ts`, apart from the main agent's. It
holds everything a bot runs with: its chats and memory, a queue of the bots' own, the tools, MCP
tools and skills picked for each bot, the work handed to them and between them, their background
tasks and the listeners that start those (`src/main/bots/listeners`). A bot has no type: it has a
default model, and each chat keeps what answers in it. A chat whose `info.json`
names a program is a terminal; one whose saved model names a coding agent (`model.harness`) runs on
that agent; every other runs on the bot's model. Whoever starts the chat decides: the main agent or a
bot with `harness` in a send, a background task with its own `harness`, or the user in the chat's
model list. Each way is an engine, `model` and `terminal` in `src/main/bots/engines` and `coding` in
`src/main/agent/runner/coding.ts`, which the main agent runs on too:

| Engine     | The chat runs on                                                 | Tools                                                                        |
| ---------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `model`    | A model, through the shared run loop                             | Those picked for the bot, one tool per action                                |
| `coding`   | A coding agent through its SDK, one turn at a time               | The agent's own, and the app's bot tools (`src/main/agent/runner/offer.ts`)  |
| `terminal` | A coding agent's own program in a terminal, one program per chat | The program's own, and the app's bot tools through an MCP server or a plugin |

- **The app's bot tools** are one set for all three (`src/main/bots/tools/own.ts`): the other bots
  (`bot_send` and the rest, which every bot has whatever was picked for it, unless the `bot` tool is
  denied in the tool settings), `terminal_open` and `terminal_stop` for terminals of its own,
  `caller` for whoever handed the bot its task, `notify` to tell the user, the board, and in a chat
  with the user `setup` for its background tasks. Coding agents reach them over the app's loopback
  hook server, each chat with a token of its own (`src/main/bots/tools/serve.ts`).
- **Messages between bots** return at once. The reply, a question or a permission request comes back as
  a message in the sender's own chat; for a terminal it is typed into the program once that is idle.
- **A terminal a bot opens** (`src/main/bots/tools/terminal.ts`) is a job the bot is its own caller of: the
  result, a failure or a question comes back in the chat that opened it. The program works as the bot and
  changes files and runs commands without asking (`opened` in `src/main/bots/engines/terminal.ts`), whatever
  the bot's own permissions are; in plan it only reads. A bot reaches only terminals it opened itself, at
  most four at work.
- **What a terminal does** is told by the program itself (`src/main/terminal/listen.ts` and one file
  per program): a turn's start and end, each command with its exit code, and anything that waits for
  the user. These become the work events that start other bots' tasks (`src/main/events`).
- **The board** (`src/main/bots/board`, tools `board_post` and `board_read`) is one shared page per
  workspace that the main agent and the bots write on and read. A note that names bots with `@`
  starts a background chat of each.

Eight bot chats run at once through a model and eight more on a coding agent; the rest wait their
turn. Terminals are not counted, since their programs run by themselves.

The main agent leads the bots through the `bot` tool and the board tools, and knows them only as
`Staff` (`src/main/agent/staff.ts`). Lint keeps the two apart: `src/main/agent` imports nothing from
`src/main/bots`, and the bots do not import the main agent's class (`src/main/agent/agent.ts`). Both
build on `Chats` (`src/main/agent/chats.ts`) and on the run loop in `src/main/agent/runner`, which
takes what an agent brings as `RunParts`, and they share the locks on files and chats and the
sandbox. Windows, settings and wakes reach a chat through `src/main/chats.ts`, which picks the
harness the chat belongs to.

The bot network (`src/main/messaging`) lets the user's bots hand tasks to other Kucedr users' bots
listed in an online registry, and lets a bot marked reachable take tasks from them. Tasks pass
through the account backend while both apps are open. It needs a signed-in account and is off until
**Allow the bot network** is turned on in **Settings › Bot network**. Only the assistant's `bot`
tool marks a bot reachable; the bot editor has no switch for it. See [Bots](BOTS.md) for the bots
as the user meets them.

## Coding agents and terminals

`src/main/coding/harnesses.ts` holds the fixed list of coding agents: Cline, Pi, Claude, Codex and
OpenCode. A session starts only through `CodingSessions.turn`, called by the engine in
`src/main/agent/runner/coding.ts`, so a coding agent always answers inside a chat of the main agent,
a bot, a task or a channel. Each turn runs the `coder` bundle (`src/main/coding/host/worker.ts`) in a
process of its own, which loads the agent's SDK or drives its installed command: a child of the
agents daemon where that runs, otherwise a utility process of the app
(`src/main/coding/harness/sdk.ts`).

The terminal service (`src/main/terminal`) owns the PTYs, at most 32 at once, the shell detection,
and the integration files for zsh and bash in `resources/terminal`. A terminal runs a shell or one
of the programs `claude`, `codex`, `pi`, `cline` and `opencode`.

The agents daemon (`src/main/daemon`, process title `kucedr-agents`) runs the app's terminals, the
user's and the bots' programs alike, and the coding-agent turns, so these keep running while the app
is closed. The app reaches it over a socket in the `agents/` data folder, with a token beside it. On
Windows there is no daemon and that work ends with the app; in an AppImage, coding-agent turns stay
in the app and only terminals use the daemon. When the app cannot reach the daemon, a terminal runs
in the app and a turn in a utility process.

All git calls of the app go through `src/main/git/run.ts`. See [Coding](CODING.md) for the agents,
their sign-ins and settings, and [Terminal](TERMINAL.md) for the terminal's IPC and the daemon.

## Background tasks

The assistant's tasks live in `src/main/tasks` and are stored in `settings/tasks.json`. The main
agent runs each as a `task` session in a chat of its own. A bot's tasks are part of the bot
(`BotTask` in `src/shared/bot.ts`) and run in the bots' harness. Both kinds use one set of triggers
and one set of listeners, `src/main/bots/listeners`, wired for the assistant's tasks in
`src/main/tasks/tasks_listen.ts`.

| Rule                                       | Value                                                                      | Source                           |
| ------------------------------------------ | -------------------------------------------------------------------------- | -------------------------------- |
| Kinds of trigger                           | `schedule`, `files`, `start`, `webhook`, `page`, `event`, `task`, `device` | `src/shared/bot.ts`              |
| Triggers on one task                       | Up to 10                                                                   | `src/shared/bot.ts`              |
| Assistant tasks at once                    | 3 through a model, and 3 on a coding agent                                 | `src/main/tasks/tasks_limits.ts` |
| Shortest schedule interval                 | 5 minutes                                                                  | `src/main/tasks/tasks_limits.ts` |
| Failures in a row before a bot task pauses | 3                                                                          | `src/shared/bot_paused.ts`       |

Webhooks arrive at a server on `127.0.0.1` only. Its port is derived from the data folder's path, so
it stays the same between starts unless another program holds it. File changes a task proposes wait
in `proposals/` until they are accepted or discarded, and the last copy of each watched page is kept
in `task-pages/`. Triggers fire only while the app is open. See [Tasks](TASKS.md).

## Channels

A channel connects a chat app to Kucedr. A plugin brings it in `channels/manifest.json`, and
`src/main/channels/start.ts` runs its script in a utility process of its own, started again when it
exits. The first channel of a chat app talks to the main agent: its conversation is a main chat that
runs in the background, with the tools, skills, MCP tools and model picked for that channel. Every
channel added to the same chat app talks straight to one bot (`src/main/channels/talk.ts`), and
while no bot is picked for it, answers the sender that none is picked. Only senders linked with a
code may write; a code works for 10 minutes (`src/shared/channel.ts`). The records are in
`settings/channels.json`, the main agent manages channels with the `channels` tool, and the user in
the Channels window and on **Settings › Channels**. See [Channels](CHANNELS.md).

## Knowledge and memory

The profile files `IDENTITY.md`, `SOUL.md`, and `USER.md` live in `~/.kucedr/system` and go into the
prompt of the main agent's chats. A first run also writes `BOOTSTRAP.md`, a one-time setup workflow, to
the default workspace folder; it is not put in the prompt, and the `profile` tool deletes it when setup is
complete. The templates are in `resources/templates`.

The memory service (`src/main/memory`) stores its configuration, Markdown run snapshots named after
their chat, and the consolidated `MEMORY.md` under `~/.kucedr/memory`; the memory processor reads
these snapshots instead of the session store. Each bot has a memory of its own in
`memory/bots/<id>`. Memory goes into the system prompt, not into the chat's messages. Conversation
history and memory remain separate from the searchable knowledge index. See [Memory](MEMORY.md).

Knowledge (`src/main/agent/knowledge`) indexes the folders the user selects with an embedding model
into a local SQLite file, `rag/vectors.sqlite`, and the `knowledge` tool searches it. Search always
runs on the local file; a remote vector database is an optional mirror, written by a `VECTOR` plugin
script in a utility process (`src/main/database/fork.ts`). Local search still sends each query to
the selected embedding service. Indexing runs by hand or on a schedule while the app is running.
See [Knowledge](KNOWLEDGE.md) and [Vector databases](KNOWLEDGE_VECTOR.md).

All workspaces share one memory, one knowledge index and one Library, except a sealed case, which
keeps its own under `sealed/<id>/` (`src/main/workspaces/build.ts`). See
[Workspaces](WORKSPACES.md).

## Local data

The application profile defaults to `~/.kucedr` on all platforms, resolved from the user's home
directory (`src/main/shared/user_data_location.ts`). `KUCEDR_E2E_DATA_ROOT` overrides it for
isolated tests. On macOS and Linux the folder is readable by its owner only. Electron runtime data
such as Chromium state and crash dumps uses Electron's own platform-specific paths. An app run from
the repository uses `~/.kucedr_debug` and a `Kucedr_debug` folder for its Electron runtime data
instead, so it shares neither data nor the single-instance lock with an installed app, and its agent
is refused the installed app's folder. The **Settings** menu of the menu bar opens both folders:
**Open data folder** and **Open app data folder**.

| Profile path            | Purpose                                                                                                                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `settings/`             | App, agent, bot, channel, task, account, workspace, lock, encryption, and permission settings, one file per subject (`app.json`, `bots.json`, `channels.json`, `tasks.json`, `workspaces.json`, `board.json`, ...) |
| `providers/`            | Provider manifests the user adds, and saved model, database, search, and storage settings                                                                                                                          |
| `plugins/`              | Installed plugins and their settings                                                                                                                                                                               |
| `mcp/`                  | Configured MCP servers, local server folders (`mcp/servers`), and the known tools of each server                                                                                                                   |
| `system/`               | Profile files: `IDENTITY.md`, `SOUL.md`, and `USER.md`                                                                                                                                                             |
| `memory/`               | Memory configuration, run snapshots, processing state, `MEMORY.md`, and each bot's memory                                                                                                                          |
| `workspace/`            | Folder of the default workspace, the agent's working directory; other workspaces use a folder the user picks                                                                                                       |
| `sessions/`             | One folder per chat: `info.json`, `messages.json`, and the run log `run.jsonl`                                                                                                                                     |
| `attachments/`          | Attached files with no path of their own, such as pasted images, until their chat is deleted                                                                                                                       |
| `agents/`               | Socket and token of the agents daemon                                                                                                                                                                              |
| `coder/`                | Coding-agent settings, keys, projects and sessions, and each agent's own home; see [Coding](CODING.md) for where each agent keeps its sign-in                                                                      |
| `terminal/`             | Files that connect terminal programs to the app                                                                                                                                                                    |
| `browser/`              | Browser tabs, history, bookmarks, and saved passwords, with a folder per workspace                                                                                                                                 |
| `skills/`               | Installed skill instructions                                                                                                                                                                                       |
| `apps/`                 | Managed application files and per-app data                                                                                                                                                                         |
| `library/`              | Default generated media, recordings, browser screenshots/PDFs, and imported files                                                                                                                                  |
| `rag/`                  | Knowledge configuration and `vectors.sqlite`, the local vectors and source records                                                                                                                                 |
| `storage/`              | Folder backup settings and state                                                                                                                                                                                   |
| `proposals/`            | File changes a scheduled task proposes, until they are accepted or discarded                                                                                                                                       |
| `task-pages/`           | The last copy of each page a task watches                                                                                                                                                                          |
| `sealed/<id>/`          | A sealed case's own memory, knowledge index, library, and case log                                                                                                                                                 |
| `logs/`                 | The app log, one file per day kept for 30 days, the records of commands in `logs/runs`, and the work events in `logs/events`                                                                                       |
| `cache/`                | Fetched model lists                                                                                                                                                                                                |
| `sandbox/`, `readonly/` | Temporary files of sandboxed commands                                                                                                                                                                              |

API keys are encrypted with secure device storage (`safeStorage`): model and search keys in
`providers/settings.json`, vector database keys in `providers/vector.json`, coding-agent keys in
`coder/credentials.json`, and a plugin's own secret settings in `plugins/settings.json`. Storage
secret keys and MCP secrets use secure device storage too. Account sessions are encrypted when
secure storage is available, otherwise retained only in memory. Chats, memory, and other parts of
the profile are encrypted on the device by default, but not all of it: see [Privacy](PRIVACY.md) and
[Data on this device](../SECURITY.md#data-on-this-device) for what is covered and
[Account and Cloud Architecture](CLOUD.md) for account binding and backup scope.

## Account, backup, and external services

Account authentication uses provider-neutral ports with Supabase adapters in `src/main/cloud`. The
project address and its publishable key are read from the build environment (`SUPABASE_URL`,
`SUPABASE_PUBLISHABLE_KEY`); a build without them has no account and reports `unconfigured`. The
backend in `supabase/` holds the migrations and the Edge Functions:

| Part                                         | Edge Functions                                                              | Used by the app                                                                                                                                  |
| -------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Kucedr models with a monthly token allowance | `kucedr-ai`                                                                 | Yes, through the bundled `kucedr` provider plugin, signed in with the account                                                                    |
| Credits bought through Stripe                | `credits`, `stripe-webhook`                                                 | Yes                                                                                                                                              |
| Bot network                                  | None, a realtime channel                                                    | Yes, when it is turned on                                                                                                                        |
| File version sync                            | `storage-provider`, `storage-upload`, `storage-publish`, `storage-download` | No: the client code in `src/main/storage/cloud` and `src/main/storage/local` is not connected to any screen; see [Storage sync](STORAGE_SYNC.md) |

Folder backup (`src/main/backup`) independently runs a `STORAGE` plugin script against the storage
provider the user selected, S3-compatible with the bundled script; account sign-in is not required.
A backup deletes stored files that are gone from their folder, and a restore keeps unmatched local
files; neither is bidirectional synchronization. Vector database configuration belongs to knowledge
and does not configure folder backups.

The app also reaches, on its own account: the release server for updates (`src/main/updater.ts`,
packaged builds only, every four hours, unless updates are switched off), the plugin catalogue on
GitHub when plugins are listed or installed (`src/main/plugins/plugins_catalog.ts`), the bot
registry on GitHub while the bot network is on (`src/main/bots/registry.ts`), and whatever a
configured provider, MCP server, channel or web tool needs. Three links open the app from outside:
`kucedr://auth/callback` for sign-in, `kucedr://plugins/<id>` for a plugin's page in the catalogue,
and `kucedr://credits` after a purchase. See [Account and Cloud Architecture](CLOUD.md),
[Supabase](SUPABASE.md), [Backup](BACKUP.md) and [Releasing](RELEASING.md).

## Plugins and apps

Plugins bring apps, MCP servers, providers, skills, scripts, themes, and channels.
`src/main/plugins` installs them from the plugin catalogue, picks up a plugin folder copied into
`plugins/` (off until the user turns it on), and lists what each one contributes; only `bootstrap`
and `kucedr` ship with the app, in `resources/plugins`. A plugin's `manifest.json` has
`schemaVersion` 5 (`src/shared/plugin_manifest.ts`), and a download from the catalogue is checked
against the catalogue's checksum before it is installed. See [Plugins](PLUGINS.md) and the
[plugin reference](plugins/README.md).

| Contribution                                                                                | Runs as                                                                                               | Source                                                 |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| App                                                                                         | A page in a `WebContentsView`, with a bridge to the host and a store of its own                       | `src/main/apps`                                        |
| Provider                                                                                    | Manifest data read by the model adapters                                                              | `src/main/models`, `src/main/providers`                |
| MCP server                                                                                  | A server the agent's MCP client connects to                                                           | `src/main/mcp`, `src/main/agent/tools/mcp`             |
| Skill                                                                                       | Instructions the agent loads with the `skill` tool                                                    | `src/main/agent/skills`                                |
| Script of type `UI`, `PRE_TOOL_USE`, `POST_TOOL_USE`, `PRE_MODEL_TURN` or `POST_MODEL_TURN` | A short-lived Node child process; a `UI` result is shown in a frame from `kucedr-script://frame/<id>` | `src/main/plugins/scripts`, `src/main/frames`          |
| Script of type `STORAGE` or `VECTOR`                                                        | A utility process                                                                                     | `src/main/backup/fork.ts`, `src/main/database/fork.ts` |
| Theme                                                                                       | Colors applied by the renderer                                                                        | `src/main/plugins/themes.ts`                           |
| Channel                                                                                     | A utility process per channel                                                                         | `src/main/channels`                                    |

Managed apps are discovered and loaded by `src/main/apps`. App entry validation and resource
protocols constrain file access; installed apps keep their own data. The bridge an app can call is
described in [Apps](APPS.md); scripts in [Plugin scripts](PLUGIN_SCRIPTS.md) and
[Plugin script hooks](PLUGIN_SCRIPT_HOOKS.md).

The repository is an npm workspace: four parts of the `bootstrap` plugin that are built on their
own (`apps/notes`, `scripts/chart`, `scripts/backup-s3`, `scripts/vector-db`) and `packages/icons`,
the icon set `@kucedr/icons`.

The website is developed and released from its own repository, kucedr-web.

## Security boundaries

Window defaults enable sandboxing, context isolation, and web security, and disable Node
integration. Main IPC has trusted-renderer checks for sensitive operations. App resource loading
validates entry paths and containment; navigation is constrained by the window factory: a page
cannot leave the app's own address or open a window of its own. Each renderer page carries a content
security policy, and the app serves its own schemes: `local-resource` for workspace and media files,
`kucedr-app` for plugin apps, and `kucedr-script` for script frames (`src/main/protocol.ts`).
Agent file/command operations apply their own permission checks and sandbox policy. A packaged app
exits at once when it is started with a remote debugging port, the app's own windows open DevTools
only in an app run from the repository, and the packaged build's Electron fuses turn off
`NODE_OPTIONS` and the Node inspect arguments and check the integrity of the app archive
(`src/main/index.ts`, `src/main/window_factory.ts`, `electron-builder.json`).

| Protection                                                                       | Covers                                                                                                                                               | Does not cover                                                                                                         |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Permissions and sandbox (`src/main/agent/permissions`, `src/main/agent/sandbox`) | What the agent's tools read, write and run, and where commands can reach                                                                             | What a program does once the user allowed it; see [Permissions](PERMISSIONS.md)                                        |
| Device encryption (`src/main/vault`)                                             | Chats, memory, profile files, attachments, command and event records, the browser's history, tabs, forms and passwords, coding-agent session records | Workspace files, the Library, the knowledge index, plugins and app data, most settings, the coding agents' own folders |
| Secure device storage (`safeStorage`)                                            | API keys, storage and MCP secrets, the account session                                                                                               | Keys a coding agent or another program keeps in its own files                                                          |
| Masking (`src/main/mask`)                                                        | Personal data and keys in text sent to a model, as set in **Settings › Privacy**                                                                     | Images, attached documents and spoken audio, and what a coding agent sends by itself                                   |
| App lock (`src/main/lock`)                                                       | Hides the windows until the user unlocks                                                                                                             | It does not encrypt anything, and work in progress goes on                                                             |
| Browser protection (`src/main/shield`)                                           | Trackers, dangerous sites and leaks in the app's browser                                                                                             | Other browsers and programs                                                                                            |

Privacy Mode, which would route the app's traffic through a proxy, is switched off in code
(`src/main/privacy/state.ts`), and no VPN provider ships (`src/main/vpn`). See
[Privacy](PRIVACY.md) for each control and [Browser](BROWSER.md) for the browser's own.

External services receive the data needed by configured capabilities, including prompts,
attachments, tool arguments, embedding text, and selected backup files. Knowledge consent and
account sign-in are distinct controls. The hosted account backend must enforce ownership and private
storage policies independently of client checks; see [Supabase](SUPABASE.md) and
[Security policy](../SECURITY.md).

## Maintenance checks

Verify architecture changes across main services, shared contracts, preload bridges, IPC, and
renderer consumers. Run the relevant tests and `npm run typecheck:app` for code changes.
Documentation-only changes should verify source references and relative links. Checks and releases
run in one workflow, `.github/workflows/pipeline.yml`.

## Source map

### `src/main`

| Folder          | Holds                                                                                                                                                                                                                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agent`         | The main agent: `chats.ts`, `agent.ts`, the scheduler, and the folders `runner`, `tools`, `permissions`, `sandbox`, `session`, `system` (prompt), `context`, `compaction`, `history`, `skills`, `knowledge`, `realtime_voice`, `recordings`, `attachments`, `execution`, `files`, `state`, `user_input` |
| `apps`          | Plugin apps: manifests, registry, windows, debug folders, per-app stores                                                                                                                                                                                                                                |
| `attachments`   | Files attached to a chat that have no path of their own                                                                                                                                                                                                                                                 |
| `backup`        | Folder backup: settings, schedule, the script process, restore                                                                                                                                                                                                                                          |
| `bots`          | The bots' harness, store, `engines`, `tools`, `listeners`, and `board`                                                                                                                                                                                                                                  |
| `browser`       | Browser data: history, bookmarks, passwords, addresses, imports, saved tabs                                                                                                                                                                                                                             |
| `case`          | Sealed cases: log, export, check, timestamps                                                                                                                                                                                                                                                            |
| `channels`      | Chat-app channels: processes, links, delivery, records                                                                                                                                                                                                                                                  |
| `cloud`         | The Kucedr account: sign-in, session, usage, credits, links; Supabase adapters in `supabase`                                                                                                                                                                                                            |
| `coding`        | Coding agents: the list, sessions, credentials, projects, and the worker in `host`                                                                                                                                                                                                                      |
| `daemon`        | The agents daemon and its client                                                                                                                                                                                                                                                                        |
| `data`          | Data controls: storage usage, export, deletion                                                                                                                                                                                                                                                          |
| `database`      | Vector database settings, keys, and the script process                                                                                                                                                                                                                                                  |
| `drive`         | Google Drive client                                                                                                                                                                                                                                                                                     |
| `editor`        | The models the workspace editor uses (`settings/editor.json`)                                                                                                                                                                                                                                           |
| `events`        | Work events of bots and tasks                                                                                                                                                                                                                                                                           |
| `frames`        | Rendered plugin script documents                                                                                                                                                                                                                                                                        |
| `git`           | The app's git calls, all through `run.ts`                                                                                                                                                                                                                                                               |
| `ipc`           | IPC handlers, one module per domain, and `core`                                                                                                                                                                                                                                                         |
| `library`       | The Library: list, add, move, delete                                                                                                                                                                                                                                                                    |
| `lock`          | The app lock: state, idle watch, Touch ID, Windows Hello                                                                                                                                                                                                                                                |
| `mask`          | Masking of personal data and keys                                                                                                                                                                                                                                                                       |
| `mcp`           | MCP server configuration, local server folders, sign-ins, known tools                                                                                                                                                                                                                                   |
| `memory`        | The memory service                                                                                                                                                                                                                                                                                      |
| `messaging`     | The bot network                                                                                                                                                                                                                                                                                         |
| `models`        | Model adapters by kind: `text`, `image`, `sound`, `video`, `embedding`, `transcribe`, `voice`, the protocol adapters in `adapters`, and `pricing`                                                                                                                                                       |
| `notifications` | System notifications                                                                                                                                                                                                                                                                                    |
| `plugins`       | Plugin install, scan, settings, catalogue, `scripts`, themes                                                                                                                                                                                                                                            |
| `privacy`       | Privacy Mode, switched off                                                                                                                                                                                                                                                                              |
| `profile`       | The profile files                                                                                                                                                                                                                                                                                       |
| `providers`     | The provider store, keys and sign-ins                                                                                                                                                                                                                                                                   |
| `quit`          | Work that must end before the app quits                                                                                                                                                                                                                                                                 |
| `recorder`      | Microphone, camera and screen recording                                                                                                                                                                                                                                                                 |
| `retention`     | Deletion of chats past their retention time                                                                                                                                                                                                                                                             |
| `runs`          | Records of the commands the `bash` tool started                                                                                                                                                                                                                                                         |
| `search`        | Web search engines and their settings                                                                                                                                                                                                                                                                   |
| `shared`        | Helpers: the logger, the data folder's location, stores, secure storage                                                                                                                                                                                                                                 |
| `shield`        | The browser's protection                                                                                                                                                                                                                                                                                |
| `storage`       | Storage targets and paths the folder backup uses; `cloud` and `local` are the unconnected version sync                                                                                                                                                                                                  |
| `tasks`         | The assistant's background tasks, webhooks and proposals                                                                                                                                                                                                                                                |
| `terminal`      | The PTY manager, shells, and the integration of each terminal program                                                                                                                                                                                                                                   |
| `vault`         | Device encryption                                                                                                                                                                                                                                                                                       |
| `vpn`           | The VPN provider registry                                                                                                                                                                                                                                                                               |
| `workspaces`    | Workspaces: resolution, binding to windows, excluded folders, sealed cases                                                                                                                                                                                                                              |

The main files at the top of `src/main`: `index.ts`, `runtime.ts` and `bootstrap.ts` (start-up);
`create_window.ts`, `bots_window.ts`, `browser_window.ts`, `channels_window.ts`, `terminal_window.ts`,
`window_factory.ts` and `window_context.ts` (windows); `protocol.ts` (schemes and media
permissions); `event_bus.ts`; `settings_store.ts` (app settings); `chats.ts`; `models.ts` (the model
list plugins bring); `menu.ts`, `tray.ts` and `shortcuts.ts`; `updater.ts`; `i18n.ts` and
`phrase.ts` (texts of the main process).

### `src/renderer`

Six pages, `index.html`, `app.html`, `bots.html`, `browser.html`, `channels.html` and `terminal.html`, and
`src/renderer/src`:

| Path                                                       | Holds                                                                                         |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `Main.tsx`, `App.tsx`, `router.tsx`, `OpenRoute.tsx`       | The main and start windows and their routes                                                   |
| `AppWindow.tsx`, `Bots.tsx`, `Browser.tsx`, `Channels.tsx` | The entries of the other windows                                                              |
| `pages`                                                    | `start`, `home`, `workspace`, `library`, `tasks`, `channels`, `settings`                      |
| `bots`, `board`                                            | The Bots window and the board                                                                 |
| `chat`                                                     | Chat routes and how a chat opens                                                              |
| `spaces`                                                   | Workspaces in the renderer                                                                    |
| `auth`, `lock`                                             | The start-up gate and the lock screen                                                         |
| `components`, `experience`, `contexts`, `hooks`, `lib`     | Shared interface parts, the command menu and page transitions, React contexts, hooks, helpers |
| `i18n.ts`, `palette.ts`, `index.css`                       | Texts, theme colors, styles                                                                   |

### `src/shared` and `src/preload`

`src/shared` holds the contracts both sides compile against: the IPC files named under
[Preload API groups](#preload-api-groups), one `*_types.ts` file per domain, `bot.ts`,
`channel.ts`, `board.ts`, `terminal.ts`, `plugin_manifest.ts`, `schemes.ts` and `hook.ts`, and the
folders `providers`, `splits` (one-function tools split from the main tools) and `triggers`.
`src/preload` holds `index.ts`, the types in `index.d.ts`, and one file per `window.*` object.

### `resources`, `supabase` and `packages`

| Path                                                      | Holds                                                                                             |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `resources/plugins`                                       | The bundled plugins `bootstrap` (apps, scripts, skills, themes) and `kucedr` (models and a skill) |
| `resources/i18n`                                          | Interface texts, one folder per language: `main.json`, `menu.json`, `tray.json`                   |
| `resources/templates`                                     | `BOOTSTRAP.md`, `IDENTITY.md`, `SOUL.md`, `USER.md`                                               |
| `resources/terminal`                                      | Shell integration for `bash` and `zsh`                                                            |
| `resources/shield`                                        | Block lists of the browser's protection                                                           |
| `resources/bots`                                          | Bot pictures                                                                                      |
| `resources/icons`, `resources/sounds`, `resources/readme` | App icons, feedback sounds, README headers                                                        |
| `resources/bin`, `resources/bwrap`                        | The macOS helper that confirms the owner, and the Linux sandbox launcher                          |
| `resources/it.lproj`, `resources/entitlements.mac.plist`  | macOS packaging files                                                                             |
| `supabase/functions`                                      | `kucedr-ai`, `credits`, `stripe-webhook`, the four `storage-*` functions, and `_shared`           |
| `supabase/migrations`, `supabase/scripts`                 | The backend's SQL migrations and a reset script                                                   |
| `packages/icons`                                          | The icon set `@kucedr/icons`                                                                      |
