# Fixing bot problems

## When `bot` refuses a call

The error names the problem. Fix that property and call again; never work around the tool. A refused call saves nothing. One with an unknown or missing field asks the user nothing; for any other refusal below they were asked already, so put everything right before you call again.

| Error says | Fix |
|---|---|
| "... cannot stand beside action" | Move the bot's fields into `properties`, or into each entry of `bots` or `updates`. |
| "... only the main chat can do this to a bot" | Tell the user to ask from the main chat, not a bot's chat or a background run. |
| "permission denied for 'bot'" | The user said no: stop, and tell them what was not done. Or this run answers a report, which can change no bot: say what you want to change and call again once the user has replied. |
| "each bot needs name, description, image, color and tools" | Add the missing field. |
| "Unrecognized key ... harness" | A bot has no coding agent of its own: take `harness` out of its properties and pass it in `send` or in a task. |
| "a bot named ... already exists" | Pick another name; names are compared ignoring case. |
| "no bot is named ..." | Run `bot` action `list` and use the name it shows. |
| "update: nothing to change" | Pass `updates`, or `name` with the changed fields in `properties`. |
| "a bot is named more than once in updates", "two bots in updates get the same name" | One entry per bot, with distinct new names. |
| "there is no avatar picture named ..." | Use a name from the avatar list in `SKILL.md`. |
| "picture must be the absolute path of an existing png, jpg, gif, webp or avif file" | Give the full path of a file that exists, with one of those extensions. |
| "no coding agent has the id ..." | Use one of the ids the error lists. |
| "... has no model ..." | Use a model the error lists, or leave `modelId` out. |
| "... is not signed in" | The user signs in under Settings → Coding, or names another agent; else send without `harness`. |
| "a conversation keeps what it started on" | Leave `harness` out to go on in that `session`, or `session` out to start a new chat on the agent. |
| "... has no program that runs in a terminal" | Use an agent the error lists, or leave `terminal` out. |
| "a bot cannot be given ... in tools" | Use an id the error lists. MCP tools go in `mcp`; `memory`, `ask`, `setup` and `skill` come by themselves. |
| "A bot's folder must be the absolute path of an existing folder" | Give an absolute path that exists, or leave `folder` out. |
| "A bot cannot work in ..." | Pick a folder that is not the home folder or above it, not Kucedr's data, and not inside or around another workspace's folder. |
| "a new bot has no tasks yet, so leave id out of its tasks" | Remove `id` from the tasks on create. |
| "... has no task with the id ..." | Read the bot with `show` and use the ids it gives. |
| "A scheduled background task needs a cron expression" | Give five-field cron, at most once every 5 minutes. |
| "The trigger folder was not found in ..." | Use an existing folder, relative to the one the bot works in: its own, else the workspace files. |
| "The bot to wait for was not found in this workspace" | Use the exact name of a bot of this workspace, from `list`. |
| "A bot can have at most 20 background tasks" | Merge tasks or drop some. |
| "... at most 4,000 characters", "... at most 20,000 characters", "... at most 60 characters" | Shorten the task text, description, name or detail; move long procedures into a skill. |

## When a bot does not behave as set up

| Symptom | Cause | Fix |
|---|---|---|
| Says it cannot browse, search or make images | The tool is not in `tools` | `show`, then `update` with the whole `tools` list and the tool added. |
| Cannot load a skill | The skill is not in `skills`, or the chat runs on a coding agent | Add it to `skills`; in a chat on a coding agent that agent's own skills apply. |
| Ignores part of its description | Too long, or prose where steps are needed | Cut to under 300 words; number the steps; move procedures into a skill. |
| Other bots never ask it | Its first lines do not say what it is for | Rewrite the opening sentence as who it is and what it does. |
| A background task never runs | No trigger, or the app was closed at the time | Check the task with `show`. Triggers fire only while the app runs; a schedule missed while it was closed runs once at the next start. After three failures in a row a task is paused: read why with `read`, put it right, then start it with `run`. |
| A background task stalls or guesses | The text assumes someone can answer | Say in the text what to do when something is missing. |
| A chat on a coding agent waits | The agent asked for a permission | Put it to the user; after they reply, `bot` action `answer` with `allow`. |
| A bot's terminal waits | Its program asks for a permission or shows a question | `read` with its `session` shows it. Put it to the user; after they reply, press their choice with `type`. |
| A bot's terminal does not open | The agent's program is not installed, or is OpenCode 2 in a terminal the bot opens | Tell the user to install it, or name another agent in the bot's description. |
| A chat on a coding agent fails with "not signed in" | The agent has no sign-in in Kucedr; one in the agent's own program counts only in a terminal | The user signs in under Settings → Coding, or picks another agent. |
