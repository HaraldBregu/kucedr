# Bots on a coding agent

A bot can answer through a coding agent the user signed in to in Settings → Coding, in place of a model. The agent brings its own tools, skills and MCP servers and works in the bot's folder, or the workspace files.

## The harness field

```json
{ "harness": { "id": "claude" } }
```

| Field | Rule |
|---|---|
| `id` | Required. The coding agent: `claude`, `codex`, `cline`, `pi` or `opencode`. Only signed-in agents are taken; a wrong id is refused with the list of signed-in ones. There is no action that lists them: use the error, or ask the user. |
| `modelId` | One of that agent's models. Leave it out unless the user names one: the agent's default is usually right. A wrong one is refused with the agent's models. |
| `effort` | `off`, `minimal`, `low`, `medium`, `high`, `xhigh` or `max`: the agent's thinking levels, not the model efforts. The agent's default when left out. |
| `toolMode` | `coding`: it asks before it changes files or runs commands; `auto`: it does both without asking. The agent's own setting in Settings → Coding when left out. Set `auto` only when the user asks. |
| `plan` | `true`: it only plans and changes nothing. Every agent has it. |
| `fast` | `true`: faster, pricier answers, on the Codex models that have them. |
| `ultra` | `true`: it splits big work over many agents of its own (Claude's ultracode, Codex's ultra effort). |
| `worktree` | Cline only. `true`: each chat works in a detached git worktree of its own, so the files stay untouched. |
| `retries` | Cline only. Mistakes in a row before it gives up, 1-50. |
| `terminal` | `true`: the bot's chats show the agent's own program in a terminal, with all of its commands. See below. |

Set `plan`, `fast`, `ultra`, `worktree`, `retries` and `terminal` only when the user asks.

## What does not apply

On a coding agent, leave out `model`, `effort`, `skills`, `toolsOff`, `tools`, `mcp` and `toolsAsk`: the agent uses its own. `online` is ignored: such a bot takes no tasks from other users. `transcription`, `folder`, `tasks`, `detail`, the avatar and `description` still apply.

## Terminal bots

With `terminal: true`, the user talks to the agent's own program (Claude Code, Codex, Pi, Cline or OpenCode) in a terminal, in the bot's folder, instead of the bot's chat:

- The program must be installed on the computer.
- With `claude` and `codex` it starts with the bot's model, effort and permissions, and as the bot with its memory; every chat of the bot shares that memory, and each turn counts as the bot's work for other bots' `event` triggers.
- This agent is only the default: the user may start a terminal chat on another one, and each chat keeps the agent it started with.
- Work handed to the bot and its background tasks open a new terminal chat on it.

Set it when the user wants the agent's full terminal, such as Claude Code or Codex as they run on their own.

## Permissions while it works

When the main agent hands such a bot work with `bot` action `send`, the agent may stop to ask for a permission or a question. You are told in the chat with the session; a permission you are not told about waits for the user under Activity in the app. A permission is always the user's to give: put it to them, and only after they reply, run `bot` action `answer` with the bot's name, that session and `allow`. A question you can answer yourself, with `answers`.

## Changing it

On update, `harness` replaces the whole setting: send every field that stays, `terminal: true` included. `harness: null`, or giving `model` without `harness`, puts the bot back on a model. It then uses the `toolsOff`, `tools` and `skills` it had before; read them with `show` and set them for the job.
