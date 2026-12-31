# Tools

A tool is a function the assistant can call during a run: read a file, run a command, search the web, drive the browser, hand work to a bot. Kucedr has a fixed set of built-in tools, adds the tools of enabled MCP servers and the extra operations of model plugins, and decides for every run which of them the model gets. This page lists every tool with its exact id, explains how a run's tools are chosen and loaded, gives the behaviour and limits of each tool, and says what subagents, voice, background tasks, chats from chat apps, coding agents and bots get. Users meet tools as rows in the chat, as approval cards and under **Settings › Chat › Tools**. Developers meet them in `src/main/agent/tools/`.

Related: [AGENT.md](AGENT.md) for the run around the calls, [PERMISSIONS.md](PERMISSIONS.md) for approvals, folder rules and the sandbox, [MCP.md](MCP.md), [BOTS.md](BOTS.md), [TASKS.md](TASKS.md), [BROWSER.md](BROWSER.md), [SKILLS.md](SKILLS.md), [MEDIA.md](MEDIA.md), [MEMORY.md](MEMORY.md), [KNOWLEDGE.md](KNOWLEDGE.md), [CHANNELS.md](CHANNELS.md), [CODING.md](CODING.md).

## What you get

- 25 built-in tools for the assistant, several of them with actions, plus one tool per MCP tool and per model operation.
- A small set of tools loaded at the start of a run. The model finds and loads every other tool with `tool_search`.
- One permission per tool and per agent (chat, voice, background tasks): **Always Allow**, **Allow for 1 hour**, **Ask** or **Deny**.
- Fixed limits per call and per run, so a run cannot loop or flood the model with output.
- Subagents: up to nine helpers with their own context for separate work.
- For bots, one tool per function, so a bot can be given single functions.

## The tools

"Start" says whether a main chat on a model has the tool loaded from the first turn or loads it with `tool_search`.

