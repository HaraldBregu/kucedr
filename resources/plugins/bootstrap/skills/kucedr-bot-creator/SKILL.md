---
name: kucedr-bot-creator
description: Create, change or delete a Kucedr bot - a named helper with its own description, avatar, tools and skills, shown in the Bots sidebar of the current workspace. Use when the user asks to make a new bot, set one up for a job, change a bot's description, avatar or tools, or remove a bot.
version: 1.11.2
harnesses: [kucedr]
license: MIT
---

# Kucedr bot creator

Makes and edits the user's bots through the `bot` tool. The app stores the bot in the current workspace, validates it and shows it in the sidebar. Never write bot files yourself: the settings folder is closed to the agent, and this tool is the only correct way in.

## Workflow

1. Run `bot` action `list` to see the bots that exist. A new name must not clash with one of them, ignoring case. If `list` is refused here, skip this step: `create` refuses a name that is taken.
2. Pin down each bot; when the user wants several, settle all of them before creating any. Ask the user, with `ask` when it is available, only for what the conversation does not already say:
   - **Job**: what the bot is for, with one or two example requests.
   - **Tools**: what it must be able to do, such as browse the web, make images or search the user's documents.
3. Fill in the properties from the table below. Give every bot a `detail`: its specialization in a word or two, taken from the job. Write the description yourself from the job, in the second person: open with one or two lines that say who the bot is and what it is for, then how it works, how it answers and what it must never do. Keep it under 300 words.
4. Choose the avatar: the picture whose role fits the job best, from the list below, plus a colour and a shadow.
5. Show the user the name, detail, avatar, a summary of the description and the tools that will be on. Make changes until they agree.
6. Run `bot` action `create` with `bots`, a list with one entry of properties per bot, in a single call. The app asks the user once to approve before saving, and saves none of them when one entry is refused.
7. Tell the user the bots are in the Bots section of the sidebar, where they can open its chat or edit it. A task the bot does by itself is not set here: the user asks the bot for it in its own chat.

To read a bot whole, run `bot` action `show` with `name`: `list` gives only the start of each description, while `show` gives the full description and every other field, named as `update` takes them. Read each bot with `show` before changing it. To change bots, run `bot` action `update` with `updates`, a list with one entry per bot, in a single call: each entry is `{ "name": "<its current name>", "properties": { <only the fields that change> } }`. The app saves none of them when one entry is refused. To rename a bot, put the new name in its `properties.name`; a name another bot of the workspace has, ignoring case, is refused. To delete bots, run `bot` action `delete` with `names`, the list of their names, in a single call, and only when the user asked for that: a bot that is working is stopped first, their memory goes with them, while their chats stay.

## Properties

