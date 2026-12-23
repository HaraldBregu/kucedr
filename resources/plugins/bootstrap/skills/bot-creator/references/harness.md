# Bots on a coding agent

A bot can answer through a coding agent, in place of a model. The agent brings its own tools, skills and MCP servers and works in the bot's folder, or the workspace files. The app adds its own tools to them: `bot_send` and the rest for the other bots, `caller` to ask whoever handed it a task, and in a chat with the user the `setup` tools for its background tasks. They need no approval.

## The harness field

```json
{ "harness": { "id": "claude" } }
```

| Field | Rule |
|---|---|
| `id` | Required. The coding agent: `claude`, `codex`, `cline`, `pi` or `opencode`. One the user signed in to in Settings → Coding works in the bot's chat; one that is not signed in is saved with `terminal: true`, where the user signs in with the agent's own program. There is no action that lists the signed-in ones: ask the user. |
| `modelId` | One of that agent's models. Leave it out unless the user names one: the agent's default is usually right. A wrong one is refused with the agent's models. For `claude` with `terminal: true` it is not checked: give `opus`, `sonnet`, `haiku`, `fable` or a full model id. |
| `effort` | `off`, `minimal`, `low`, `medium`, `high`, `xhigh` or `max`: the agent's thinking levels, not the model efforts. The agent's default when left out. |
| `toolMode` | `coding`: it asks before it changes files or runs commands; `auto`: it does both without asking. The agent's own setting in Settings → Coding when left out. Set `auto` only when the user asks. |
| `plan` | `true`: it only plans and changes nothing. Every agent has it. |
| `fast` | `true`: faster, pricier answers, on the Codex models that have them. |
| `ultra` | `true`: it splits big work over many agents of its own (Claude's ultracode, Codex's ultra effort). In a terminal, Claude's only. |
| `worktree` | Cline only. `true`: each chat works in a detached git worktree of its own, so the files stay untouched. |
| `retries` | Cline only. Mistakes in a row before it gives up, 1-50. |
| `terminal` | `true`: the bot's chats show the agent's own program in a terminal, with all of its commands. See below. |

Set `plan`, `fast`, `ultra`, `worktree`, `retries` and `terminal` only when the user asks.

## What does not apply

On a coding agent, leave out `model`, `effort`, `skills`, `tools`, `mcp` and `toolsAsk`: the agent uses its own. `online` is ignored: such a bot takes no tasks from other users. `transcription`, `folder`, `tasks`, `detail`, the avatar and `description` still apply.

## Terminal bots

With `terminal: true`, the user talks to the agent's own program (Claude Code, Codex, Pi, Cline or OpenCode) in a terminal, in the bot's folder, instead of the bot's chat:

- The program must be installed on the computer.
- It starts with the bot's model, effort and permissions, and as the bot with its memory; every chat of the bot shares that memory. The app hears when a turn starts and ends, when a command ends and when the program waits for the user, so each turn counts as the bot's work for other bots' `event` triggers, and a trigger can also wait for the end of a command (see `tasks.md`).
- This agent is only the default: the user may start a terminal chat on another one, and each chat keeps the agent it started with.
- Work handed to the bot and its background tasks each open a new terminal chat on it, without a window; the program closes when the work is done. Replies, answers and later messages go into the terminal the work runs in.
- You see what a terminal shows with `bot` action `read` and its `session`, and type into it with action `type`: `text`, then `keys` such as `Enter`, `Escape`, `Up` or `1`. Use it for what only the keyboard can do, such as a menu or one of the program's own commands; a message for the bot goes with `send`. Send a text with `Enter`, or drop it with `Ctrl+C`, before any other key. The user is asked before a command of the program, a key that picks something, and anything typed while the terminal waits for them.

Set it when the user wants the agent's full terminal, such as Claude Code or Codex as they run on their own.

## Permissions while it works

When the main agent hands such a bot work with `bot` action `send`, the agent may stop to ask for a permission or a question. You are told in the chat with the session; a permission you are not told about waits for the user under Activity in the app. A permission is always the user's to give: put it to them, and only after they reply, run `bot` action `answer` with the bot's name, that session and `allow`. A question you can answer yourself, with `answers`.

A bot in a terminal puts its permission to the user in the terminal, and `list` and `status` show it under `needs`. The user answers there, or tells you what to pick: then, and only then, press it with action `type`.

## Changing it

On update, `harness` replaces the whole setting: send every field that stays, `terminal: true` included. `harness: null`, or giving `model` without `harness`, puts the bot back on a model. It then uses the `tools` and `skills` it had before; after the change read them with `show` and set them for the job.
