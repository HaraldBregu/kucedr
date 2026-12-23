# Bot tools

What a bot on a model can use, how `tools`, `toolsAsk` and `mcp` set it, and what to give for which job. A bot on a coding agent has that agent's tools instead, and none of these fields apply; of the app's tools it has only those for other bots, `terminal_open`, `terminal_stop`, `caller` and `setup`.

## How a bot sees its tools

A bot has the main agent's tools, but each tool with actions is one tool per action: `use_web_browser` action `open` is `web_browser_open`, `process` action `poll` is `process_poll`. Write a bot's description with these ids.

## tools

A bot has the tools in this list and no others. Each entry is either:

- a main tool id, which gives all its functions: `use_web_browser`;
- a function id, which gives only that one: `web_browser_open`.

A function that needs another brings it along: the page actions bring `web_browser_snapshot`, `script_run` brings `script_list` and `script_load`, `bash` brings `process_poll`, `bot_send` brings `bot_answer`, and `terminal_open` brings `terminal_stop`.

Start from this list, which has the files, commands, subagents and other bots:

```json
["read", "write", "edit", "patch", "bash", "process", "subagent", "bot"]
```

Leave out what the job must not have:

| Leave out | When |
|---|---|
| `bot` | The bot must work alone, without messages to other bots. It still sees who they are. A bot on a coding agent always can. |
| `bash`, `process` | It must not run commands. |
| `write`, `edit`, `patch` | It must only read files. Leave out `bash` too: a command can write files. |
| `subagent` | It must not split work over subagents. |

Add only what the job needs:

| Add | For |
|---|---|
| `search_web`, `fetch_web_page` | Looking things up on the web. |
| `terminal` | Opening a coding agent's own program in a terminal for a task, such as Claude Code or Codex for a change in the code. It asks the user before it writes or runs anything. See `harness.md`. |
| `use_web_browser` | Clicking through sites, forms and sign-ins in the browser pane. Only to read pages: `web_browser_open`, `web_browser_snapshot`. |
| `use_computer` | Driving apps on the user's screen. Only when the user asks for it. |
| `knowledge` | Searching the user's indexed documents. |
| `create_image`, `create_video`, `create_sound` | Generating media with the configured provider. |
| `settings` | Reading the app's settings, without changing them. |
| `show_map` | Opening a place on OpenStreetMap in the browser pane. |
| `script_list`, `script_load`, `script_run` | Listing, loading and running plugin scripts, such as charts. |
| `record_microphone_start`, `record_microphone_status`, `record_microphone_stop` | Recording sound. |
| `record_camera_start`, `record_camera_status`, `record_camera_stop` | Recording the camera. |
| `record_screen_start`, `record_screen_status`, `record_screen_stop`, `record_screen_select_source` | Recording the screen. |

A model picks the right tool less well from a long list. A bot that needs the browser rarely also needs the computer.

Using the computer asks the user once in each chat, and starting a recording asks every time. Nobody can answer in a background task or in work handed to the bot, so both are refused there.

## Always on, never on

- Always on: `ask` (only in a chat with the user), `memory` (except in a task from another user), and `caller` when another agent handed it the work. `setup`, which reads and changes the bot's own background tasks, is there in a chat with the user.
- Follows `skills`: `skill_load`, `skill_list` and `skill_unload` exist only when skills are picked.
- Never: `task` (the app's scheduled tasks are the main agent's), `profile`, and the plugin tool.
- In a task from another user's bot: no `bash` or `process`.

## toolsAsk

Tool ids that ask the user before each use in a chat with them, such as `["bash", "web_browser_click"]`. Nobody is there to answer in the bot's background work, so there they run without asking; in a task from another user and in the bot's terminals they are refused. Use it for tools the user wants to watch, not as a substitute for leaving a tool out.

## mcp

MCP tools the bot may use, each as `mcp__<server id>__<tool name>`, the id the tool has in your own tool list, such as `["mcp__macchinazero__news"]`. None when left out: a bot has no MCP tool unless it is named here.