| Tool id                                 | Name                               | Actions                                                                                                                               | What it is for                                                                                 | Start                                                   |
| --------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `read`                                  | Read file                          | none                                                                                                                                  | Reads one UTF-8 text file, whole or a slice of lines                                           | loaded                                                  |
| `write`                                 | Write file                         | none                                                                                                                                  | Creates or overwrites one text file                                                            | loaded                                                  |
| `edit`                                  | Edit file                          | `replace`, `undo`, `redo`                                                                                                             | Replaces exact text in a file; undoes and redoes the chat's file changes                       | loaded                                                  |
| `patch`                                 | Apply patch                        | none                                                                                                                                  | Applies one patch across several files: add, delete, update, move                              | loaded                                                  |
| `bash`                                  | Execute command                    | none                                                                                                                                  | Runs a shell command in the sandbox: foreground, background or pseudo-terminal                 | loaded                                                  |
| `process`                               | Manage process                     | `list`, `poll`, `log`, `send-keys`, `kill`                                                                                            | Follows and controls commands that `bash` left running                                         | loaded                                                  |
| `subagent`                              | Subagent                           | none                                                                                                                                  | Hands separate work to one to nine subagents                                                   | loaded                                                  |
| `tool_search`                           | Search tools                       | none                                                                                                                                  | Loads tools that are not loaded yet                                                            | loaded                                                  |
| `ask`                                   | Request user input                 | none                                                                                                                                  | Pauses the run and shows the user one to three questions                                       | loaded                                                  |
| `skill`                                 | Skill                              | `load`, `list`, `unload`                                                                                                              | Lists the skills, loads one into the chat, unloads it                                          | loaded                                                  |
| `search_web`                            | Search web                         | none                                                                                                                                  | Searches the web with the configured search service                                            | loaded                                                  |
| `fetch_web_page`                        | Fetch web page                     | none                                                                                                                                  | Fetches an address and returns readable text                                                   | loaded                                                  |
| `plugin_tool`                           | Plugin                             | `list`, `catalog`, `info`, `install`, `update`, `uninstall`                                                                           | Lists installed plugins and the registry; installs, updates and removes plugins                | loaded                                                  |
| `bot`                                   | Bot                                | `list`, `show`, `read`, `create`, `update`, `delete`, `task`, `run`, `send`, `answer`, `status`, `type`, `stop`                       | Leads the user's bots                                                                          | loaded                                                  |
| `board_post`, `board_read`              | Write on board, Read board         | none                                                                                                                                  | Writes on and reads the workspace's white board                                                | loaded                                                  |
| `workspace`                             | Workspace                          | `list`, and `switch` in a chat from a chat app                                                                                        | Lists the workspaces; moves a chat-app chat to another one                                     | loaded                                                  |
| `use_web_browser`                       | Use web browser                    | 15, see [the browser tool](#the-browser-tool-and-its-two-browsers)                                                                    | Drives a browser: tabs, reading, clicks, typing, screenshots, PDFs, archives, saved logins     | `tool_search`                                           |
| `media`                                 | Create media                       | `kind`: `image`, `video`, `sound`                                                                                                     | Generates images, a video, or music and sound effects                                          | `tool_search`                                           |
| `application`                           | Application                        | `settings`, `map`, `script_list`, `script_load`, `script_run`, `record_start`, `record_status`, `record_stop`, `record_select_source` | Reads app settings, shows a map, runs plugin scripts, records microphone, camera or screen     | `tool_search`                                           |
| `channels`                              | Channels                           | `list`, `state`, `send`                                                                                                               | Lists the chat apps the user writes from, shows a channel, sends a message                     | `tool_search`                                           |
| `knowledge`                             | Knowledge                          | none                                                                                                                                  | Searches the user's indexed documents                                                          | `tool_search`                                           |
| `memory`                                | Memory                             | `search`, `remember`, `forget`                                                                                                        | Looks up saved facts; saves and deletes facts on request                                       | `tool_search`                                           |
| `profile`                               | Profile                            | `read`, `write`, `complete`                                                                                                           | Reads or replaces the assistant's identity, its soul or the user profile; ends first-run setup | `tool_search`                                           |
| `task`                                  | Task                               | `list`, `create`, `update`, `delete`, `run`                                                                                           | Manages the workspace's background tasks                                                       | `tool_search`                                           |
| `mdl__<provider>__<model>__<operation>` | the model's name and the operation | none                                                                                                                                  | One extra operation that a model plugin declares                                               | `tool_search`                                           |
| `mcp__<server>__<tool>`                 | the tool's name                    | none                                                                                                                                  | One tool of an enabled MCP server                                                              | `tool_search`, unless the server's entry says otherwise |

Three more sets exist outside the assistant's chats: `caller`, `notify`, `setup` and `terminal` for bots, the one-function tools of bots (see [the last section](#the-one-function-tools-of-bots)), and `confirm_action` for voice.

## Which tools a run gets

### Tools that exist only under a condition

| Tool                                                          | Exists when                                                                                                                                        |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ask`                                                         | Someone can answer: the run is not a background run and was sent from a window, or it is a bot's chat with the user. Only the chat profile has it. |
| `search_web`                                                  | A search service is selected and configured (**Settings › Services**).                                                                             |
| `knowledge`                                                   | The knowledge index is switched on and the consent check for its embedding model passes.                                                           |
| `skill`                                                       | At least one skill is available to the run.                                                                                                        |
| `memory`                                                      | A main chat that is not anonymous. Bots get its three functions for their own memory.                                                              |
| `mdl__…`                                                      | A model's plugin data lists `operations`, and the model's provider has an API key.                                                                 |
| `mcp__…`                                                      | The server is enabled and its tool list is known. A run takes at most 64 MCP tools.                                                                |
| `plugin_tool`, `bot`, `board_post`, `board_read`, `workspace` | A main chat of the assistant. `bot` and the board tools need the **Bot** tool switched on and a chat that is not anonymous.                        |

### From all tools to one run's tools

Every run on a model builds its tool list the same way, in `src/main/agent/runner/run_stream.ts`:

1. **Built-in tools.** `builtinTools()` returns the built-in set with the conditions above. In a background run, `use_web_browser` is swapped for the headless browser.
2. **The agent's own tools.** A main chat adds `memory`, `plugin_tool`, `bot`, the two board tools and `workspace`. A bot adds its own (see BOTS.md). Tools the run never has are then taken out: the picks of a channel, and `profile` and `memory` in an anonymous chat.
3. **Skills, MCP, subagents.** `skill` is added when skills can load, then the MCP tools the run may use, then `subagent`.
4. **Shape.** For a bot, every tool with actions is split into one tool per function.
5. **The filter.** One function, `filterEligibleTools`, applies three checks in this order: the run's own allow and deny lists (`toolsAllow`, `toolsDeny`: what a task or a bot was given); the permission in Settings, where **Deny** removes a tool, and where nobody can answer a tool set to **Ask** or one that needs approval on every call is removed too; and the fixed list of the profile (chat, voice or tasks).
6. **Loaded or waiting.** What is left is the run's eligible set. Part of it is loaded at once, the rest waits for `tool_search`.

`tool_search` is built outside this list, so the allow and deny lists, a **Deny** in Settings and the profile's list are checked on its id instead. When MCP tools are read again during a run, the new list goes through the same filter. MCP tools are read at the start of a run, after a sign-in to a server made in the run, when a message sent during the run is delivered, and after a `plugin_tool` call.

### What starts loaded

- The core tools: `read`, `write`, `edit`, `patch`, `bash`, `process`, `search_web`, `fetch_web_page`, `subagent`, `skill`, `ask`.
- The agent's own tools: for the assistant `plugin_tool`, `bot`, `board_post`, `board_read` and `workspace`.
- The tools of an MCP server whose saved entry has `defer_loading: false`. The server form in Settings has no field for it and saves `true` for a new server.
- `tool_search` itself.
- Every tool that `tool_search` loaded earlier in the same chat. They are read from the chat's stored `tool_search` results at the start of each run.

No words in a message load a tool. When a run has no `tool_search` (it was left out of the run's tool list), everything the run has is loaded at the start.

### Loading the rest with `tool_search`

`tool_search` takes `query` (1 to 500 characters) and `limit` (1 to 8, default 5). It reads the query in one of three ways:

- **Tool ids.** One id, or several separated by commas (a leading `select:` is dropped), loads exactly those tools.
- **An MCP server.** The id, the name or the prefix of a server (such as `mcp__docs__*`) loads that server's tools, up to 8 per call.
- **Other words.** The waiting tools are ranked by a fixed word match over id, name, description and parameter names (id and name count four times, the description twice), and the best `limit` are loaded.

A run loads at most 16 tools through `tool_search`. After that only a query with exact ids still loads. A loaded tool can be called from the next model turn and stays loaded for the chat.

The model learns what waits from the system prompt: `## Tools` lists every tool outside the start set with the first sentence of its description (MCP tools grouped per server as `mcp__<server>__*`), `## Tools to load` in the run context names the waiting built-in ids, and `## MCP servers` says per server how many of its tools are in the list. `media` and `task` carry the mark "Explicit user request only."

A call to a tool that is not loaded never runs. The model gets `tool '<id>' is not loaded. Call tool_search with query "<id>", then call it on the next turn.` A call to a tool the run does not have gets `tool '<id>' does not exist or is not available for this agent.` Both count as a tool call of the run.

For a model whose plugin data sets `cache.deferTools` on the `messages` protocol, all eligible tools are sent with every request and the waiting ones are marked as deferred, so loading one does not change the cached start of the request. No model data in this repository sets it; a provider plugin has to. See [PROMPT_CACHE.md](PROMPT_CACHE.md).

## How a call runs

Each call passes the same steps: whether the tool exists and is loaded, whether the arguments are valid, the permission (Settings, folder rules and, where needed, the approval card), the run's limits, the plugin hook `PRE_TOOL_USE`, a lock on the files and folders the call names, the time limit, the run itself, the output cap, and the hook `POST_TOOL_USE`. The hooks are described in [PLUGIN_SCRIPT_HOOKS.md](PLUGIN_SCRIPT_HOOKS.md), the approval card and the rules behind it in [PERMISSIONS.md](PERMISSIONS.md).

| Limit                   | Value                                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Tool calls per run      | 100                                                                                                                       |
| Paid tool calls per run | 3: video, sound and `mdl__` calls. Images are not counted, except in a task that another user's bot sent.                 |
| Tool output per run     | 2,000,000 bytes                                                                                                           |
| Time per call           | 10 minutes by default; `subagent` 61 minutes; an MCP tool 60 seconds (30 to connect, 30 for the call)                     |
| Output per call         | 200,000 bytes by default; an MCP tool 64 KiB. Longer output keeps its start and its end around `[tool output truncated]`. |
| Approval card           | Expires after 120 seconds                                                                                                 |
| `ask` question          | Expires after 10 minutes                                                                                                  |

- **At a limit.** The calls still waiting are skipped and the model gets one turn to write its answer. Once per run, when 10 or fewer tool calls or 5 or fewer turns are left, the model is told to finish. A denied call does not count against the limit.
- **Together or in order.** Read-only calls that follow each other in one model turn run at the same time: `read`, `search_web`, `fetch_web_page`, `knowledge`. `ask`, `subagent`, `skill` and `tool_search` always run alone, and every other call runs after the calls before it.
- **Locks.** Calls that name the same file or folder wait for each other. The time limit of a call starts once it holds its locks.
- **Hidden values.** A call whose arguments carry a key or password that the app hides from the model is blocked when the tool could send it off the computer.
- **Coding sessions.** While a coding session writes in a folder, file tools cannot change files there, and a `bash` command there always asks.
- **Untrusted content.** The output of the web tools, of every MCP tool and of most `bot` actions reaches the model inside an `<untrusted_content>` tag, and the model is told to treat it as data. A subagent's report is wrapped the same way when it used such a tool.
- **Sealed cases.** In a sealed case every call and its approval is written to the case log. See [WORKSPACES.md](WORKSPACES.md).

## Permissions and Settings

Each of the three agents has its own tool settings: the chat, voice, and background tasks. Bots, chats from chat apps and chats on a coding agent read the chat's settings. A subagent reads those of the run that started it.

| Page                                    | Route                       | Sets                                |
| --------------------------------------- | --------------------------- | ----------------------------------- |
| **Settings › Chat › Tools**             | `/settings/agent/tools`     | Built-in tools for the chat         |
| **Settings › Voice › Tools**            | `/settings/voice/tools`     | Built-in tools for voice            |
| **Settings › Background tasks › Tools** | `/settings/tasks/tools`     | Built-in tools for background tasks |
| **Settings › Chat › MCP tools**         | `/settings/agent/mcp-tools` | Single MCP tools, for the chat      |

A row has four choices. **Always Allow** runs the tool without asking. **Allow for 1 hour** does the same for 60 minutes; chosen on the approval card, it holds in the current workspace only. **Ask** shows the approval card before each call; where nobody can answer, as in a background task, the tool is left out. **Deny** removes the tool from runs. The layout of these pages is in [ui/SETTINGS.md](ui/SETTINGS.md).

| Tool                                                   | Before you change anything                                                                                       |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Every built-in tool not named below                    | **Always Allow** in chat and background tasks                                                                    |
| `memory`                                               | **Ask** for `remember` and `forget`; `search` is allowed                                                         |
| `bot` actions `create`, `update`, `delete`, `task`     | **Ask**, until you choose **Allow always** on the card                                                           |
| `mdl__…`                                               | **Ask**                                                                                                          |
| MCP tools                                              | The tool's own setting; else allowed when the server is saved as **Never require approval**; else **Ask**        |
| Voice                                                  | Calls that only read are allowed. Calls that write, run something, reach outside or cost money start on **Ask**. |
| `ask`, `profile`                                       | Always on, no switch                                                                                             |
| `tool_search`, `workspace`, `board_post`, `board_read` | Always allowed, no row in Settings                                                                               |

The `bot` tool has one row for the whole tool and one per action (**Create bot**, **Change bot**, **Delete bot**, **Change bot task**, **List bots**, **Show bot**, **Read bot chats**, **Bot job status**, **Send task to bot**, **Run bot task**, **Answer bot's coding agent**, **Type in bot terminal**, **Stop bot**). The stricter of the two counts.

Some calls ask every time, whatever the setting: `profile` `write`, `task` `delete` and `run`, `plugin_tool` `install`, `update` and `uninstall`, `application` `record_start`, `use_web_browser` `sign_in` and a tab over Tor, `bot` `send` to a bot of another user, and `bot` `type` of a program command. File and command tools also ask for folders outside the trusted ones, credential files, sites not yet allowed and commands outside the sandbox. Three more places narrow a tool list: a bot's **Tools**, a task's **Allowed tools** and a channel's **Tools**.

## Tool families

### Files: `read`, `write`, `edit`, `patch`

All four work on UTF-8 text files. A relative path starts at the workspace's files folder and `~` is the home folder. A symbolic link is refused, and so is a file that changed between the permission check and the read or write.

- `read` takes `path`, `offset` (first line, counted from 1) and `limit`. One call returns at most 2,000 lines or 50 KiB; a notice then gives the offset to go on from. A file over 2 MiB cannot be read whole, only in slices. A single line over 50 KiB is not returned.
- `write` takes `path` and `content`. Missing folders are created. The text goes to a temporary file in the same folder, which then replaces the target; an existing file keeps its mode.
- `edit` with `replace` takes `path` and `edits` (pairs of `oldText` and `newText`), or one pair alone. Every `oldText` is matched against the file as it was before the call and must occur exactly once; replacements must not overlap. CRLF line endings are kept. Files over 2 MiB are refused.
- `edit` with `undo` reverts the most recent `write`, `edit` or `patch` of the chat, and `redo` applies the last undone one again. Both refuse when a file changed since. The history holds the last 100 operations and about 16 MiB of content, lives in memory for the 10 most recently used chats, and is lost when the app restarts. A file over 2 MiB cannot be restored.
- `patch` takes one `input` in the `*** Begin Patch` / `*** End Patch` format with `Add File`, `Delete File` and `Update File` parts and an optional `Move to`. Context lines are matched exactly, then without trailing spaces, then trimmed. All changes are worked out first; files are written before others are deleted. The result lists the files as `A`, `M` and `D` lines.

### Commands: `bash` and `process`

`bash` runs a shell command inside the filesystem sandbox described in [PERMISSIONS.md](PERMISSIONS.md). Its fields are `command`, `workdir`, `additionalRoots` (folders it writes outside the workspace), `readRoots` (folders or files it only reads), `allowHosts` (up to 20 sites), `env`, `yieldMs`, `background`, `timeout` (seconds, up to 86,400), `pty` and `elevated`.

- A command still running after `yieldMs` (10 seconds by default, 540 seconds when `timeout` is set) moves to the background, and the call returns a `sessionId` for `process`. `background: true` returns at once. No call waits longer than 540 seconds.
- The result is standard output and standard error as one text, cut to its last 2,000 lines or 50 KiB. When it is cut, the full output is in a log file that the notice names (up to 64 MiB).
- `pty: true` runs the command in a pseudo-terminal for programs that need one; it is ignored on Windows. Without it, colours and pagers are switched off for the command.
- `elevated: true` runs the command outside the sandbox. It always asks, gives no administrator rights, and cannot be combined with `env`.

`process` works on the commands of its own chat. `list` shows the live sessions and the finished earlier runs. `poll` waits up to `timeout` milliseconds (5,000 by default, 540,000 at most) and returns the output since the last poll. `log` pages through the output by line (200 lines by default). `send-keys` sends a named key (Enter, Tab, Escape, Backspace, Ctrl+C, Ctrl+D, Ctrl+Z, Ctrl+L, the arrow keys) or literal text to a session started with `pty: true`; Ctrl+C interrupts any session. `kill` ends the whole process tree (SIGTERM by default). A session keeps the last 500,000 characters of its output, and 20 finished sessions are kept per chat. Sending keys to a command that runs outside the sandbox asks first.

### Web: `search_web` and `fetch_web_page`

- `search_web` takes `query`, `count` (1 to 20, default 5) and, when more than one search service is configured, `engine`. It returns title, address and description per result. A request has 20 seconds and reads at most 2,000,000 bytes. A query that contains a stored key or token is blocked.
- `fetch_web_page` takes `url` and `maxChars` (at least 100, default 20,000). It reads public HTTP and HTTPS addresses only, follows 3 redirects, waits 30 seconds per request and reads at most 1,000,000 bytes of text, HTML, JSON, XML or JavaScript. HTML becomes plain text without scripts, styles, comments and hidden elements; JSON is pretty-printed. An address that carries a stored key or token is blocked.

### The browser tool and its two browsers

`use_web_browser` has 15 actions: `status`, `start`, `stop`, `tabs`, `open`, `focus`, `close`, `navigate`, `snapshot`, `screenshot`, `pdf`, `archive`, `console`, `act` and `sign_in`. `act` has 10 kinds: `click`, `type`, `press`, `hover`, `drag`, `select`, `fill`, `wait`, `evaluate`, `scroll`.

**In a chat with a window** it drives the browser pane beside the chat ([BROWSER.md](BROWSER.md)).

- `snapshot` returns the page title, its text (4,000 characters unless `maxChars` says otherwise) and up to 200 interactive elements with refs such as `e12`, those on screen first. Other actions use the refs.
- `open` takes `route`: `direct`, `private`, `proxy`, `vpn` or `tor` ([BROWSER_ROUTES.md](BROWSER_ROUTES.md)). A Tor tab asks first.
- Without `targetId` an action goes to the tab the reply last used, else the tab on screen, else the chat's last tab. `close` and `stop` close only tabs the assistant opened in this chat.
- `screenshot` (viewport, `fullPage` or one `ref`), `pdf` and `archive` (MHTML) save a file and a record `<file>.json` with address, title, time, route and SHA-256. The default folder is the workspace's library.
- `console` returns the last 50 messages by default, out of 100 kept per tab.
- An action has 15 seconds, 60 over Tor.
- `sign_in` fills a login the user saved, after the user approved the call; the card shows the site and the username. The model gets the username only. Afterwards screenshots, PDFs, archives and page scripts are refused on that page. Saved logins work in direct tabs only.
- An action that carries a stored key or token is blocked.

**In a background run** (a background task, a chat from a chat app) the tool drives its own headless Google Chrome instead, which must be installed. It connects directly only: another `route` is refused, and in a workspace set to Tor, proxy or VPN the call needs an explicit `route: "direct"`. `sign_in` is refused there. Requests pass the same network shield checks as the pane, and the browser closes when the run ends.

### Media and model operations

`media` takes `kind` (`image`, `video`, `sound`), `prompt`, `count` (images only, 1 to 3), `directory`, and one option object per kind built from the inputs of the model chosen under **Settings › Chat**. An option named `url` may point to a local image or sound file of up to 20 MiB. Files are saved in the workspace's library unless `directory` says otherwise, and their paths are returned. See [MEDIA.md](MEDIA.md).

A `mdl__` tool posts its input to the endpoint that the model's plugin declares, with the provider's key. Each call counts as a paid call. Voice and background tasks never get `media` or `mdl__` tools.

### Memory and knowledge

- `memory`: `search` takes `query` (3 to 500 characters). `remember` takes `fact` (up to 2,000 characters). `forget` takes `match` (3 to 500 characters) and deletes every fact that contains it as whole words. See [MEMORY.md](MEMORY.md).
- `knowledge` takes `query` or `queries` (up to 3 phrasings), or a `chunkId` to read a passage with its neighbours, and `count` (1 to 20). It returns passages with path and line numbers. See [KNOWLEDGE.md](KNOWLEDGE.md).

### `skill`

`list` returns the skills with their descriptions. `load` loads one by exact name; its instructions arrive on the next model turn. `unload` ends it. A skill whose instructions are larger than a quarter of the model's context window is refused. See [SKILLS.md](SKILLS.md).

### `task`

`create` needs a name and a prompt in `request`; everything else is optional: what starts the task (one trigger or up to 10), model, tools, skills, MCP tools, folder, ceilings. Tools, skills or MCP tools left out on `create` give the task none of them. A task the assistant creates waits for the user's approval on the task's page and does not run before; changing its prompt, start, tools, skills, MCP tools, folder, model, ceilings or `propose` makes it wait again. `delete` and `run` ask each time. `list` returns each task with its last 5 runs. Inside a background task the tool can only list. See [TASKS.md](TASKS.md).

### `plugin_tool`

`list` shows the installed plugins, `catalog` the registry, `info` both for the ids given. `install`, `update` and `uninstall` take a list of ids, change one plugin after the other, and ask first each time. Built-in plugins cannot be removed. The MCP tools a new plugin brings can be loaded in the same run. See [PLUGINS.md](PLUGINS.md).

### `application`

- `settings` returns theme, language, font, chat text size, zoom, tray, keep awake, notifications, sound feedback, agent messaging and update channel. It changes nothing.
- `map` opens OpenStreetMap in the browser pane at `latitude` and `longitude` (`zoom` 0 to 19, default 13, with an optional marker). In a chat from a chat app it returns the address instead.
- `script_list`, `script_load` and `script_run` run plugin scripts that draw in the chat ([PLUGIN_SCRIPTS.md](PLUGIN_SCRIPTS.md)). `script_load` returns a script's instructions and comes before `script_run`.
- `record_start` records the microphone, the camera or the screen into a WebM file in the background. It asks every time and returns a recording id and a path at once. `duration` is 1 to 600 seconds. `record_status` with `wait` waits up to 9 minutes; `record_stop` ends the recording. For the screen, `target` is `full_screen`, `workspace` or `application`; without it the user picks the display or window (`record_select_source`). The default folder is the workspace's library. A recording needs an open app window, and each source records one thing at a time.

### `ask`

One to three questions, each with an id, a `header` (up to 12 characters), the `question` (up to 500) and two or three options (`label` up to 80, `description` up to 240). The interface adds a free answer to every question. Background runs, chats from chat apps, voice and subagents do not have it.

### `channels`

`list` returns the channels with chat app, account and state (off, starting, ready, error). `state` returns one channel: the linked people with the conversation that reaches each, and the places it can post to. `send` needs `channel` and `text`, and a `conversation` unless exactly one person is linked directly; the channel must be ready. See [CHANNELS.md](CHANNELS.md).

### `workspace`

`list` returns each workspace with name and folder, marked current, sealed or missing. `switch` exists only in a chat from a chat app and works only in a turn that the user's own message started: the turn goes on in the other workspace, and calls after it in the same model turn are skipped. Into or out of a sealed case nothing is carried over.

### `profile`

`read` and `write` take `kind`: `identity`, `soul` or `user`. `write` replaces the whole file and asks every time. `complete` ends the first-run setup once all three have content. Anonymous chats, bots and background tasks do not have it.

### `bot` and the board

`bot` is the assistant's one tool for the user's bots: `list`, `show` and `read` look, `create`, `update`, `delete` and `task` change bots and their background tasks, `send` hands a bot a task, `run` starts one of its background tasks, `status` and `stop` follow and stop jobs, `answer` replies to a bot's coding agent, and `type` types into the terminal of a bot's coding agent. One call takes up to 20 bots for `create`, `update` or `delete`, up to 10 answers, and up to 20 keys. `type` asks before a program command, before a key that picks something, and whenever the terminal waits for the user. See [BOTS.md](BOTS.md).

`board_post` writes a note of up to 2,000 characters on the workspace's white board; a bot mentioned with `@` and its name (up to 10 per note) is shown the note once. A note with an `@` before a word that is no bot's name is refused, and a bot whose own work led to the note is not shown it. `board_read` returns the 20 newest notes with what each mentioned bot did, and the first 500 characters of its report. With **Bot** set to **Deny**, the assistant has neither `bot` nor the board, and bots cannot send each other work.

### MCP tools

Each tool of an enabled server becomes `mcp__<server>__<tool>`, with ids kept to letters, digits, `_` and `-` and to 64 characters. A tool definition over 64 KiB is rejected. A result passes on up to 3 images. Connections open on first use, are shared between runs and close after 5 idle minutes. A server's `readOnlyHint` is the server's own claim. By design it does not let a tool run beside other calls or reach parallel subagents, and it does not allow a call without asking. Servers, sign-in and the tool list are in [MCP.md](MCP.md).

## Subagents

`subagent` takes `tasks`: 1 to 9 entries, each with `id`, `task`, optional `tools` (narrows the set) and `maxTurns` (1 to 100, default 100).

- **One task** gets the parent's tools except `subagent`, `ask`, `skill`, `workspace`, `bot`, the board tools, the bot-only tools, and the `undo` and `redo` of `edit`.
- **Two or more tasks** run at the same time with read-only tools only: `read`, `search_web`, `fetch_web_page`, `knowledge`.
- Tools that would need the user's approval are dropped. In a chat from a chat app they run without asking, as the parent's do.
- A subagent sees nothing of the chat, starts with the core tools and loads others with `tool_search`, and cannot start subagents.
- **Budget.** A tenth of the run's tool calls and output is kept for the parent; the rest of what is left is split evenly between the tasks.
- **Reports.** Each report is cut to 12,000 characters, or to 36,000 divided by the number of tasks when that is less. Results come back in the order of the tasks, each as completed, cancelled, failed or exhausted. One failed subagent does not cancel the others.
- **Time and slots.** One call may take 60 minutes. At most 9 subagents run at the same time across the assistant's chats and background tasks, and another 9 across the bots; the others wait for a free slot.
- **Model.** A main chat uses the model picked under **Settings › Chat**, row **Subagent model**; without one, the chat's own. The pick is ignored when its provider is gone, when it is the chat's model anyway, or when the chat runs on a local model and the pick is hosted. Bots and tasks always use their own model.

The chat shows the progress of each task while it runs.

## Other kinds of run

- **Voice.** A voice session on a realtime model that supports tools gets a fixed list, all loaded, with no `tool_search`: `read`, `write`, `edit`, `patch`, `bash`, `process`, `search_web`, `fetch_web_page`, `use_web_browser`, `application`, `channels`, `profile` and `task`, each under its voice setting. It has no MCP tools and no `mdl__` tools. It adds `confirm_action`, with which the model answers a waiting approval after the user said yes or no aloud; approvals it cannot settle need a click on the approval card. A page action other than `hover`, `wait` and `scroll` always waits for a click.
- **Background tasks.** The tasks profile allows only `read`, `write`, `edit`, `patch`, `bash`, `process`, `search_web`, `fetch_web_page`, `use_web_browser`, `application`, `channels`, `knowledge`, `skill`, `subagent`, `task` and `tool_search`, plus the MCP tools picked for the task. A task with a tool list has exactly the tools picked under **Allowed tools**. `tool_search` is not among them, so all of them are loaded at the start. Nobody can answer, so tools set to **Ask** are left out and a call that needs approval is refused, and the browser is the headless one. See [TASKS.md](TASKS.md).
- **Chats from chat apps.** The run counts as a background run: no `ask`, the headless browser, and `workspace` gains `switch`. For a linked person, a call that would ask runs at once; what is denied stays denied. The channel's own picks can remove tools, skills and MCP tools. See [CHANNELS.md](CHANNELS.md).
- **Chats on a coding agent.** The coding agent brings its own tools for files, commands and the web. The app offers it only `plugin_tool`, `bot`, `board_post`, `board_read`, `workspace` and `channels`, as an MCP server named `kucedr`, under the chat's tool settings. Tool search, limits and hooks of this page do not apply to the agent's own tools. A background task on a coding agent gets none of the app's tools. See [CODING.md](CODING.md).
- **Anonymous chats.** No `profile`, no `memory`, no `bot` and no board.

## The one-function tools of bots

A bot does not get tools with actions. Each action is a tool of its own that takes only the fields that action reads. The tables are in `src/shared/splits/`; `splitTool` builds each one from the parent tool made for the run, and reuses the parent's run, access check and Settings permission with the action fixed.

| Parent            | Functions                                                                                                                                                                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `process`         | `process_list`, `process_poll`, `process_log`, `process_send_keys`, `process_kill`                                                                                                                                                                                  |
| `edit`            | `edit_replace`, `edit_undo`, `edit_redo`                                                                                                                                                                                                                            |
| `use_web_browser` | 24: `web_browser_` followed by `status`, `start`, `stop`, `tabs`, `open`, `focus`, `close`, `navigate`, `snapshot`, `screenshot`, `pdf`, `archive`, `console`, `click`, `type`, `press`, `hover`, `drag`, `select`, `fill`, `wait`, `evaluate`, `scroll`, `sign_in` |
| `application`     | 15: `settings`, `show_map`, `script_list`, `script_load`, `script_run`, and `record_microphone_`, `record_camera_` and `record_screen_` each with `start`, `status`, `stop`, and `record_screen_select_source`                                                      |
| `media`           | `create_image`, `create_video`, `create_sound`                                                                                                                                                                                                                      |
| `channels`        | `channel_list`, `channel_state`, `channel_send`                                                                                                                                                                                                                     |
| `bot`             | `bot_list`, `bot_show`, `bot_send`, `bot_answer`, `bot_status`, `bot_stop`                                                                                                                                                                                          |
| `terminal`        | `terminal_open`, `terminal_stop`                                                                                                                                                                                                                                    |
| `memory`          | `memory_search`, `memory_remember`, `memory_forget`                                                                                                                                                                                                                 |
| `skill`           | `skill_load`, `skill_list`, `skill_unload`                                                                                                                                                                                                                          |
| `setup`           | `setup_show`, `setup_add`, `setup_change`, `setup_remove`                                                                                                                                                                                                           |

- **How many.** 71 functions from 11 parents. A bot can be given 69 ids: the 8 tools without actions (`read`, `write`, `patch`, `bash`, `subagent`, `search_web`, `fetch_web_page`, `knowledge`) and every function except those of `memory`, `setup` and `skill`, which the app gives by itself.
- **On by default.** A new bot starts with 21: `read`, `write`, the three `edit` functions, `patch`, `bash`, the five `process` functions, `subagent`, the six `bot` functions and the two `terminal` functions. The six `bot` functions stay whatever is picked.
- **Brought along.** A page action that needs a ref (`click`, `type`, `hover`, `drag`, `select`, `fill`) brings `web_browser_snapshot`; `script_run` brings `script_list` and `script_load`; `bash` brings `process_poll`; `terminal_open` brings `terminal_stop`.
- **Main chat only.** Of the 13 actions of `bot`, a bot has six. `create`, `update`, `delete`, `task`, `read`, `run` and `type` stay with the assistant. A bot never gets `profile` or `task`.
- **Bot-only tools.** `caller` asks whoever handed the bot its task. `notify` gives the user a notification (up to 300 characters). `setup` reads and changes the bot's own background tasks (task text up to 4,000 characters), in a chat with the user only. `terminal` opens a terminal where the program of a coding agent (`claude`, `codex`, `pi`, `cline`, `opencode`) works as the bot. Bots also get `board_post` and `board_read`.
- **Loading.** Bots use `tool_search` as the assistant does. The functions of the core tools and of the bot's own tools start loaded; browser, media, application, channel and memory functions wait.

Which tools a bot has, **Ask first**, and what a bot may do alone are in [BOTS.md](BOTS.md).

## Decisions

- **`tool_search` is the only way to load a tool.** A direct call to a tool that is not loaded is never run and does not load it. The error names the query that loads it, so the model recovers in one turn.
- **One filter for every list.** The first tool list of a run, what a subagent gets, and every later re-read of MCP tools pass the same `filterEligibleTools`.
- **Nothing is preloaded from the text of a message.** The start set depends only on the run, which keeps the tool list stable from call to call.
- **The start set is a list in code,** `CORE_TOOL_IDS`, not a flag on each tool. Only MCP tools carry a flag (`upfront`).
- **Voice has a fixed list** and no `tool_search`.

## Implementation reference

| Path                                                                                                                       | What it holds                                                                             |
| -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `src/main/agent/tools/tool.ts`, `category.ts`                                                                              | The two helpers that build a tool, the default time and output limits, the ten categories |
| `src/main/agent/tools/core/`                                                                                               | `read`, `write`, `edit`, `patch`, `bash`, `process`, `subagent` and their shared limits   |
| `src/main/agent/tools/web/`                                                                                                | `search_web`, `fetch_web_page`, `use_web_browser` and the browser code under `browser/`   |
| `src/main/agent/tools/media/`, `model/`                                                                                    | `media` and the `mdl__` tools                                                             |
| `src/main/agent/tools/application/`, `system/`, `assistant/`                                                               | `application`, `ask`, `channels`, `workspace`, `profile`                                  |
| `src/main/agent/tools/memory/`, `knowledge/`, `skills/`, `tasks/`, `plugins/`                                              | `memory`, `knowledge`, `skill`, `task`, `plugin_tool`                                     |
| `src/main/agent/tools/mcp/`                                                                                                | MCP tools: names, limits, loader, connection pool                                         |
| `src/main/bots/tools/`, `src/main/bots/board/tools.ts`                                                                     | `bot`, the bot-only tools, the board tools, `split.ts`                                    |
| `src/shared/bot_splits.ts`, `src/shared/splits/`, `bot_tools.ts`, `bot_ids.ts`, `bot_needs.ts`, `main_call.ts`             | The one-function tools of bots and their defaults                                         |
| `src/shared/agent_tools.ts`, `src/shared/bot_functions.ts`                                                                 | Profiles, the tasks list, what voice never gets, the `bot_` permission ids                |
| `src/main/agent/runner/run_builtin_tools.ts`, `run_stream.ts`, `run_tools.ts`                                              | The built-in list, the pipeline, the start set                                            |
| `src/main/agent/runner/run_discovery.ts`, `rank.ts`, `run_discovered.ts`, `run_request_tools.ts`                           | `tool_search`, the ranking, restored tools, deferred tools                                |
| `src/main/agent/runner/run_tool_calls.ts`, `run_tool_call.ts`, `run_tool_limits.ts`, `run_limit_output.ts`, `untrusted.ts` | Order of calls, the steps of one call, limits, the output cap, untrusted marking          |
| `src/main/agent/execution/capability.ts`, `budget.ts`                                                                      | What each call does and which calls always ask; the run's budget and a subagent's share   |
| `src/main/agent/agent_profiles.ts`, `agent_store.ts`, `permissions/decide.ts`                                              | Default permissions, saved settings, the baseline per agent                               |
| `src/main/agent/system/system_add_tools_prompt.ts`, `waiting.ts`, `servers.ts`                                             | What the system prompt says about tools                                                   |
| `src/main/agent/realtime_voice/create.ts`, `confirm.ts`                                                                    | The tools of a voice session                                                              |
| `src/main/agent/coded.ts`, `runner/serve.ts`                                                                               | The app's tools offered to a coding agent                                                 |
| `src/renderer/src/pages/settings/pages/assistant/tools/`, `mcptools/`                                                      | The Tools and MCP tools pages                                                             |
