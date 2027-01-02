---
name: bot-creator
description: Create, change, try out or delete a Kucedr bot - a named helper in the current workspace's Bots sidebar with its own instructions, avatar, model, tools, skills, folder and background tasks. Use when the user asks to make a bot, set one up for a job or a schedule, give a bot tools, skills, a folder or work on a coding agent such as Claude Code or Codex, change what a bot does or when it runs by itself, rename or remove a bot, even if they call it an assistant, agent or helper. Not for handing an existing bot a piece of work, nor for working out which bots a goal needs (mvp-creator).
version: 4.1.0
harnesses: [kucedr]
license: MIT
metadata:
  author: "Harald Bregu"
---

# Kucedr bot creator

Makes, changes and deletes the user's bots through the `bot` tool. The app stores each bot in the current workspace, validates it and shows it in the Bots sidebar. Never write bot files yourself: the settings folder is closed to the agent, and the tool is the only way in.

## How bots work

- **A bot is an agent with its own instructions.** Its `description` is its prompt, sent on every turn; the user sees it as **What it does**; every other bot of the workspace has its first lines in its own prompt, to know what to ask it for. There is no other prompt field.
- **It has no type: each chat keeps what answers in it.** Every bot has a model, which answers a plain message with Kucedr's tools under the bot's ids: one tool per action, such as `web_browser_open` for `use_web_browser` action `open`. A chat started with `harness` in `bot` action `send`, such as `{ "id": "claude" }`, runs on that coding agent as the bot, with the agent's own tools, skills and MCP servers. With `"terminal": true` beside the id, the agent's own program does the task in a terminal as the bot. The user can also pick a coding agent for one chat in its model list, or start a terminal from the bot's chat list, and the bot opens terminals itself with `terminal_open`.
- **It works when asked, or by itself.** In its own chat, when the main agent or another bot hands it work, and in its background `tasks`, each started by a trigger: a schedule, a file change, the app start, a web request, another bot finishing or ending a command in one of its terminals, or a signal of the computer.
- **Bots talk to each other.** With `bot` in its `tools`, a bot can send the others work and messages by itself with `bot_send`. It works on, and the reply comes back to it as a message. You need not carry messages between them.
- **It has its own memory and folder.** Memory is per bot; it works in the workspace files, or in its own `folder`.
- **Only the main chat manages bots.** `create`, `update`, `delete` and `task` are refused in a bot's own chat. In the app each call asks the user once to approve, and is refused in a run that no message of the user started, such as one that answers a bot's report. In a chat that came from a chat app, such as Telegram, where your instructions have a Chat app section, nothing asks. Always get the user's yes in step 7, and change or delete only what they asked for. A call saves nothing when one entry is invalid.

## Workflow

Copy this checklist into your reply and tick it off as you go:

```
- [ ] 1. See what exists
- [ ] 2. Pin down each bot
- [ ] 3. Choose how it answers and what it may use
- [ ] 4. Write its description
- [ ] 5. Add background tasks, if any
- [ ] 6. Pick the avatar
- [ ] 7. Confirm with the user
- [ ] 8. Create in one call
- [ ] 9. Check what was saved
- [ ] 10. Try it out
- [ ] 11. Hand over
```

### Step 1: See what exists

Run `bot` action `list`. It shows each bot with its detail, the start of its description and its background tasks. A new name must not match an existing one, ignoring case. If a bot already does most of the job, offer to change it instead of making another.

### Step 2: Pin down each bot

When the user wants several bots, settle all of them before creating any. Ask the user, with `ask` when it is available, only for what the chat does not already say:

1. **Job**: what the bot is for, with one or two real example requests, and what a good answer looks like.
2. **Abilities**: what it must reach: the web, the browser, the user's documents, images, other bots, a folder.
3. **When it works**: only when asked, or also by itself, and on what (a time, a file change, another bot finishing).
4. **How it answers**: the default model, or a model the user names. When they want its work done by a coding agent such as Claude or Codex, note which: that goes into each hand-off or background task, not into the bot.

