# Bot tools

What a bot on a model can use, how `toolsOff`, `tools`, `toolsAsk` and `mcp` set it, and what to turn on for which job. A bot on a coding agent has that agent's tools instead, and none of these fields apply; of the app's tools it has only those for other bots, `caller` and `setup`.

## How a bot sees its tools

A bot has the main agent's tools, but each tool with actions is one tool per action: `use_web_browser` action `open` is `web_browser_open`, `process` action `poll` is `process_poll`. Write a bot's description with these ids.

## toolsOff

Every tool is on unless switched off. Each entry is either:

- a main tool id, which switches all its functions off: `use_web_browser`;
- a function id, which switches only that one off: `web_browser_click`.

Default for a new bot, which keeps the files, commands, subagents and other bots, and switches off what reaches outside:

```json
["search_web", "fetch_web_page", "use_web_browser", "use_computer", "knowledge"]
```

Take ids out of it only for what the job needs:

| Take out | For |
|---|---|
| `search_web`, `fetch_web_page` | Looking things up on the web. |
| `use_web_browser` | Clicking through sites, forms and sign-ins in the browser pane. |
| `use_computer` | Driving apps on the user's screen. Only when the user asks for it. |
| `knowledge` | Searching the user's indexed documents. |

Add to it when the job must not have something:

| Add | When |
|---|---|
| `bot` | The bot must work alone, without messages to other bots. It still sees who they are. A bot on a coding agent always can. |
| `bash`, `process` | It must not run commands. |
| `write`, `edit`, `patch` | It must only read files. |
| `subagent` | It must not split work over subagents. |

## tools

Media and application functions are off unless listed here. Give only what the job needs:

| Id | Does |
|---|---|
| `create_image`, `create_video`, `create_sound` | Generate media with the configured provider. |
| `settings` | Read the app's settings, without changing them. |
| `show_map` | Open a place on OpenStreetMap in the browser pane. |
| `script_list`, `script_load`, `script_run` | List, load and run plugin scripts, such as charts. |
| `record_microphone_start`, `record_microphone_status`, `record_microphone_stop` | Record sound. |
| `record_camera_start`, `record_camera_status`, `record_camera_stop` | Record the camera. |
| `record_screen_start`, `record_screen_status`, `record_screen_stop`, `record_screen_select_source` | Record the screen. |

## Always on, never on

- Always on: `ask` (only in a chat with the user), `memory` (except in a task from another user), and `caller` when another agent handed it the work. `setup`, which reads and changes the bot's own background tasks, is there in a chat with the user.
- Follows `skills`: `skill_load`, `skill_list` and `skill_unload` exist only when skills are picked.
- Never: `task` (the app's scheduled tasks are the main agent's), `profile`, and the plugin tool.
- In a task from another user's bot: no `bash` or `process`.

## toolsAsk

Tool ids that ask the user before each use in a chat with them, such as `["bash", "web_browser_click"]`. Nobody is there to answer in the bot's background work, so there they run without asking; in a task from another user they are refused. Use it for tools the user wants to watch, not as a substitute for switching a tool off.

## mcp

MCP tools the bot may use, each as `mcp__<server id>__<tool name>`, the id the tool has in your own tool list, such as `["mcp__macchinazero__news"]`. None when left out: a bot has no MCP tool unless it is named here.
