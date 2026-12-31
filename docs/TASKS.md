# Background tasks

A background task is work Kucedr does with nobody in the chat. It is a saved text that says what to do, started by hand or by a trigger such as a time, a changed file, a web request or another task, and carried out in a chat of its own that the user can read but not write in. Anyone who wants something done regularly, or in answer to an event, meets it. There are two kinds, and they follow different rules. **Tasks of the assistant** belong to a workspace and are run by the main assistant with only the tools picked for each task. **Tasks of a bot** belong to one bot and run as that bot, in its folder, with its tools and its memory. Both kinds share the trigger kinds and the trigger editor. Nothing starts while Kucedr is closed.

## What you get

- Tasks that start by hand, at set times, when the app starts, when files change, on a web request, when a web page or feed changes, when a bot ends its work or a command in its terminal, when another task starts or ends, and when the computer wakes, is unlocked, comes back online or goes on battery.
- Up to 10 triggers on one task. Any one of them starts it.
- One chat per run, read only. The last reply of the run is its report.
- For a task of the assistant: a model or a coding agent of its own, a pick of tools, skills and MCP tools, a folder of its own, a token ceiling per run, a cost ceiling per month, **Propose changes**, a queue of items and the **Reports** page.
- An approval step: what the assistant set or changed in one of its own tasks does not run until the user approves it.
- For a task of a bot: the bot's tools, memory and folder, a pause per task, and a stop after three failed runs in a row.

## The two kinds

| | Task of the assistant | Task of a bot |
| --- | --- | --- |
| Belongs to | A workspace. Deleting the workspace deletes its tasks. | One bot, at most 20 per bot. |
| Made and edited | Home sidebar, the task page, **Settings › Background tasks**, the `task` tool | The bot's settings, the assistant's `bot` tool, the bot's own `setup_*` tools |
| Runs on | The model chosen for tasks, a model of its own, or a coding agent | The bot's model, a model of its own, or a coding agent |
| Tools, skills, MCP tools | Only those picked for the task | Those of the bot |
| Works in | The workspace files, or a folder of its own | The bot's folder, else the workspace files |
| Memory | None | The bot's |
| What the assistant sets | Waits for **Approve** | Goes through the permissions **Change bot task** and **Change bot**, which ask by default |
| At once | 3 on a model and 3 on a coding agent | The bots' queue: 8 runs on a model and 8 on a coding agent, shared by all bot work |
| Ceilings, **Propose changes**, queue | Yes | No |
| Pause | No | **Pause task**, and a stop after 3 failed runs in a row |
| A missed scheduled time | Made up once at the next start when **Run missed runs at start** is on | Made up once at the next start, always |
| A run open at a quit | Not started again | Goes on at the next start |
| Where the result shows | **Reports**, Activity bell, notification, the chat that made the task | The bot's chats, Activity bell |

## Where tasks are made and edited

### Tasks of the assistant

