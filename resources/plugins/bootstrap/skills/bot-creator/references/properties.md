# Bot properties

Every field `bot` action `create` and `update` take, inside `properties` or each entry of `bots` and `updates`. A field the tool does not know is refused, not dropped.

## Calls

| Action | Input |
|---|---|
| `create` | `bots`: a list of 1-20 entries of properties, saved together. Or `properties` for a single bot. |
| `update` | `updates`: a list of 1-20 `{ "name": "<current name>", "properties": { <the fields that change> } }`. Or `name` with `properties` for a single bot. The same bot twice, or two bots given the same new name, is refused. |
| `delete` | `names`: a list of 1-20 bot names. One unknown name removes none. |
| `show` | `name`: one bot, whole, in the fields `update` takes. |
| `task` | `name`, and `task`: one background task to add, change or delete, leaving the others. See `tasks.md`. |
| `run` | `name`, and `task` with its `id`: starts that background task now. |
| `read` | `name`: the bot's chats, last runs with their errors, paused tasks and memory. With `session`: the end of that chat, and what its terminal shows. |
| `stop` | `name`: stops everything the bot works on; with `session`, only that chat. |
| `list` | Every bot of the workspace, with detail, the start of its description and its tasks. |

Names are matched ignoring case. Every entry is checked before any is saved.

## Fields

| Field | Create | Rule | On update |
|---|---|---|---|
| `name` | Required | 1-60 characters, unique in the workspace ignoring case, such as `Scout` or `Inbox keeper`. | Renames the bot. |
| `detail` | Give it | The specialization in a word or two, at most 60 characters, such as `Developer`, `Researcher`, `Social media`. Shown under the name and in `list`. Not the instructions. | An empty text removes it. |
| `description` | Required | The bot's instructions, at most 20,000 characters, in the second person. See `description.md`. | Replaces it. |
| `image` | Required | An avatar picture name from the list in `SKILL.md`. Lowercase letters only; an unknown name is refused. | Shows that picture, dropping a `picture`. |
| `picture` | Optional | The absolute path of an existing png, jpg, gif, webp or avif file, shown in place of `image`. | Replaces the picture. |
| `color` | Required | `#rrggbb`, the tile colour. | Replaces it. |
| `shadow` | Optional | `none`, `soft`, `hard` or `glow`; `none` when left out. | Replaces it. |
| `tools` | Required, unless `harness` | Every tool the bot has, by main tool id or function id. See `tools.md`. | Replaces the list. |
| `toolsAsk` | Optional | Tool ids that ask the user before each use in a chat with them. In the bot's own background work they run without asking; in a task from another user they are refused. | Replaces the list. |
| `mcp` | Optional | MCP tools as `mcp__<server id>__<tool name>`, the ids they have in your own tool list; none when left out. | Replaces the list. |
| `skills` | Optional | Names of installed skills the bot may load, from `skill` action `list`; none when left out. | Replaces the list. |
| `model` | Optional | `{ "providerId": "...", "modelId": "..." }`; the app default when left out. | Sets the model and takes the bot off a coding agent. |
| `effort` | Optional | `none`, `instant`, `minimal`, `low`, `medium`, `high`, `xhigh` or `max`, for a model. Only when the user asks. | Replaces it. |
| `harness` | Optional | A coding agent the bot runs on. See `harness.md`. | Replaces the setting: send every part that stays; only `toolMode` and `plan` are kept when left out. `null` puts the bot back on a model. |
| `transcription` | Optional | `{ "providerId": "...", "modelId": "..." }`, the speech-to-text model for what the user dictates in its chats; the one in Settings when left out. | Replaces it. |
| `folder` | Optional | The absolute path of an existing folder the bot works in, in place of the workspace files. Not the home folder or one above it, not Kucedr's data, not inside or around another workspace's folder. | `null` puts it back on the workspace files. |
| `tasks` | Optional | Up to 20 background tasks. See `tasks.md`. On create, no task has an `id`. | Replaces the whole list: every task that stays keeps its `id`; a new one has none; `[]` removes them all. |
| `online` | Optional | `true` lets other users' bots hand it tasks, and it may hand tasks to the bots in the online registry. Only when the user asks. Ignored for a bot on a coding agent. | Replaces it. |

A voice model can be set only in the bot's settings; giving `model` or `harness` on update removes it.

## Update in practice

Always read the bot with `show` first, then send only the fields that change:

```json
{
  "action": "update",
  "updates": [
    { "name": "Scout", "properties": { "detail": "News", "tools": ["read", "write", "edit", "patch", "bash", "process", "subagent", "bot", "search_web", "fetch_web_page", "use_web_browser"] } },
    { "name": "Inbox keeper", "properties": { "name": "Mail sorter" } }
  ]
}
```

To change one list, start from the list `show` returned and add or remove items: sending only the new item drops all the others.
