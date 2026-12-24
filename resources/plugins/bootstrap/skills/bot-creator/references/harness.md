# Bots on a coding agent, and bots' terminals

A bot can answer through a coding agent, in place of a model. The agent brings its own tools, skills and MCP servers and works in the bot's folder, or the workspace files. The app adds its own tools to them: `bot_send` and the rest for the other bots, `caller` to ask whoever handed it a task, `terminal_open` and `terminal_stop` for terminals of its own, and in a chat with the user the `setup` tools for its background tasks. They need no approval.

## The harness field

```json
{ "harness": { "id": "claude" } }
```

| Field | Rule |
|---|---|
| `id` | Required. The coding agent: `claude`, `codex`, `cline`, `pi` or `opencode`. It must be signed in under Settings → Coding, or the bot is refused. There is no action that lists the signed-in ones: ask the user. |
| `modelId` | One of that agent's models. Leave it out unless the user names one: the agent's default is usually right. A wrong one is refused with the agent's models. |
| `effort` | `off`, `minimal`, `low`, `medium`, `high`, `xhigh` or `max`: the agent's thinking levels, not the model efforts. The agent's default when left out. |
| `toolMode` | `coding`: it asks before it changes files or runs commands; `auto`: it does both without asking. When left out, a bot that has one keeps it, also on another agent, and a new one takes the agent's own setting in Settings → Coding; in its terminals it then asks. Set `auto` only when the user asks. |
| `plan` | `true`: it only plans and changes nothing. Every agent has it. When left out on update, a bot that only plans goes on so; `false` ends it. |
| `fast` | `true`: faster, pricier answers, on the Codex models that have them; not in a terminal. |
| `ultra` | `true`: it splits big work over many agents of its own (Claude's ultracode, Codex's ultra effort). In a terminal, Claude's only. |
| `worktree` | Cline only. `true`: each chat works in a detached git worktree of its own, so the files stay untouched; not in a terminal. |
| `retries` | Cline only. Mistakes in a row before it gives up, 1-50. |

Set `plan`, `fast`, `ultra`, `worktree` and `retries` only when the user asks.

## What does not apply

On a coding agent, leave out `model`, `effort`, `skills`, `tools`, `mcp`, `toolsAsk` and `online`: the agent uses its own, and such a bot takes no tasks from other users. `effort` beside `harness` and `online` are refused. `transcription`, `folder`, `tasks`, `detail`, the avatar and `description` still apply.

## Terminals

Any bot, on a model or on a coding agent, can have terminals beside its chats. In one, the own program of a coding agent (Claude Code, Codex, Pi, Cline or OpenCode) works as the bot, in the bot's folder, with its description, memory and notes:

- **The user starts one** from the bot's chat list and picks the program. It must be installed on the computer, and uses its own sign-in.
- **The bot opens one itself** with `terminal_open`: `agent` and the full task in `text`, or a `session` it opened before to go on there. It goes on with its chat meanwhile, and the result, a failure or a question comes back there. `terminal_stop` ends the work. A bot on a coding agent always has both; one on a model has them when `terminal` is in its `tools`.
- A terminal the bot opened asks the user before it changes a file or runs a command, whatever `toolMode` says, so work nobody watches waits there. A bot cannot write into a terminal the user started.
- A bot has at most four terminals of its own at work. It cannot open one in work for another user, in a terminal, or as a helper of a helper. OpenCode from version 2 on works only in terminals the user starts.
- On a bot with the same coding agent the program starts with the bot's `modelId`, `effort`, `plan` and `ultra`; any other starts on its own defaults. One the bot opens there only plans when the bot does; one the user opens there does not take the bot's `plan`.
- Work handed to a bot and its background tasks run in a chat, never in a terminal by themselves. For work in a terminal, say so in the description or the task: "Open a terminal on codex for the change".
- You see what a terminal shows with `bot` action `read` and its `session`, and type into it with action `type`: `text`, then `keys` such as `Enter`, `Escape`, `Up` or `1`. Use it for what only the keyboard can do, such as a menu or one of the program's own commands; a message for the bot goes with `send`. Send a text with `Enter`, or drop it with `Ctrl+C`, before any other key. The user is asked before a command of the program, a key that picks something, and anything typed while the terminal waits for them.

## Permissions while it works

When the main agent hands such a bot work with `bot` action `send`, the agent may stop to ask for a permission or a question. You are told in the chat with the session; a permission you are not told about waits for the user under Activity in the app. A permission is always the user's to give: put it to them, and only after they reply, run `bot` action `answer` with the bot's name, that session and `allow`. A question you can answer yourself, with `answers`.

A terminal puts its permission to the user on its own screen, and `list` and `status` show it under `needs`. The user answers there, or tells you what to pick: then, and only then, press it with action `type`.

## Changing it

On update, `harness` replaces the whole setting: send every field that stays. `harness: null`, or giving `model` without `harness`, puts the bot back on a model. It then uses the `tools` and `skills` it had before; after the change read them with `show` and set them for the job.