- **Home sidebar.** The section **Background tasks** lists the tasks of the workspace. A click opens a task's page. The **+** button opens the **New task** dialog ("Tell the task what to do, when to run, and which tools it may use."), which creates the task with **Save** and then opens its page. A right-click on the section offers **New task** and **Stop all running tasks**.
- **Task page** (`/tasks/<task id>`). It shows the name, what starts the task and its state: **Running...**, **Needs your approval**, **Failed** or **Active**, with **Next run**, **Last run** or **Never run** and the last error. Its buttons are **Approve**, **Run now** or **Stop**, and **Delete**, which asks for the task's name to be typed. **Session History** lists the chats of its runs, each marked **Worked**, **Failed** or **Stopped**; a click opens one beside the settings. The settings follow in three folded groups, **Task**, **Skills and tools** and **Ceilings**. A change is saved 400 ms after it is made, and at once when the page or the window closes. Only the changed setting is sent, so a change made elsewhere meanwhile is kept.
- **Settings › Background tasks** (`/settings/tasks`). The page lists the tasks under **Scheduled tasks** with their badges, and leads to the default task model (**LLM Model**), **Tools**, **Task history** and **Reports**. **New task** there opens a form of its own (`/settings/tasks/new`), and a task's detail page has **Edit** (`/settings/tasks/<task id>/edit`), **Run now** or **Stop**, and **Delete**. This form has other fields than the task page; the table below shows which. See [ui/SETTINGS.md](ui/SETTINGS.md).
- **The `task` tool.** The assistant lists, creates, changes, deletes and starts tasks from a chat, with the actions `list`, `create`, `update`, `delete` and `run`. What it creates or changes waits for approval (see [Approval of what the assistant sets](#approval-of-what-the-assistant-sets)). Inside a task's own run the tool can only list. See [TOOLS.md](TOOLS.md).
- **Slash commands.** `/task_list`, `/create_task` and `/delete_task` write a request about tasks into the chat; the assistant then uses the `task` tool. They are not offered in a chat that runs on a coding agent.

No place has every field:

| Setting | Task page and **New task** dialog | Settings form | `task` tool |
| --- | --- | --- | --- |
| Name | **Name**; left empty, the first line of the text, cut at 60 characters | **Name** | `name` |
| Description, shown under the name | No | No | `description` |
| The text to run | **What to do**, up to 4,000 characters | **Instructions** | `prompt` |
| Triggers | **Starts**, up to 10 | One cron expression (**Schedule**), one folder (**Run when files change**), one web request (**Run on webhook**, on a saved task) | `start`, one trigger or a list of up to 10 |
| Model and effort | **Model** | **Model**, no effort | `model`, `effort` |
| Coding agent | **Harness**, **Permissions** | No | No |
| Folder | **Folder** | No | `folder` |
| **Propose changes** | Yes | Yes | `propose` |
| Skills | **Skills** | No; on a task with no skills picked, **Skill** under **Allowed tools** gives it every skill | `skills` |
| Tools | **Allowed tools** | **Allowed tools** | `toolsAllow` |
| MCP tools | **MCP tools**, shown when the workspace has MCP servers | No | `mcp` |
| Ceilings | **Token ceiling per run**, **Cost ceiling per month (USD)** | The same | `ceilings` with `runTokens` and `monthUsd` |
| Missed runs | Shown, not changed | **Run missed runs at start** | `catchUp` |
| File ending and quiet period of a files trigger | No | **Only files ending in**, **Quiet period (seconds)** | No |
| Queue | No | **Queue** | No |

The Settings form does not show triggers it cannot edit: further schedules and folders, web pages, bots, tasks and computer signals set elsewhere stay as they are.

### Tasks of a bot

A bot's tasks are part of the bot's settings, in the right sidebar of a bot chat and in the Details column of the bots window, under **Background tasks** ("Work the bot does by itself in a chat of its own, on a schedule, on a trigger or when you start it. You can read that chat but not write in it."). **Add a background task** opens the fields **What to do** (up to 4,000 characters), **Starts**, **Harness**, **Model** and, with a coding agent picked, **Permissions**; **Add task** adds it. A saved task shows as one line with what starts it. Its menu, from the ⋮ button or a right-click, has **Open task**, **Run now**, **Pause task** or **Resume task** (for a task that starts by itself), and **Remove task**. A right-click on the section title offers **Add a background task**, **Run all now** and **Remove all tasks**, and the bot's own menu in the sidebar has **Run now: {{task}}**.

A task of a bot has no pick of tools, skills or MCP tools, no folder, no ceiling and no **Propose changes**: it uses what the bot has.

The assistant changes a bot's tasks with its `bot` tool: action `task` adds, changes or deletes one task, action `run` starts one now, and `create` and `update` take a whole `tasks` list. Action `task` works in the main chat only, in answer to the user's own message. A bot reads and changes its own tasks with `setup_show`, `setup_add`, `setup_change` and `setup_remove`. The app gives it these only in a chat with the user, never in background work, so what a bot reads while it works alone cannot reschedule it. See [BOTS.md](BOTS.md).

## What starts a task

The kinds are the members of `BotTrigger` in `src/shared/bot.ts`. Both kinds of task use them, and the editor under **Starts** is the same.

| Start (kind) | In the editor | What the run is told | Rules |
| --- | --- | --- | --- |
| By hand (no trigger) | **Run now** on the task page and in Settings, `task` tool action `run`. For a bot: **Run now**, **Run all now**, `bot` tool action `run` | Nothing | Never held back by the 5-minute gap. Refused while the same task runs. |
| At set times (`schedule`) | **Time**, **Repeats**: **Every hour**, **Every day**, **Monday to Friday**, **Every week** or **Custom schedule**, a five-field cron expression. A daily, weekday or weekly one has a **Time**, a weekly one also a **Day**. A new one starts as every day at 09:00. | Nothing | Local time. The times must lie at least 5 minutes apart: "A task can run at most once every 5 minutes." |
| The app starts (`start`) | **Time**, **Repeats**: **When the app starts** | Nothing | Once per app start. |
| Files change (`files`) | **Files**: **Folder**, a folder inside the one the task works in, empty for all of it | The names of the changed files, up to 20, never their content | Starts once the folder has been quiet for 30 seconds. Ignored: `.git`, `node_modules`, system files such as `.DS_Store`, the excluded folders of the workspace, and what the task's own run writes. Subfolders are watched too, except on Linux for a task of the assistant. |
| A web request (`webhook`) | **Web request**: **Address**, **Secret**, **Ready command** | The first 4,096 characters of the request body, marked as untrusted data | One per task. See [Web requests](#web-requests). |
| A web page, feed or JSON address changes (`page`) | **Web page**: **Address**, **Check every** 5, 15 or 30 minutes, 1, 6 or 24 hours; 1 hour to start with | The lines added and removed, cut at 4,096 characters, marked as untrusted data | The address starts with `http://` or `https://` and anyone can read it. The first check only keeps a copy. Up to 200,000 characters of the page are read. Pages built by JavaScript or behind a sign-in are not seen. Not checked offline, nor in a workspace that connects through Tor, a proxy or a VPN. |
| A bot ends its work (`event`) | **Another bot**: **Bot** or **Any bot**; **When it**: **Finishes or fails**, **Finishes**, **Fails** | The bot's last reply, cut at 4,000 characters, or its error | Bots of the same workspace. Any work counts: a reply in a chat with the user, a task handed to the bot, one of its own background tasks. |
| A command ends in a bot's terminal (`event` with outcome `command`) | **Another bot**, **When it**: **Ends a command**; **Only commands with**, up to 200 characters, empty for every command | The command, its exit code and the last 2,000 characters of its output | A coding agent runs many commands, so the filter matters. The app reports ended commands only while a task of a bot waits for one, so a task of the assistant with this trigger starts only then. |
| Another task starts or ends (`task`) | **Another task**: **Task**, then **Starts** or **Ends** | At an end, that task's last reply, cut at 4,000 characters | Same workspace, however that task was started. A stopped run does not count as an end. A task cannot wait for itself. A bot's task waits for a task of its own bot or of another bot; a task of the assistant also for another task of the assistant. |
| The computer (`device`) | **Computer**: **Wakes**, **Is unlocked**, **Is back online**, **Goes on battery** | Which signal came | From Electron's `powerMonitor` and `net`. Unlocking and battery are not reported on Linux. After waking, unlocking or going on battery the start waits up to 60 seconds for the network. For **Is back online** the network is looked at every 30 seconds. |

Without a trigger the editor reads "It runs only when you or the assistant start it."

### Several triggers on one task

A task can have up to 10 triggers: "Any one of these starts it. Pick a kind to add another." Equal triggers are saved once. A task has one web request trigger at most. The `task` tool takes a list under `start`, and a list replaces everything that started the task before.

### The 5-minute gap

No trigger starts a task more often than every 5 minutes. A cron expression whose times lie closer together is refused, and a page is checked every 5 minutes at the least. A file change that comes within 5 minutes of the task's last run waits until the gap has passed, a web request is answered 429, and a computer signal is dropped. A task of the assistant also drops a start by a bot or another task that comes within the gap, and reads a changed page again at its next check; a task of a bot is not held back on those. A start by hand is never held back.

### Web requests

One server takes the web requests of every task, of the assistant and of bots. It listens on this computer only (`127.0.0.1`), on a port from 49152 to 65535 that is worked out from the path of the data folder: "The address stays the same when the app restarts, unless another program has taken its port."

A request is `POST http://127.0.0.1:<port>/hook/<task id>` with the header `Authorization: Bearer <secret>` and a body of type `application/json` or `text/*`, up to 64 KB, sent within 5 seconds. The task page and the bot's task editor show **Address**, **Secret** and **Ready command**, a curl line to copy with **Copy command**, once the task is saved. In the Settings form the section is **Run on webhook**, with **Create token**, **New token**, **Remove**, **URL** and **Token**; there the token shows once, when it is made.

The address answers only on this computer and only to a request that carries the secret, so any program on this computer that has the secret can start the task. The secret is 32 random bytes, kept encrypted with the key store of the operating system. Of the body, the first 4,096 characters reach the run, marked as data from outside that is to be used as information only. A request cannot change the task's tools, model or text.

| Answer | Meaning |
| --- | --- |
| 202 | The run started. For a bot's task also: the start waits for the network. |
| 401 | The secret is wrong. |
| 404 | No task takes requests at this address. |
| 409 | Task of the assistant: its queue is empty. Task of a bot: the run did not start, for example because the task runs already or its bot is switched off. |
| 413, 415 | The body is over 64 KB, or of another type. |
| 429 | More than 10 requests in a minute, or less than 5 minutes since the last run. Task of the assistant also: it runs already, no place is free, or its monthly ceiling holds it. Where a `Retry-After` header comes with it, ask again after that many seconds. |
| 503 | The app is not ready. |

### Chains of bots and tasks

Every start by a bot or a task carries the chain of bots and tasks whose runs led to it, and a bot or task already in the chain is not started again. A can start B and B can start C, but nothing comes back around and nothing starts itself.

## What a run gets

Each run is a new chat. Its message is the task's text, followed by what the start brought: the item of the queue ("The item for this run:"), the names of the changed files, the body of the web request, or what set the run off.

### A task of the assistant on a model

- **Model.** The task's own, else the default task model set under **Settings › Background tasks** ("Runs on the model chosen for tasks."). An effort is kept only with a model of the task's own. When the task's model is no longer available the run fails with "The model "{{modelId}}" of "{{providerId}}" is no longer available. Choose another model for this task." No other model is used in its place.
- **Tools.** A task can have at most these built-in tools: `read`, `write`, `edit`, `patch`, `bash`, `process`, `subagent`, `search_web`, `fetch_web_page`, `use_web_browser`, `application`, `channels`, `knowledge`, `skill`, `tool_search` and `task`. It gets only the ones picked for it. **Allowed tools** offers all of them but `skill`, `tool_search` and `task`: the `skill` tool comes with the skills, and the other two reach a task only when the `task` tool names them in `toolsAllow`. A task with no tools picked is marked "Answers in text only until you choose tools." in **Settings › Background tasks**. Which of the tools tasks may use at all is set under **Settings › Background tasks › Tools** (`/settings/tasks/tools`).
- **Skills.** "The skills the task may load. With none picked it has no skill tool." See [SKILLS.md](SKILLS.md).
- **MCP tools.** "The MCP tools the task may use. It has none unless you pick them here." See [MCP.md](MCP.md).
- **Folder.** "The folder the task works in. Without one it works in the workspace files." It must be the absolute path of an existing folder, and it may not be the home folder or one above it, hold Kucedr's own data, overlap another workspace, be excluded from the workspace or be reached through a link. The folder is checked again at each run.
- **What it does not get.** A task has no `ask`, `memory`, `profile`, `media` or `bot` tool, no profile files and no memory in its prompt.

A task made by the `task` tool has no tools and no skills unless the call names them. A task saved before picks were recorded shows "Every tool that is on for tasks", "Every skill." and "Every MCP tool." until it is edited.

A run cannot ask. Nobody is there to answer, so a tool whose permission is Ask or Deny stays off: "It cannot ask for approval while it runs, so tools set to Ask or Deny in Tools stay off." An MCP tool that would ask is refused in the same way. See [PERMISSIONS.md](PERMISSIONS.md). In the assistant's run queue a task has low priority, behind the user's chats (see [AGENT.md](AGENT.md)).

### A task of the assistant on a coding agent

**Harness** on the task page picks a coding agent that is signed in under **Settings › Coding**, such as Claude Code, to run the task in place of a model, with its **Model** (**Default** or one of the agent's), its effort and its **Permissions**: **The agent's own**, **Ask first** or **Allow edits and commands**. A task runs on a coding agent or on a model, never both. Only the interface sets it; the `task` tool has no field for it.

The agent is told that it runs a background task, that nobody reads along and that nobody can answer a question. It works with its own tools: the tools, skills and MCP tools picked for the task, the memory and the profile files are not given to it. Such a run has no time limit and no ceiling: "Token and cost ceilings are not available on a coding agent: it works under its own account and does not report what a run costs." In a sealed case the run is refused: "Background tasks of a sealed case run on a model, so that the case log names what they do. Remove the harness from this task and pick its model and tools." See [CODING.md](CODING.md).

### A task of a bot

The run is a new chat of the bot, listed among its chats and marked with what started it. It runs in the bots' own run loop, on the bot's model, on a model picked for the task ("Runs on the bot's model." otherwise), or on a coding agent picked under **Harness**. It has the bot's folder, skills, MCP tools, memory and notes, and every tool of the bot. The bot's **Ask first** list does not apply: "When it works in the background nobody can answer, so it uses them without asking." What needs the user's yes each time, such as starting a recording or a task for a bot of another user, is refused there. The `setup_*` tools are not given.

A bot's task does not start while its bot is switched off, and no trigger starts it while the encrypted data of the app is locked. While the network is down the start is held and looked at again every 30 seconds, unless the task runs on a model on this computer. See [BOTS.md](BOTS.md).

## Run limits and ceilings

A run on a model, of either kind, ends after 100 tool calls or 100 model turns, and when nothing has happened in it for 11 minutes ("The run timed out."). A run on a coding agent has no time limit: it ends with the agent or when it is stopped.

A task of the assistant on a model can have two ceilings:

- **Token ceiling per run.** "The run stops before a model call that could pass this number of tokens." The run then fails with "The run stopped at its ceiling of {{ceiling}} tokens." and its report carries **Stopped at token ceiling**.
- **Cost ceiling per month (USD).** The cost of a task is added up per calendar month, in UTC. "When the cost of the month reaches this amount, the task waits for the next month." The badge is **Ceiling reached**, and the task starts again next month or after the ceiling is raised. The task also waits when a model call reported no cost this month, because the ceiling cannot be checked: badge **Cost unknown**, until the next month or until the ceiling is removed. A run that reports no usage at all counts as such a call. A task that waits starts neither by a trigger nor by hand. A run under way stops too, before a model call that would pass what is left of the month's amount, or at the next call after one that reported no cost: "The run stopped at its monthly cost ceiling.", with **Stopped at monthly cost ceiling** in its report.

The **New task** dialog and the Settings form start with 200000 tokens per run and 5 USD per month. A task made by the `task` tool has no ceiling unless the call names one. **Used this month** shows the tokens and the cost of the month, and on a Kucedr account the Kucedr tokens (see [CLOUD.md](CLOUD.md)).

## How many run at once

At most 3 tasks of the assistant run at once on a model, and 3 more on coding agents. The same task never runs twice at once: a start that comes while it runs is skipped. What happens to a start that finds no free place depends on what started it:

- A start by schedule, file change, app start, bot, task or computer signal waits and begins when a run ends. One start waits per task, and the names of changed files are gathered, up to 20.
- A start by hand is refused: "3 tasks are already running. Try again when one finishes."
- A web request is answered 429, so the sender asks again.
- A changed web page is read again at the next check. The kept copy is replaced only when the task did start, so the change is not lost.

The starts that wait are kept in memory and are gone when the app quits.

Tasks of bots take their turn in the bots' queue, apart from the assistant's: 8 runs on a model and 8 on a coding agent at once, for all work of all bots. A bot's task that still runs is skipped, not queued.

## Approval of what the assistant sets

A task of the assistant that the assistant created, or changed in what it does or may use, does not run until the user approves it.

- The `task` tool marks every task it creates, and every task in which it changes `prompt`, `start`, `toolsAllow`, `skills`, `mcp`, `folder`, `model`, `ceilings` or `propose`. A change of the name, the description, the effort or the missed runs alone does not. A task that is running when it is changed is stopped.
- A task that waits has no schedule, watches no folder, takes no web request and listens to nothing. **Run now** answers "This task waits for your approval. Approve it on its page first.", and the tool's `run` is refused too.
- The task shows the badge **Needs your approval** and the text "The assistant set or changed what this task does or may use. Check its settings, then approve it so it can run." The user approves with **Approve** on the task page. In Settings the detail page has **Check settings**, which opens that page.
- **Approve** is enabled only while the page shows the saved task with no change of the user's own waiting to be saved. If the task changed after the page read it, the approval is refused: "This task changed after you opened it, so it was not approved. Check its settings again, then approve it."

Tasks the user makes in the interface run without approval, and an edit of the user's own does not make a task wait; one that already waits still needs **Approve**. Tasks of a bot have no approval step: the assistant's changes to them go through the permissions **Change bot task** and **Change bot**, which ask by default.

## Propose changes

With **Propose changes** on, a run of a task of the assistant works on a copy of the task's folder, and the user reviews the result: "The run works on a copy of the folder. Review the changes in Reports, then accept or discard them."

- The copy leaves out `.git`, `node_modules`, links and the excluded folders of the workspace. A folder with more than 5,000 files or 200 MiB fails the run: "The folder is too large to work on a copy."
- After the run the added and changed files are proposed. "Deleted files are not proposed." Files over 5 MiB are compared by size and time only.
- The review is under **Settings › Background tasks › Reports**: **Proposed changes**, each file marked **New** or **Changed**, with **Show changes**, **Accept** and **Discard**. The preview shows 20,000 characters of changes; a file over 200 KiB or a binary file is only named. Files are listed 50 at a time (**Show more files**).
- **Accept** copies each file back unless the original changed meanwhile: "Accepted: {{applied}} files copied back, {{skipped}} skipped because they changed meanwhile." Skipped changes stay with the proposal until it expires. When the proposal is no longer the one that was reviewed, nothing is written: "Nothing was copied back. The proposed changes are not the ones you reviewed: review them again."
- A proposal is deleted after 14 days. Accepted changes do not start the task's own files trigger.

**Propose changes** covers the files of the task's folder: the run reads and changes the copy, not the folder itself. The setting states its limit for coding agents: "A harness that may edit without asking is not kept to the copy."

## The queue

A task of the assistant can work through a list, one item per run. The queue is set only in the Settings form (**Queue**: **Items, one per line**, **Retries per item**), not on the task page, in the dialog or by the `task` tool.

- Each run takes the first item. An item that worked is removed. A failed item is tried again, **Retries per item** times (0 to 5, 2 by default), and then set aside under **Set aside** ("Items that kept failing. They are not tried again."), where **Clear the set aside items** removes it. A run that was stopped keeps its item.
- A queue holds up to 100 items of up to 2,000 characters, and the 50 latest set aside items.
- With an empty queue every start is skipped: "The queue is empty. Runs are skipped until items are added." A start by hand answers "The queue of this task is empty, so there is nothing to run.", and a web request gets 409.

## Missed runs

A scheduled time can pass while Kucedr is closed, the computer sleeps or the app is busy.

- **Task of the assistant.** With **Run missed runs at start** on, "the task runs once when Kucedr starts or the computer wakes. Times more than 31 days back are not counted." A time counts when it lies after the task's last run and after its last change. The switch is in the Settings form and in the tool's `catchUp`; the task page shows it and cannot change it. It is on for a task that gets its first schedule under **Starts** or through the tool's `start`.
- **Task of a bot.** A missed time is always made up, once, counted from the task's last run or from when its schedule was set, whichever is later. Resuming a paused task or switching the bot on again starts the count anew, so nothing missed meanwhile is made up.

However many times were missed, one run makes up for them.

## Pausing and failed runs

A task of the assistant has no pause. **Stop** ends a run, which is then recorded as **Stopped**; to keep the task from starting, remove its triggers or delete it. A task of the assistant is not held back after failed runs: it starts again at its next trigger.

A task of a bot can be paused by itself with **Pause task** and set going with **Resume task**: "Paused. It starts only when you run it." A task that failed 3 times in a row also stops starting by itself: "Paused after 3 failed runs in a row. Run it now from the bot to start it again." A run by hand that goes well sets it going again. There is no pause for a whole bot; the switch **Enabled** in the bot's settings stops everything of a bot (see [BOTS.md](BOTS.md)).

## Reports, the Activity bell and notifications

- **Reports** (`/settings/tasks/inbox`): "What each task run reported, newest first." The page lists the 50 latest runs of all tasks of the assistant in the workspace. Each has its outcome (**Worked**, **Failed**, **Stopped**, **Stopped at token ceiling** or **Stopped at monthly cost ceiling**), what started it (**Scheduled**, **Run by hand**, **Files changed**, **Webhook**, **App start**, **Web page changed**, **Another bot**, **Another task**, **Computer**), **Took {{duration}}**, what it used, the first 2,000 characters of the run's last reply and an **Unread** mark, with **Open chat**, **Open task**, **Mark as read** and **Mark all as read**. A run without a reply reads "This run left no report." Proposed changes are reviewed here. A task keeps its 20 latest runs.
- **Activity bell.** Each task of the assistant has a row with its last run: what starts it, **Never run** or **Next run**, the number of failed runs, the last error, the report and up to 5 of its links. **Open task** opens the task's detail page in Settings, **Open chat** the run on the task page, and **Reports** the Reports page with the number of unread reports. The ends of a bot's runs are listed there as entries of the bot. See [ui/DESKTOP.md](ui/DESKTOP.md).
- **Notifications.** A run of a task of the assistant that ends shows the system notification **Task finished** or **Task failed**. A stopped run shows none.
- **The chat that made the task.** A task the assistant created from a chat reports back to it: when a run ends, that chat is woken with the task's name, the outcome and the first 1,500 characters of the last reply, and the assistant tells the user in a sentence or two. This happens at most once a minute per chat and not while the chat is at work. While such a task runs, the chat shows "{{count}} tasks from this chat running" above the prompt.
- **A bot's task.** The run's chat is listed among the bot's chats with what started it: **Scheduled**, **Manual**, **Files changed**, **App start**, **Web request**, **Web page changed**, **After another bot**, **After another task** or **Computer signal**. A run the assistant started with `bot` action `run` is told back in the main chat. A bot keeps its 20 latest runs and, beyond those, the 3 latest of each task.

## Routes

| Route | Shows |
| --- | --- |
| `/tasks/<task id>` | The task page of a task of the assistant |
| `/tasks/<task id>/<session id>` | The same with the chat of one run open beside it |
| `/settings/tasks` | **Settings › Background tasks** |
| `/settings/tasks/llm` | The default task model |
| `/settings/tasks/tools` | Which tools tasks may use |
| `/settings/tasks/history` | **Task history**: the chats of task runs |
| `/settings/tasks/inbox` | **Reports** |
| `/settings/tasks/new`, `/settings/tasks/<task id>/edit` | The Settings form |
| `/settings/tasks/<task id>/detail` | The detail page of a task |
| `/settings/tasks/permissions` | Redirects to `/settings/agent/permissions` |
| `/settings/agent/tasks/*` | Redirects to `/settings/tasks` |

When the task of an open task page is deleted, the page goes to `/home`. A task of a bot has no route of its own: it is edited in the bot's settings, and the chat of a run is a bot chat at `/bots/<bot id>/<session id>`.

## When the app is closed

Schedules, folder watches, page checks, computer signals and the server for web requests live in the main process of the app. There is no system service for tasks, so nothing starts while Kucedr is closed: a web request gets no answer, and a file change is not seen.

- Quitting while a task runs asks first: "Agents still working: {{count}}", with **Keep running in the background**, **Quit anyway** and **Cancel**. **Keep running in the background** hides Kucedr until the work has ended and then quits. See [ui/DESKTOP.md](ui/DESKTOP.md).
- At the next start a missed scheduled time is made up as described under [Missed runs](#missed-runs), and tasks with **When the app starts** run.
- A watched page is compared with the copy kept on disk, so a change made while the app was closed starts the task at the first check, 5 seconds after the start.
- A run of a task of the assistant that the quit ended is not started again, and the starts that waited for a free place are gone.
- A run of a bot's task that was open goes on at the next start, at most 3 times within an hour for the same work. See [BOTS.md](BOTS.md).

## Where tasks are kept

The data folder is `~/.kucedr`, and `~/.kucedr_debug` for the app started with `npm run dev`.

| What | Where |
| --- | --- |
| Tasks of the assistant, of all workspaces, with their last runs and the default task model | `settings/tasks.json`, encrypted while **Encrypt data on this device** is on (see [PRIVACY.md](PRIVACY.md)) |
| Tasks of bots, inside each bot's record | `settings/bots.json` |
| The chats of runs | The sessions of the workspace, as chats of category `task` or as chats of the bot |
| The kept copy of a watched page | `task-pages/` for tasks of the assistant, `pages` in the bot's memory folder for a bot's tasks, one file per task and address |
| Proposed changes | `proposals/<task id>/<proposal id>/` |
| The secret of a web request trigger | With the task, encrypted with the key store of the operating system |

A tasks file that cannot be read is not written over: "The tasks store could not be read, so it is not written over."

## Limits

| Limit | Value |
| --- | --- |
| Triggers per task | 10, one web request among them |
| Tasks per bot | 20 |
| Text of a task | 4,000 characters on the task page and for a bot's task |
| Shortest time between two starts by a trigger | 5 minutes |
| Tasks of the assistant at once | 3 on a model, 3 on a coding agent |
| Bot runs at once, tasks and other work | 8 on a model, 8 on a coding agent |
| A run on a model | 100 tool calls or 100 model turns; 11 minutes without activity |
| Files trigger | 30 seconds of quiet; in the Settings form 5 to 3,600 seconds and a file ending of up to 20 characters without wildcards; 20 file names per run |
| Web request | 64 KB body, 5 seconds to send it, 10 requests a minute per task, 4,096 characters given to the run |
| Web page | Checked every 5 minutes to once a day; 200,000 characters read; 4,096 characters of changes given to the run; address up to 2,048 characters |
| Reply or output handed on by a bot or task trigger | 4,000 characters of a reply; 2,000 of a command's output |
| Tools, skills and MCP tools picked for a task of the assistant | 32 tools; 500 skills and 500 MCP tools, each name up to 200 characters |
| Queue | 100 items of 2,000 characters; 0 to 5 retries; 50 set aside items kept |
| Propose changes | 5,000 files or 200 MiB per copy; kept 14 days |
| Missed runs | Looked for over the last 31 days; one run makes up for all |
| Runs kept | 20 per task of the assistant; per bot 20, and beyond those 3 of each task |
| Reports page | 50 runs, 2,000 characters of each report |
| Failed runs before a bot's task stops starting by itself | 3 in a row |

## Implementation reference

| Path | Holds |
| --- | --- |
| `src/main/tasks/` | The service for tasks of the assistant. `tasks_types.ts` (the record), `tasks_limits.ts` (the numbers), `tasks_fire.ts` (a start: places, waiting, the run record), `tasks_starts.ts` (several triggers on one task), `tasks_start.ts` and `tasks_missed.ts` (app start and missed runs), `tasks_create_task_job.ts` (schedules), `tasks_watch.ts` (folders), `tasks_listen.ts` and `tasks_await.ts` (bots, tasks, pages, computer signals), `tasks_hook_*.ts` (the server for web requests), `tasks_held.ts` and `tasks_spend.ts` (ceilings), `tasks_propose.ts`, `tasks_accept.ts` and `tasks_walk.ts` (Propose changes), `tasks_normalize_queue.ts` and `tasks_settle_queue.ts` (the queue), `tasks_approve_schedule.ts` (approval), `tasks_inbox.ts` (reports) |
| `src/main/agent/agent.ts` | How the assistant runs a task: model or coding agent, folder, picks, budget |
| `src/main/agent/tools/tasks/task.ts` | The `task` tool |
| `src/shared/agent_tools.ts` | `TASKS_BUILTIN_TOOL_IDS`, the tools a task can have |
| `src/shared/bot.ts`, `src/shared/bot_paused.ts`, `src/shared/triggers/` | `BotTrigger`, `BotTask`, the limits of a bot's tasks, the stop after failed runs |
| `src/main/bots/listeners/` | One listener per trigger kind, used by both kinds of task |
| `src/main/bots/listen.ts`, `trigger.ts`, `task.ts`, `pause.ts`, `ran.ts`, `hold.ts` | Listening for a bot's tasks, checks of a trigger and of a task, pause, kept runs, starts held while offline |
| `src/main/bots/harness.ts` | `runTask`: how a bot's task runs, and how open work goes on after a restart |
| `src/main/bots/tools/setup.ts`, `src/main/bots/tools/bot.ts` | The bot's `setup_*` tools and the assistant's `bot` tool |
| `src/main/events/task.ts`, `src/main/events/apply.ts` | The report to the chat that made a task, and the entries of the Activity bell |
| `src/main/ipc/tasks.ts`, `src/preload/tasks.ts` | The `window.tasks` API of the windows |
| `src/renderer/src/pages/tasks/` | The task page and the **New task** dialog |
| `src/renderer/src/pages/home/bots/Task.tsx`, `Runner.tsx`, `triggers/` | The task editor both kinds share: text, triggers, model or coding agent |
| `src/renderer/src/pages/settings/pages/tasks/` | **Settings › Background tasks**: list, detail, form, default model, Reports |
| `src/renderer/src/components/app/navigationbar/ActivityTask.tsx` | The row of a task in the Activity bell |