### Step 3: Choose how it answers and what it may use

- **Model.** Leave `model` and `effort` out unless the user names them: the app's default applies.
- **Coding agent.** Nothing on the bot sets one. When the user wants its work done on Claude, Codex, Cline, Pi or OpenCode, read `references/harness.md`: pass `harness` when you send the bot that work, and set it on the background tasks that need it. Give the bot its `tools` all the same: its model answers every message that names no agent.
- **Tools.** Read `references/tools.md`. `tools` lists everything the bot has. Start from the starting list there, leave out what the job must not have, and add only what it needs.
- **Skills.** Give `skills` the names of installed skills the job needs, from `skill` action `list`. A long or exact procedure belongs in a skill picked for the bot, not in its description; the skill-creator skill makes one.
- **MCP tools.** List in `mcp` only those the job needs, as `mcp__<server id>__<tool name>`.
- **Folder.** Set `folder` only when the user wants the bot to work outside the workspace files.

### Step 4: Write its description

Read `references/description.md` and write it yourself from the job, in the second person, under 300 words. Open with who the bot is and what it is for in one or two lines, then how it works, step by step with its tool ids, what it hands back, and what it must never do. Give every bot a `detail`: its specialization in a word or two, such as `Researcher`.

### Step 5: Add background tasks, if any

When the bot should work by itself, read `references/tasks.md` and write each task in `tasks`, with its trigger. Without tasks the bot works only when asked. A task whose `event` trigger waits for a bot made in the same call is refused, because that bot does not exist yet: keep it for an `update` after the create. The same holds for a `task` trigger that waits for a task of another bot made in the same call; one that waits for another task of its own bot names it by its place in `tasks` and goes in the create.

### Step 6: Pick the avatar

Choose the picture whose role fits the job best, plus a colour and a shadow:

`architect`, `archivist`, `artist`, `astronomer`, `baker`, `beekeeper`, `cartographer`, `closeup`, `developer`, `dragon`, `filmmaker`, `gardener`, `geologist`, `horned`, `lamplighter`, `mentor`, `musician`, `navigator`, `promoter`, `researcher`, `roboticist`, `secretary`, `soundengineer`, `storyteller`, `student`, `tailor`, `thinker`.

They are dragon mascots dressed for a role: a coding helper is `developer`, a news digest `researcher`, an inbox or calendar helper `secretary`, a marketing writer `promoter`, a tutor `mentor`, a travel planner `navigator`. `dragon`, `closeup` and `horned` are plain mascots for a bot with no clear role. Any other name is refused.

`color` is `#rrggbb`; a strong mid-tone such as `#2f8fd8`, `#d8572f` or `#7a3fd1` keeps the picture readable. `shadow` is `none`, `soft`, `hard` or `glow`. When the user wants their own picture, set `picture` to the absolute path of a png, jpg, gif, webp or avif file, such as one made with `media`, and still give an `image`.

### Step 7: Confirm with the user

Show, per bot: the name, detail, avatar, its model, the tools it will have and those switched off, skills, MCP tools, folder, each background task with its trigger and its coding agent if it has one, and a summary of the description. Change what the user asks until they agree.

### Step 8: Create in one call

Run `bot` action `create` with `bots`, one entry of properties per bot, all in a single call, so that the app asks once for all of them. `references/properties.md` lists every field and its rules; `references/examples.md` has complete calls. Each entry needs `name`, `description`, `image`, `color` and `tools`.

When the call is refused, the error names the problem: fix that property and call again, as `references/troubleshooting.md` says. Never work around the tool.

Then add the tasks kept back in step 5: one `bot` action `update` with each bot's whole `tasks` list in its entry, so the app asks once for all, or action `task` when it is a single one.

### Step 9: Check what was saved

