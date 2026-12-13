---
name: kucedr-bot-creator
description: Create, change or delete a Kucedr bot - a named helper with its own description, avatar, tools, skills and an optional task it does by itself on a schedule or a trigger, shown in the Bots sidebar of the current workspace. Use when the user asks to make a new bot, set one up for a job, change a bot's description, avatar, tools, task, schedule or trigger, or remove a bot.
version: 1.5.0
harnesses: [kucedr]
license: MIT
---

# Kucedr bot creator

Makes and edits the user's bots through the `bot` tool. The app stores the bot in the current workspace, validates it, sets up what starts its goal and shows it in the sidebar. Never write bot files yourself: the settings folder is closed to the agent, and this tool is the only correct way in.

## Workflow

1. Run `bot` action `list` to see the bots that exist, with the task each already does by itself under `own`. A new name must not clash with one of them, ignoring case. If `list` is refused here, skip this step: `create` refuses a name that is taken.
2. Pin down each bot; when the user wants several, settle all of them before creating any. Ask the user, with `ask` when it is available, only for what the conversation does not already say:
   - **Job**: what the bot is for, with one or two example requests.
   - **Own task**: whether it should also work by itself, on what, and what starts it: a schedule, a file change in a folder, the app starting, or only the user. A bot has one such task.
   - **Tools**: what it must be able to do, such as browse the web, make images or search the user's documents.
3. Fill in the properties from the table below. Write the description yourself from the job, in the second person: who the bot is, what it does, how it answers, and what it must never do. Keep it under 300 words.
4. Choose the avatar: the picture whose role fits the job best, from the list below, plus a colour and a shadow.
5. Show the user the name, avatar, a summary of the description, the goal with its schedule and trigger, and the tools that will be on. Make changes until they agree.
6. Run `bot` action `create` with `bots`, a list with one entry of properties per bot, in a single call. The app asks the user once to approve before saving, and saves none of them when one entry is refused.
7. Tell the user the bots are in the Bots section of the sidebar, where they can open its chat, run its goal now or edit it. In its own chat a bot can also change its goal, schedule and trigger when the user asks it to.

To change a bot, run `bot` action `update` with `name` set to its current name, and put only the fields that change in `properties`. To rename it, put the new name in `properties.name`. To delete bots, run `bot` action `delete` with `names`, the list of their names, in a single call, and only when the user asked for that: their memory goes with them, while their chats stay.

## Properties

| Field | Value |
|---|---|
| `name` | Required to create. At most 60 characters, such as `Scout` or `Inbox keeper`. |
| `description` | Required to create. What the bot is and does, at most 20,000 characters. The bot works from it on every turn. |
| `image` | Required to create. A picture name from the avatar list. |
| `color` | Required to create. The tile colour as `#rrggbb`; a strong mid-tone such as `#2f8fd8`, `#d8572f` or `#7a3fd1` keeps the picture readable. |
| `shadow` | `none`, `soft`, `hard` or `glow`. `none` when left out. |
| `goal` | The one task the bot does by itself in the background, at most 4,000 characters, written as a full task because no one is there to explain it. It runs in a chat of its own that the user can read, with every tool the bot has and nobody to ask. Without a schedule or a trigger it runs only when the user starts it. |
| `schedule` | A five-field cron for the goal, such as `0 9 * * 1-5` for weekdays at 09:00. It needs a goal. Leave it out for no schedule. |
| `trigger` | What else starts the goal. `{ "kind": "files", "folder": "inbox" }` starts it when a file changes in that folder of the workspace files; `{ "kind": "start" }` when the app starts; `{ "kind": "none" }` clears it. It needs a goal. |
| `toolsOff` | Required to create. The ids of the tools switched off. |
| `mcp` | The MCP tools the bot may use, each as `mcp__<server id>__<tool name>`, such as `["mcp__macchinazero__news"]`; these are the ids the tools have in your own tool list. None when left out, so a bot has no MCP tool unless it is named here. Only what the job needs. |
| `toolsAsk` | Ids of tools that ask the user before each use in a chat with them. When the bot works in the background nobody can answer, so it uses them without asking. |
| `skills` | Skill names the bot may load. None when left out. List the installed ones with `skill` action `list`. |
| `model` | `{ "providerId": "...", "modelId": "..." }`. Leave it out to use the app's default model unless the user names one. |
| `effort` | `none`, `instant`, `minimal`, `low`, `medium`, `high`, `xhigh` or `max`. Leave it out unless the user asks. |
| `online` | `true` lets other users' bots hand it tasks. Only when the user asks. |