| Field | Value |
|---|---|
| `name` | Required to create. At most 60 characters, such as `Scout` or `Inbox keeper`. |
| `detail` | The bot's specialization in a word or two, at most 60 characters, such as `Developer`, `Researcher` or `Social media`. The user sees it under the name in the bot's settings, and `list` shows it. Not the instructions: those go in `description`. On update, an empty text removes it. |
| `description` | Required to create. The bot's instructions, at most 20,000 characters: it works from them on every turn, the user sees them as **What it does** in the bot's settings, and other bots read the first lines to decide what to ask it. There is no separate prompt field. |
| `image` | Required to create. A picture name from the avatar list. |
| `picture` | Only when the user wants a picture of their own as the avatar: the absolute path of a png, jpg, gif, webp or avif file, such as one you made with `media`. It is shown in place of `image`; on update, giving `image` puts the named picture back. |
| `color` | Required to create. The tile colour as `#rrggbb`; a strong mid-tone such as `#2f8fd8`, `#d8572f` or `#7a3fd1` keeps the picture readable. |
| `shadow` | `none`, `soft`, `hard` or `glow`. `none` when left out. |
| `toolsOff` | Required to create. The ids of the tools switched off. |
| `mcp` | The MCP tools the bot may use, each as `mcp__<server id>__<tool name>`, such as `["mcp__macchinazero__news"]`; these are the ids the tools have in your own tool list. None when left out, so a bot has no MCP tool unless it is named here. Only what the job needs. |
| `toolsAsk` | Ids of tools that ask the user before each use in a chat with them. When the bot works in the background nobody can answer, so it uses them without asking. |
| `skills` | Skill names the bot may load. None when left out. List the installed ones with `skill` action `list`. |
| `model` | `{ "providerId": "...", "modelId": "..." }`. Leave it out to use the app's default model unless the user names one. |
| `harness` | `{ "id": "...", "modelId": "...", "effort": "...", "toolMode": "...", "plan": true, "fast": true, "ultra": true }`, only when the user wants the bot to run on a coding agent such as Claude or Codex. Take the id and model from `bot` with action `harnesses`. `effort` is `off`, `minimal`, `low`, `medium`, `high`, `xhigh` or `max`, not one of the model efforts below. `toolMode` `coding` asks before it changes files or runs commands, `auto` does both without asking; left out, the agent's own setting in Settings applies. Set `plan` (it only plans), `fast` (Claude and Codex models that have it) and `ultra` (it splits big work over many agents) only when the user asks. The agent brings its own tools, skills and MCP servers, so leave out `model`, `skills`, `toolsOff`, `mcp` and `toolsAsk`. |
| `transcription` | `{ "providerId": "...", "modelId": "..." }`, the speech-to-text model that writes down what the user dictates in the bot's chats. Leave it out to use the one in Settings unless the user names one. |
| `effort` | `none`, `instant`, `minimal`, `low`, `medium`, `high`, `xhigh` or `max`. Leave it out unless the user asks. |
| `online` | `true` lets other users' bots hand it tasks. Only when the user asks. |

### Tools

A new bot starts with the core tools on: `read`, `write`, `edit`, `patch`, `bash`, `process` and `subagent`, and with `bot`, so it can ask the user's other bots for what they know or hand them part of its work; its prompt lists them. The system tools (`memory`, `ask` and the bot's own `setup`) are always on. A bot never has `profile` or `application`; those are the main agent's. So by default `toolsOff` is:

```json
["search_web", "fetch_web_page", "use_web_browser", "use_computer", "media", "knowledge", "task"]
```

Add `bot` to that list only when the user wants a bot that works alone. When a bot hands work to a bot on a coding agent and that agent needs a permission, the bot asks the user in its chat; there is no setting to skip that. Take ids out of the list only for what the job needs:

| Id | Turn it on for |
|---|---|
| `search_web`, `fetch_web_page` | Looking things up on the web. |
| `use_web_browser` | Clicking through sites, forms and sign-ins. |
| `use_computer` | Driving apps on the user's screen. |
| `media` | Making images, video or sound. |
| `knowledge` | Searching the user's indexed documents. |
| `task` | Managing scheduled tasks. |

## Avatars

The pictures are dragon mascots dressed for a role. Choose by role:

`architect`, `artist`, `astronomer`, `baker`, `closeup`, `developer`, `dragon`, `gardener`, `horned`, `lamplighter`, `mentor`, `musician`, `navigator`, `promoter`, `researcher`, `secretary`, `storyteller`, `student`, `thinker`.

For example: a coding helper is `developer`, a news digest is `researcher`, an inbox or calendar helper is `secretary`, a marketing writer is `promoter`, a tutor is `mentor`, and a travel planner is `navigator`. `dragon`, `closeup` and `horned` are plain mascots for a bot with no clear role. A name not in this list is refused.

## Rules

- Only the main chat can create, change or delete bots. If the tool refuses because this is a bot's own chat, tell the user to ask from the main chat.
- Never delete a bot, or turn on `use_computer` or `online`, unless the user asked for it.
- Never put passwords, keys or other secrets in the description. A bot reads its own description on every turn.
- When `bot` refuses something, such as a duplicate name or an unknown picture, fix that property and try again. Do not work around the tool.
