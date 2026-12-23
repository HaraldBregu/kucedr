# Kucedr tools

The tools a Kucedr skill may instruct. Nothing else exists: no coding-agent tools such as Grep, Glob or Task, no slash commands. An MCP tool (`mcp__<server>__<tool>`) only when the user asks for one; a bot has only the MCP tools picked for it.

The main agent and its bots share these tools under different ids. A tool with actions is, for a bot, one tool per action. Name each step with the id from the column for whoever runs the skill; for a skill both use, give both: `use_web_browser` action `snapshot` (bot: `web_browser_snapshot`).

"Optional" marks a tool that exists only when the user turned it on or configured it. A skill that needs one says so in `compatibility` and tells the reader what to do when the tool is absent.

## Files and commands

| Agent | Bot | Does |
|---|---|---|
| `read` | `read` | Read one text file, or a slice with `offset` and `limit`. |
| `write` | `write` | Create or overwrite one text file. |
| `edit` action `replace`, `undo`, `redo` | `edit_replace`, `edit_undo`, `edit_redo` | Replace one exact text match in a file; undo or redo a change. |
| `patch` | `patch` | Apply one patch across several files (`*** Begin Patch` format). |
| `bash` | `bash` | Run a shell command in the sandbox: search, list, move, build, test. Writes stay in the workspace unless the folder is named in `additionalRoots`; `elevated: true` runs outside the sandbox after approval. Not for reading or writing file contents. A bot working on another user's task has none. |
| `process` action `list`, `poll`, `log`, `send-keys`, `kill` | `process_list`, `process_poll`, `process_log`, `process_send_keys`, `process_kill` | Follow or drive a command `bash` started. |

## People and delegation

| Agent | Bot | Does |
|---|---|---|
| `ask` | `ask` | Pause so the user picks from options; only in a chat with the user. One to three questions, two or three options each. |
| `subagent` | `subagent` | Delegate independent, long work to one to three subagents; two or three in one call get read-only tools. They never see the chat or the skill: put every needed detail in the prompt. They have no `ask`, `skill`, `subagent`, `bot`, `terminal_*`, `caller` or `setup_*` tools. |
| `bot` action `list`, `show`, `send`, `answer`, `status`, `stop` | `bot_list`, `bot_show`, `bot_send`, `bot_answer`, `bot_status`, `bot_stop` | Find bots, hand one work, answer it, follow or stop it. Only the agent has `create`, `update`, `delete`, `task` (one background task of a bot), `run` (start one now), `read` (a bot's chats, runs and memory) and `type` (into a bot's terminal), and its `stop` ends everything a bot works on. |
| none | `terminal_open`, `terminal_stop` | A task in a terminal where a coding agent's own program works as the bot, asking the user before it writes or runs anything; not on every bot. |
| none | `caller` | Ask whoever handed the bot its task a question or for permission. |

## Web, screen and media

| Agent | Bot | Does |
|---|---|---|
| `search_web` | `search_web` | Search the web. Optional: needs a search engine configured. |
| `fetch_web_page` | `fetch_web_page` | Fetch a URL as readable text. |
| `use_web_browser` action `status`, `start`, `stop`, `tabs`, `open`, `focus`, `close`, `navigate`, `snapshot`, `screenshot`, `pdf`, `archive`, `console`, `sign_in` | `web_browser_` plus the action: `web_browser_open`, `web_browser_snapshot`, `web_browser_sign_in` | Drive the browser pane. |
| `use_web_browser` action `act` with `kind` `click`, `type`, `press`, `hover`, `drag`, `select`, `fill`, `wait`, `evaluate`, `scroll` | `web_browser_` plus the kind: `web_browser_click`, `web_browser_fill` | Interact with the open page. |
| `use_computer` action `screenshot`, `left_click`, `double_click`, `right_click`, `mouse_move`, `left_click_drag`, `scroll`, `type`, `key`, `open_app`, `list_apps`, `wait` | `computer_` plus the action: `computer_screenshot`, `computer_left_click` | Real mouse and keyboard on the user's screen. Optional, and only in a chat with the user. |
| `media` with `kind` `image`, `video`, `sound` | `create_image`, `create_video`, `create_sound` | Generate media with the configured provider. A bot has each only when it is picked for it. |

## App, knowledge and memory

| Agent | Bot | Does |
|---|---|---|
| `application` action `settings`, `map`, `script_list`, `script_load`, `script_run` | `settings`, `show_map`, `script_list`, `script_load`, `script_run` | App settings, a map, plugin scripts. A bot has each only when it is picked for it. |
| `application` action `record_start`, `record_status`, `record_stop` with `source` `microphone`, `camera` or `screen`; `record_select_source` | `record_microphone_start`, `record_camera_status`, `record_screen_stop` and so on; `record_screen_select_source` | Record sound, camera or screen. A bot has each only when it is picked for it. |
| `knowledge` | `knowledge` | Search the user's indexed documents; read around a result by `chunkId`. |
| `memory` action `search`, `remember`, `forget` | `memory_search`, `memory_remember`, `memory_forget` | Look up saved facts; save or delete a durable fact about the user, only on explicit request. |
| `skill` action `load`, `list`, `unload` | `skill_load`, `skill_list`, `skill_unload` | Load another skill by name, list skills, or unload a loaded skill when its task is finished. A bot sees only the skills picked for it. |
| `profile` action `read`, `write`, `complete` | none | Read or replace the identity, soul or user profile. |
| `task` action `list`, `create`, `update`, `delete`, `run` | none | The app's scheduled or on-demand background tasks. New tasks start disabled. |
| `bot` action `task` | `setup_show`, `setup_add`, `setup_change`, `setup_remove` | A bot's background tasks; the bot's own tools for them only in a chat with the user. |
| `workspace` action `list` | none | The user's workspaces, each with its name and folder. |
| `plugin_tool` | none | Find, install, update or remove Kucedr plugins. |

Plugin scripts (charts, backups, the Knowledge mirror and whatever other plugins add) are not tools. A skill runs one with `application` action `script_load` with the script `name` first (bot: `script_load`), then action `script_run` with the input the loaded instructions describe (bot: `script_run`).