Run `bot` action `show` for each new bot and compare it with what the user agreed: description, model, tools, skills, folder, tasks and triggers. Fix a difference with `update`.

### Step 10: Try it out

Offer to try each bot on one of the user's example requests, and run it only when they agree. Read `references/testing.md` first: the bot sees nothing of this chat, so the request must carry everything it needs, and its reply arrives in this chat by itself. Try a background task with `bot` action `run`. When the reply falls short of what the user called a good answer, fix the description, tools or skills with `update`, and try again.

### Step 11: Hand over

Tell the user the bots are in the Bots section of the sidebar, where they can open each one's chat, edit it, and start its background tasks. For a task started by a web request, tell them to copy its command from the task in the bot's settings: you cannot read its address or secret.

## Changing a bot

1. Read the bot whole with `bot` action `show` and `name`: `list` gives only the start of its description. To improve how it works, also read what it did with action `read`: its chats, its last runs with their errors, and what it remembers.
2. Run `bot` action `update` with `updates`, one entry per bot, all in a single call: `{ "name": "<its current name>", "properties": { <only the fields that change> } }`. Fields left out keep their value.
3. Mind the fields that replace instead of merging; `references/properties.md` lists them. `tasks` replaces the whole list: send every task that stays, with its `id`. To add, change or delete one task, use `bot` action `task` instead, which leaves the others alone. `tools`, `skills`, `mcp` and `toolsAsk` replace their lists: to add one tool, send the list from `show` with it added.
4. Check the result with `show`, as in step 9.

To rename a bot, put the new name in `properties.name`; a name another bot of the workspace has, ignoring case, is refused.

## Deleting a bot

Delete only when the user asked for it. Name the bots and say that their memory goes with them, while their chats stay and move to the main chat list. Then run `bot` action `delete` with `names`, all in a single call. A bot that is working is stopped first.

## Rules

- Never delete a bot, set `online`, or pass `toolMode` `auto` in a `harness` unless the user asked for it: each lets a bot act with less oversight.
- Never put passwords, keys or other secrets in a description or a task: the bot reads them on every turn and they show in its settings.
- Give each bot only the tools, skills and MCP tools its job needs; every extra one is something it can misuse.
- Put every bot of one request into one call.

## Gotchas

- A field beside `action` is refused: a bot's own fields go inside `properties`, or inside each entry of `bots` or `updates`.
- A bot has only the tools in `tools`. A main tool id (`use_web_browser`) gives all its functions, a function id (`web_browser_click`) only that one. `show` lists them as function ids.
- A bot never has `task` or `profile`; it keeps its own background tasks with its `setup` tool. `memory` and `ask` are always on.
- `harness` is no field of a bot: in `create` or `update` it is refused beside `name` and the rest, and belongs in `send` or in a task.
- A chat keeps what it started on. A new task for a coding agent gets a chat of its own: pass `harness` without a `session`, and a `session` without `harness`.
- A bot cannot hand work back up the line that reached it: `bot_send` offers no bot already working on this conversation, the caller included. A helper answers its caller in its reply, or asks it with `caller`.
- There is no action that lists the coding agents. A wrong `harness.id` is refused with the ones the app knows, a wrong `modelId` with that agent's models: offer those to the user. An agent that is not signed in is refused: the user signs in under Settings → Coding first.

## Reference files

- `references/properties.md`: read in step 8 and before any update, for every field, its rules and how update treats it.
- `references/tools.md`: read in step 3, for the tool ids, the default list and what to turn on for which job.
- `references/description.md`: read in step 4, before writing or rewriting a description.
- `references/tasks.md`: read in step 5, for background tasks and their triggers.
- `references/harness.md`: read when the bot's work is to run on a coding agent or in a terminal.
- `references/examples.md`: read when you want complete create and update calls to model one on.
- `references/testing.md`: read in step 10, before trying a bot out.
- `references/troubleshooting.md`: read when `bot` refuses a call or a bot does not behave as set up.