### Tools

A new bot starts with only the core tools on: `read`, `write`, `edit`, `patch`, `bash`, `process` and `subagent`. The system tools (`memory`, `ask` and the bot's own `setup`) are always on. A bot never has `profile` or `application`; those are the main agent's. So by default `toolsOff` is:

```json
["search_web", "fetch_web_page", "use_web_browser", "use_computer", "media", "knowledge", "task", "agent", "bot"]
```

Take ids out of that list only for what the job needs:

| Id | Turn it on for |
|---|---|
| `search_web`, `fetch_web_page` | Looking things up on the web. |
| `use_web_browser` | Clicking through sites, forms and sign-ins. |
| `use_computer` | Driving apps on the user's screen. |
| `media` | Making images, video or sound. |
| `knowledge` | Searching the user's indexed documents. |
| `task` | Managing scheduled tasks. |
| `agent` | Handing coding work to an installed coding agent. |
| `bot` | Handing work to the user's other bots. |

## Avatars

The pictures are dragon mascots dressed for a role. Choose by role:

`architect`, `artist`, `astronomer`, `baker`, `closeup`, `developer`, `dragon`, `gardener`, `horned`, `lamplighter`, `mentor`, `musician`, `navigator`, `promoter`, `researcher`, `secretary`, `storyteller`, `student`, `thinker`.

For example: a coding helper is `developer`, a news digest is `researcher`, an inbox or calendar helper is `secretary`, a marketing writer is `promoter`, a tutor is `mentor`, and a travel planner is `navigator`. `dragon`, `closeup` and `horned` are plain mascots for a bot with no clear role. A name not in this list is refused.

## Hacker News bot

When the user wants a bot that follows Hacker News, build it on the Hacker News plugin's `feed` tool, not on web search.

1. Check that `mcp__hackernews__feed` is in your own tool list. If it is not, tell the user to install the Hacker News plugin from the catalogue first, and stop there.
2. Ask only for what is missing: the topics or keywords, which part of Hacker News (front page, new posts, Ask, Show, jobs, the hiring threads, one user), how many entries, and whether it runs by itself.
3. Set `mcp` to `["mcp__hackernews__feed"]`, `image` to `researcher`, and keep the default `toolsOff`. Take `fetch_web_page` out of it only when the bot must read the linked articles, not just list them.
4. In the description, tell the bot how to call `feed`, because it knows nothing else about it:
   - `feed` picks the list: `frontpage`, `newest`, `best`, `ask`, `show`, `jobs`, `whoishiring/jobs`, `newcomments` and more. `submitted`, `threads`, `user` and `favorites` need `id` set to a username; `item` needs `id` set to a thread id.
   - `q` searches by keyword, several joined with ` OR `. `points` and `comments` keep only entries above that number. `count` is how many, up to 100.
   - Each entry has `title`, `author`, `date`, `link`, `discussion` and `text`. Tell it to give the title with both links, and never to invent an entry the tool did not return.
5. For a bot that works by itself, write the goal as the full task, such as: `Call feed with feed "frontpage", points 200 and count 15. Write a digest of the entries about AI and programming languages, one line each with the title, the points and the discussion link, to digests/<today's date>.md.` Add a schedule, such as `0 8 * * *` for every day at 08:00, only when the user asked for one.

## Rules

- Only the main chat can create, change or delete bots. If the tool refuses because this is a bot's own chat, tell the user to ask from the main chat.
- Never delete a bot, or turn on `use_computer`, `online`, a schedule or a trigger, unless the user asked for it.
- Never put passwords, keys or other secrets in the description or goal. A bot reads its own description on every turn.
- When `bot` refuses something, such as a duplicate name, a schedule or trigger without a goal, a trigger folder that does not exist, or an unknown picture, fix that property and try again. Do not work around the tool.
