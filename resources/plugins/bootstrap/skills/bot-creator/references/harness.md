# A bot's work on a coding agent or in a terminal

A bot has no type. A plain message is answered by its model; any one task can run on a coding agent in its place, in a new chat of the bot. The agent works as the bot, with its name, description, memory and notes, in the bot's folder or the workspace files, and brings its own tools, skills and MCP servers. The app adds `caller` to ask whoever handed it the task, in a chat with the user the `setup` tools for its background tasks, and, when they are in the bot's `tools`, `bot_send` and the rest for the other bots and `terminal_open` and `terminal_stop` for terminals of its own.

## Starting it

```json
{ "action": "send", "name": "Forge", "text": "<the full task>", "harness": { "id": "claude" } }
```

- Pass `harness` when the user names a coding agent or a terminal for the task: "start Adam on this with Cline" is `"harness": { "id": "cline" }`. Leave it out for every other message.
- It always starts a new chat. To go on in that chat, send with its `session` and no `harness`; another agent for the same chat is refused.
- A bot has the same field in `bot_send`, without `terminal`.
- A background task has `harness` too, with `id`, `modelId`, `effort` and `toolMode` only. See `tasks.md`.
- The user can pick a coding agent for one chat themselves, in the model list of the chat.

## The harness field

| Field | Rule |
|---|---|
| `id` | Required. The coding agent: `claude`, `codex`, `cline`, `pi` or `opencode`. It must be signed in under Settings → Coding, or the call is refused; for a terminal, its program must be installed instead. There is no action that lists the signed-in ones: ask the user. |
| `modelId` | One of that agent's models. Leave it out unless the user names one: the agent's default is usually right. A wrong one is refused with the agent's models. |
| `effort` | `off`, `minimal`, `low`, `medium`, `high`, `xhigh` or `max`: the agent's thinking levels, not the model efforts. The agent's default when left out. |
| `toolMode` | `coding`: it asks before it changes files or runs commands; `auto`: it does both without asking. When left out, a chat takes the agent's own setting in Settings → Coding, and a terminal asks. Set `auto` only when the user asks. |
| `terminal` | `true`: the agent's own program does the task as the bot in a terminal, in place of a chat. Only in your `send`, from the main chat, and only when the user asks for a terminal. |
| `plan` | `true`: it only plans and changes nothing. Every agent has it. |
| `fast` | `true`: faster, pricier answers, on the Codex models that have them; not in a terminal. |
| `ultra` | `true`: it splits big work over many agents of its own (Claude's ultracode, Codex's ultra effort). In a terminal, Claude's only. |
| `worktree` | Cline only. `true`: each chat works in a detached git worktree of its own, so the files stay untouched; not in a terminal. |
| `retries` | Cline only. Mistakes in a row before it gives up, 1-50. |

Set `plan`, `fast`, `ultra`, `worktree` and `retries` only when the user asks.

## What does not apply

In a chat on a coding agent the bot's `model`, `effort`, `skills` and `mcp` do not apply, and of `tools` only those for the other bots and for terminals. One of these that is in `toolsAsk` is refused there. A task from another user's bot always runs on the bot's model.

## Terminals

Any bot can have terminals beside its chats. In one, the own program of a coding agent (Claude Code, Codex, Pi, Cline or OpenCode) works as the bot, in the bot's folder, with its description, memory and notes:

- **You start one** with `"terminal": true` in the `harness` of a `send`. The result, a failure or a question comes back in this chat.
- **The user starts one** from the bot's chat list and picks the program. It must be installed on the computer, and uses its own sign-in.
- **The bot opens one itself** with `terminal_open`: `agent` and the full task in `text`, or a `session` it opened before to go on there. It goes on with its chat meanwhile, and the result, a failure or a question comes back there. `terminal_stop` ends the work. It has both when `terminal` is in its `tools`.
- A terminal the bot opened changes files and runs commands without asking, whatever `toolMode` says; one opened from a chat that only plans only plans. A bot cannot write into a terminal the user started.
- A bot has at most four terminals of its own at work. It cannot open one in work for another user, in a terminal, or as a helper of a helper. OpenCode from version 2 on works only in terminals the user starts.
- One you start takes the `modelId`, `effort`, `toolMode`, `plan` and `ultra` of your `harness`. One the bot opens from a chat on the same coding agent takes that chat's; every other starts on the program's own defaults.
- Background tasks run in a chat, never in a terminal by themselves. For work in a terminal there, say so in the description or the task: "Open a terminal on codex for the change".
- You see what a terminal shows with `bot` action `read` and its `session`, and type into it with action `type`: `text`, then `keys` such as `Enter`, `Escape`, `Up` or `1`. Use it for what only the keyboard can do, such as a menu or one of the program's own commands; a message for the bot goes with `send`. Send a text with `Enter`, or drop it with `Ctrl+C`, before any other key. The user is asked before a command of the program, a key that picks something, and anything typed while the terminal waits for them.

## Permissions while it works

When you hand a bot work on a coding agent, the agent may stop to ask for a permission or a question. You are told in the chat with the session; a permission you are not told about waits for the user under Activity in the app. A permission is always the user's to give: put it to them, and only after they reply, run `bot` action `answer` with the bot's name, that session and `allow`. A question you can answer yourself, with `answers`.

A terminal puts its permission to the user on its own screen, and `list` and `status` show it under `needs`. The user answers there, or tells you what to pick: then, and only then, press it with action `type`.
