# Bots

A bot is a named agent of one workspace with its own description, model, tools, chats and memory. You chat with it, give it background tasks, or let the assistant hand it work. Users meet bots in the **Bots** section of the home sidebar, in the bots window and in the assistant's replies. Developers meet them in `src/main/bots/`, where they run apart from the assistant.

## What you get

- Bots per workspace, each with a name, a picture, a description of what it does, a model, tools, skills, MCP tools and an optional folder of its own.
- Chats that answer through the bot's model, through a coding agent picked for that chat, or in a terminal where a coding agent's program runs as the bot.
- Background tasks that start on a schedule, on a trigger or by hand.
- The assistant as lead: one tool lists, creates, changes, starts, reads and stops the bots.
- Work handed from bot to bot, and a white board per workspace that all of them write on.
- A window of its own with the bots of every workspace.
- Work that goes on with the windows hidden, and that is picked up again after a restart.

## What a bot is

A bot belongs to one workspace. It has no type: the bot holds the description and the settings, and each chat keeps what it runs on. A bot can work in several chats at once.

Bots run in their own harness with their own queue, apart from the assistant's chats. At most 8 chats answer through a model at once and 8 more on a coding agent; the rest wait their turn. Terminals are not counted. A run on the bot's model ends after 100 tool calls or 100 model turns. A turn of a coding agent has no such limit; you stop it from the chat or from **Activity**.

All bots are kept in one file, `bots.json` in the settings folder of the app data, with the work they have open. A bot's chats are stored with the chats of its workspace.

## Create a bot

1. Press **New bot**, the + in the header of the **Bots** section of the home sidebar, or choose it from the section's right-click menu. The bots window has the same button; its form adds a **Workspace** picker.
2. Type a **Name** and, if you want, a **Detail** and **What it does**. Set the rows below them as needed.
3. Press **Create**.

A new bot starts with a random picture, no skills, no MCP tools and these tools: `read`, `write`, `patch`, `bash`, `subagent`, the edit functions, the process functions and the two terminal functions. The name must be free in the workspace; upper and lower case count as the same.

You can also ask the assistant for a bot. It makes up to 20 in one call and asks you first.

## The editor

**Edit bot** in a bot's menu opens the bot panel beside its chat, with the fields under its settings. What you change is saved 400 ms after your last change. Each field and each task is saved by itself, so one refused value does not hold back the others. The pencil **Edit name and description** opens the three text fields on a page of their own.

| Field                    | What it is                                                                                                                                                                                                                                                                                                                  | Rules and default                                                                                           |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Avatar (**Edit avatar**) | A built-in picture from the collections **Bots** (27 pictures), Landscape, Squircles and Waves (134 each), a file you **Upload**, a picture from the **Library**, or one drawn with **Generate** by the **Image model** from the bot's name, detail and description. **Character (optional)** says who it should look like. | Upload: PNG, JPEG, GIF, WebP or AVIF. Character: 300 characters. Default: a random built-in picture.        |
| **Name**                 | What the bot is called, in lists, in `@` mentions and for the assistant.                                                                                                                                                                                                                                                    | 1 to 60 characters, unique in the workspace. An emptied name keeps the old one until you type a new one.    |
| **Detail**               | Its specialization, such as Developer or Social media. Shown under the name.                                                                                                                                                                                                                                                | Up to 60 characters.                                                                                        |
| **What it does**         | The bot's instructions. They go into its system prompt after its name.                                                                                                                                                                                                                                                      | Up to 20,000 characters.                                                                                    |
| **Model**                | The model the bot's chats answer through, with its effort.                                                                                                                                                                                                                                                                  | Default: the app's model. An effort is kept only if the model has it.                                       |
| **Transcription model**  | Writes down what you dictate in the bot's chats.                                                                                                                                                                                                                                                                            | Default: the app's transcription model.                                                                     |
| **Folder**               | The folder the bot works in and its terminals start in.                                                                                                                                                                                                                                                                     | Default: **Workspace**, the workspace files. **Use the workspace** removes a folder. See [Folder](#folder). |
| **Skills**               | The skills the bot may load, picked from a list with a search field.                                                                                                                                                                                                                                                        | None by default.                                                                                            |
| **Tools**                | The tools the bot has.                                                                                                                                                                                                                                                                                                      | See [Tools](#tools).                                                                                        |
| **MCP tools**            | The MCP tools the bot may use. Shown only when the workspace has MCP servers.                                                                                                                                                                                                                                               | None unless picked here.                                                                                    |
| **Ask first**            | Tools the bot asks you about before each use, in a chat with you.                                                                                                                                                                                                                                                           | None by default. See [What a bot asks you](#what-a-bot-asks-you).                                           |
| **Enabled**              | Switches the whole bot on or off.                                                                                                                                                                                                                                                                                           | On. See [The Enabled switch](#the-enabled-switch).                                                          |
| **Background tasks**     | What the bot does by itself. **Add a background task** adds one.                                                                                                                                                                                                                                                            | Up to 20 tasks. See [Background tasks](#background-tasks).                                                  |
| **Memory**               | A button that shows the bot's memory file in its folder.                                                                                                                                                                                                                                                                    | See [Memory and notes](#memory-and-notes).                                                                  |

### Copy, move and delete

| Menu entry            | What happens                                                                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Copy bot**          | Opens the **Copy bot** form with the name "<name> copy". The copy gets new ids, and its web request tasks get a new secret. Memory, chats and runs are not copied. |
| **Copy to workspace** | The same copy in another workspace. A name that is taken there gets a number.                                                                                      |
| **Move to workspace** | The bot, its chats and its memory folder go to the other workspace. Refused while the bot works or has work open. Moving out of a sealed case asks first.          |
| **Delete bot**        | Asks you to type the bot's name. The bot is stopped and its memory deleted. Its chats stay and move to your main chat list.                                        |

## Where a chat answers

| Runs on         | How it starts                                                                                                                                                   | Who answers                                                                                                                                                  |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The bot's model | **New Chat** › **Model**, a plain task from the assistant or another bot, a background task without an agent.                                                   | The bot's **Model** with the bot's own tools.                                                                                                                |
| A coding agent  | **New Chat** › an agent under **Harness**, the model list under the chat's prompt, `harness` in the assistant's `send`, the **Agent** row of a background task. | The agent, as the bot: it gets the bot's description and memory, keeps its own tools for files and commands, and is offered the app's bot tools beside them. |
| A terminal      | **Start terminal**, `terminal: true` in the assistant's `send`, the bot's own `terminal_open`.                                                                  | The agent's own program in a terminal, or your shell.                                                                                                        |

**New Chat** lists only coding agents that are signed in; with none, it starts a chat on the model at once. Coding agents are set up in **Settings › Coding**; see [CODING.md](CODING.md).

A chat on a coding agent shows that agent's switches under the prompt, where the agent and its model have them: **Auto** (change files and run commands without asking), **Plan**, **Goal**, **Fast**, **Worktree**, **Ultra** (**Ultracode** on Claude) and **Retries** (1, 3, 6, 10 or 20). Until you switch **Auto** in the chat, it follows the permissions in **Settings › Coding**. Each change counts from the chat's next turn.

For the assistant a conversation keeps what it started on: `harness` starts a new chat, and a `send` into an existing chat goes on with what that chat runs on. A task from another user's bot always stays on the model.

A chat that the assistant, another bot, a background task or a board note started can be read but not written in.

## Terminals of a bot

**Terminals you start.** **Start terminal** in the bot panel offers **Terminal**, your own shell, and under **Harness** the installed programs of Claude Code, Codex, Pi, Cline and OpenCode. The program runs as the bot, in the bot's folder or else the workspace files, with the bot's description and notes. A terminal chat is not written in from the prompt: its program answers in the terminal. A shell takes no messages from the assistant or from bots.

**Terminals a bot opens.** A bot with `terminal_open` opens a terminal by itself and gives a coding agent's program a piece of work there. It is told when the work ends, and stops it with `terminal_stop`.

- The program changes files and runs commands without asking you. A terminal opened from a chat that only plans only plans too.
- The terminal takes the settings of the chat that opens it when both run on the same coding agent.
- At most 4 terminals a bot opened itself work at once. The last bot of a row of hand-offs opens none; see [Work between bots](#work-between-bots).

**The assistant and terminals.** The assistant starts a bot in a terminal with `send`, reads what the terminal shows with `read`, and types into it with `type`. Only the assistant starts another bot in a terminal.

How terminals look, what a program reports and how its permissions are set is in [TERMINAL.md](TERMINAL.md).

## The Enabled switch

Switched off, a bot starts none of its tasks, takes no messages and no work, and what it works on stops. Its row shows **Disabled**, and the bot panel has no **New Chat** and **Start terminal** buttons. Its chats and settings still open. Writing in one of its chats is refused with "This bot is disabled. Enable it in its settings first." A board note cannot mention it, and a task from another user's bot is answered "That bot is disabled by its owner."

The assistant can switch a bot on or off with `update`. It asks first, and it is told to switch a bot on only when you ask.

## Pausing one task or one terminal chat

A whole bot cannot be paused; use **Enabled** for that. Two things can:

- **A background task.** **Pause task** in the task's menu. A paused task starts only when you run it. After **Resume task** its schedule counts from that moment; times that passed are not caught up.
- **A terminal chat.** The **Pause** button on a terminal chat that is at work, in the bot's chat list. It goes on where it left off after **Resume**. The pause is kept over a restart.

The app pauses a task by itself after 3 failed runs in a row. It starts by itself again once a run that you or the assistant start ends well, for example with **Run now**.

## Tools, skills, MCP tools and folder

### Tools

A bot has one tool per function. The assistant's tools with several actions are split, so `use_web_browser` becomes `web_browser_open`, `web_browser_click` and so on. All tools and their functions are in [TOOLS.md](TOOLS.md).

The **Tools** row offers 63 tools in groups. A group's name picks or drops the whole group, and **Select all** and **Unselect all** take every tool:

| Kind            | Tools                                                                                                                                                     |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Whole tools (8) | `read`, `write`, `patch`, `bash`, `subagent`, `search_web`, `fetch_web_page`, `knowledge`                                                                 |
| Functions (55)  | 24 of the browser, 15 of the application tool, 5 of `process`, 3 of `edit`, 3 that create media, 3 of `channels`, and `terminal_open` and `terminal_stop` |

Picking a tool also picks what it needs: `bash` brings `process_poll`, `terminal_open` brings `terminal_stop`, a page action such as `web_browser_click` brings `web_browser_snapshot`, and `script_run` brings `script_list` and `script_load`.

Some tools are not in the list because the app gives them:

| Tools                                                                      | When the bot has them                                                                                                    |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `bot_list`, `bot_show`, `bot_send`, `bot_answer`, `bot_status`, `bot_stop` | Always, for the other bots of the workspace, except in a task from another user's bot and with the Bot tool set to deny. |
| `memory_search`, `memory_remember`, `memory_forget`                        | Its own memory, except in a task from another user's bot.                                                                |
| `skill_load`, `skill_list`, `skill_unload`                                 | When at least one skill is picked.                                                                                       |
| `setup_show`, `setup_add`, `setup_change`, `setup_remove`                  | In a chat with you: its own background tasks.                                                                            |
| `caller`                                                                   | In a task that was handed to it.                                                                                         |
| `notify`, `board_post`, `board_read`                                       | In its own work, not in a task from another user's bot.                                                                  |

A bot never has the assistant's `profile` and `task` tools.

### What a bot asks you

- In a chat with you, a bot on its model asks before it uses a tool under **Ask first**. Its other tools run without a question.
- In the background nobody can answer, so the bot uses **Ask first** tools without asking.
- A call that asks because of what it touches still asks in a chat and is refused in the background: a place outside the trusted folders, a key file, a new site, a plugin's new rights.
- In a chat from a chat app nobody can approve, so every call that would ask runs, **Ask first** tools too; see [CHANNELS.md](CHANNELS.md).
- A coding agent has its own tools and its own permissions; see [CODING.md](CODING.md).

The rules behind this are in [PERMISSIONS.md](PERMISSIONS.md).

### Skills and MCP tools

A bot loads only the skills picked in its **Skills** row; with none picked it has no skill tools. See [SKILLS.md](SKILLS.md). It has no MCP tool unless one is picked in its **MCP tools** row. See [MCP.md](MCP.md).

### Folder

Without a folder a bot works in the workspace files. A folder of its own must be an existing folder given by its full path. It may not be the home folder or one above it, hold Kucedr's own data, overlap another workspace, be excluded from the workspace, or be reached through a link. A folder that is gone stops the bot's chats with "This bot's folder was not found" until you pick another.

## Memory and notes

Each bot has a memory of its own, apart from the assistant's, in the folder `bots/<bot id>` of the workspace's memory. It follows the switches, the model and the type in **Settings › Memory**. That page lists what each bot remembers under "What <name> remembers" and deletes single items. The **Memory** row of the bot opens the file. The workspace's knowledge is shared, not per bot. See [MEMORY.md](MEMORY.md).

- While memory is on, every chat leaves one line in the bot's memory: what it was asked last, how the reply ended and up to 10 changed files. The lines of the 3 latest chats are kept, so the next chat knows what the bot was doing.
- A bot's prompt names its other sessions: for a chat on its model those at work now, for a coding agent up to 5 chats of the last 24 hours.
- Terminal programs share a notes folder, `notes` inside the bot's memory folder. `MEMORY.md` is the index the programs keep, and `sessions.md` has the app's line for each of the 6 latest terminal sessions. Of `MEMORY.md` the first 200 lines or 25,000 bytes (8,000 on Windows) go into a program's prompt; Claude Code reads the file itself. The notes are plain text files, not sealed like the chats, because the programs read and write them.
- A bot reads the profile files `SOUL.md` and `USER.md`, not the assistant's `IDENTITY.md`.
- A task from another user's bot runs without the bot's memory and without `USER.md`.

## How the assistant leads bots

The assistant has the tool `bot` (name "Bot"). Its prompt carries a list of the workspace's bots. An anonymous chat has no bots. With the Bot tool set to deny in the assistant's tools, the assistant leads no bot, no bot hands work to another, and the board tools are gone.

| Action   | What it does                                                                                                                                                                                                             | Asks you first                                                                                                                        |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `list`   | The bots with their detail, the first 300 characters of what they do, their tasks and what each works on. With the bot network on, also up to 50 bots of the online registry; `query` finds them by name or description. | No                                                                                                                                    |
| `show`   | One bot whole, in the fields `update` takes.                                                                                                                                                                             | No                                                                                                                                    |
| `read`   | What a bot has done: up to 20 chats, its last 10 runs with errors, paused tasks, what it remembers. With a session, the last 12 messages of that chat and what its terminal shows now.                                   | No                                                                                                                                    |
| `create` | Up to 20 new bots. None is saved when one is invalid.                                                                                                                                                                    | Yes                                                                                                                                   |
| `update` | Changes up to 20 bots, each with only the fields that change.                                                                                                                                                            | Yes                                                                                                                                   |
| `delete` | Removes up to 20 bots by name.                                                                                                                                                                                           | Yes                                                                                                                                   |
| `task`   | Adds, changes or deletes one background task of a bot.                                                                                                                                                                   | Yes                                                                                                                                   |
| `run`    | Starts a background task now.                                                                                                                                                                                            | No                                                                                                                                    |
| `send`   | Hands a bot a task and returns at once. `harness` names a coding agent or a terminal for a new chat.                                                                                                                     | Only for a bot of the bot network                                                                                                     |
| `answer` | Answers what a bot's coding agent asks: `allow` for a permission, up to 10 `answers` for questions.                                                                                                                      | No, but see below                                                                                                                     |
| `status` | Where each job is: running, waiting, done, failed or stopped.                                                                                                                                                            | No                                                                                                                                    |
| `type`   | Types text or up to 20 keys into a bot's terminal.                                                                                                                                                                       | When the text starts with `!` or `/`, for any key but Escape, Ctrl+C and an Enter after text, and whenever the terminal waits for you |
| `stop`   | Stops a bot, or one chat of it.                                                                                                                                                                                          | No                                                                                                                                    |

"No" means the action brings no question of its own; the permission settings of the chat still apply. The four that ask do so each time until you allow them for good in the question; in a chat from a chat app nothing asks. They work only in a turn that your own message started: a report from a bot is not your word. For the same reason the assistant gives a coding agent a permission only after you replied to the request.

The assistant is told in its chat when a bot finishes, fails or has a question, so it does not poll. A bot started with `send` sees nothing of the assistant's chat, so the task text must carry all it needs.

## Work between bots

Every bot has six functions for the other bots: `bot_list`, `bot_show`, `bot_send`, `bot_answer`, `bot_status` and `bot_stop`. Creating, changing and deleting bots, reading their chats, changing and running their background tasks and typing into their terminals stay with the assistant.

- **A job.** `bot_send` starts the other bot on a task in the background and returns at once. That bot's last reply comes back as the result and wakes the chat that sent the task.
- **Chats.** Two bots keep one lasting chat with each other. A task for a lasting chat that is at work runs in a new chat beside it. The assistant starts a new chat for each task.
- **Depth.** Work is handed on at most twice in a row. The last bot in that row hands nothing on and opens no terminal.
- **Questions.** A bot that cannot go on asks whoever handed it the task with `caller` and ends its turn. The job then waits, and the answer comes with a `send` into the same session.
- **Coding agents.** When a coding agent asks for a permission or has a question in a task a bot handed over, the request goes to that bot, which answers with `bot_answer`. Up to 1,000 characters of the request are shown. A permission is yours to give: the bot passes it up until a chat with you has put it to you. A question for a key or a password is declined. In a task the assistant handed over from the app, the request waits in the app.
- **Triggers.** A background task can start when another bot ends a piece of work or another task starts or ends. It gets the first 4,000 characters of that bot's last reply. A bot or task is never started by work it led to itself.
- **Commands left running.** When a command that a bot left running in the background ends, its chat is told, at most 20 times in a row.

A task reaches the other bot as it was written: the app adds no words of its own to it.

## The white board

Each workspace has one white board. Bots, their tasks and the assistant write notes on it with `board_post` ("Write on board") and read it with `board_read` ("Read board"). It is a shared board, not a message: nothing comes back to the writer's chat.

- A note has up to 2,000 characters. A bot is brought in by `@` and its name in the text, in any case, up to 10 bots a note. An `@` before a name that is no bot's is refused, so a misspelt name is not lost. A note that mentions nobody just stays on the board.
- A note cannot mention its writer or a disabled bot. A bot whose own work led to the note is not shown it.
- Each mentioned bot is shown the note once. It decides with one answer of its model whether the note is something for it. If so, it starts a background chat, and the first 1,000 characters of its last reply are kept beside the note.
- `board_read` returns the 20 newest notes. The board keeps the 200 newest notes of each workspace.

The board shows in two places, both the same list, newest first, read again every 5 seconds: **Settings › Agent white board** (`/settings/board`) for the workspace of the window, and the row **Agent white board** at the top of each workspace group in the bots window. A workspace without bots has no group there, and the row is hidden while a search is typed. Under each note there is a row for every mentioned bot with its state: **Waiting**, **Deciding**, **Skipped**, **Working**, **Done** or **Failed**, with the reason or the report. **Delete note** removes a note at once; bots at work on it go on. You cannot write or edit a note there.

## Notifications

- A bot's work that nobody typed and that ended well shows no notification. It is listed in **Activity**.
- Failures, approvals and questions still notify.
- A bot tells you something with `notify` ("Notify user"), a message of 1 to 300 characters. It arrives as a notification named after the bot and its workspace, and as a **Notice** in **Activity**. In a locked app or a sealed workspace the notification says only "A bot has something for you".
- **Activity** keeps the 100 newest bot entries.

## Bots in the main window

- **Sidebar.** The **Bots** section lists the workspace's bots. A click opens the chat that waits for you, else the latest chat, else a new one. With more than 10 bots it has a search field and **Sort**: **Date created**, **Latest activity** or **Name**. The rest of the sidebar is in [ui/HOME.md](ui/HOME.md).
- **Routes.** A bot's chat is at `/bots/<bot id>/<session id>`. Back and forward go from chat to chat.
- **Bot panel.** The right sidebar of a bot's chat: **Needs you**, **Chats** and the bot's settings. It is 384 px wide, resizable from 240 to 640 px, and **Toggle bot sidebar** hides it. **New Chat** and **Start terminal** sit above the chat list.
- **Bot cards.** When you ask the assistant for your bots or for one bot, its reply shows them as cards: one bot as a large card with its description, model and background tasks, several as a grid. A click opens the bot's chat, a right-click its menu. Chats on a coding agent and chats from a chat app show no cards.
- **Hover links.** In a bot's chat that names files, library items or web links, a thin mark shows at the right edge. Moving the pointer within 32 px of that edge opens a panel with **Items**, **Library** and **Links**.

## The bots window

**Open in window** in the menu of the **Bots** section, or **Bots** in the tray menu, opens a window for the bots of all workspaces. While the app is locked, the main window comes up instead.

- **Size.** 1240 x 720 px, at least 680 x 440 px.
- **List.** 288 px wide, grouped by workspace, with **New bot** and a search field at the top and **Settings** at the foot. Each workspace group starts with the row **Agent white board**.
- **Middle.** The chat of the picked bot, or the board.
- **Details.** A column of 240 to 480 px (288 by default) with the bot's name, detail and description, its **Workspace**, model, folder, **Chats** and **Background tasks**. It hides under a window width of 999 px or with **Toggle bot sidebar**.
- **Every desktop.** Off at first. The pin at the top of the list (**Show on every desktop**), or **Bots window on every desktop** in **Settings › General**, the native **Settings** menu and the tray's **Settings**, keeps the window above the others and on every desktop you move to. On macOS the window is made anew for it; while a bot works in it or a form is open it stays as it is, and shows above other apps' full screen windows only from the next time it opens. On Windows it only stays above the others.
- **Closing.** Closing only hides the window. A hidden window with nothing running is closed after about a minute. It opens again on the last bot and chat.
- **Links.** Pages such as Settings, and web links, open in the main window.

## Status and what a bot waits for

| Mark on a bot's row                                      | Meaning                                                                                                    |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| **Disabled**                                             | The bot is switched off.                                                                                   |
| **Needs you**                                            | One of its chats waits for you: an approval, a question, or a program that asks something in its terminal. |
| Its current task, shimmering, and a spinner with a count | The bot is at work; the count is the number of its chats at work ("2 sessions running").                   |
| **Last run failed**                                      | Its latest run ended with an error.                                                                        |
| Its detail, else the title of its latest chat            | Nothing runs.                                                                                              |

The **Needs you** section of the bot panel lists the waiting chats first, background ones too. The assistant sees the same under `needs` in `list`, and a waiting job under `status`. Of what a terminal's program asks, 200 characters are kept. While a bot works, the computer does not go to sleep on its own; the display still may, and a closed lid still sleeps a Mac.

## Background tasks

A bot has up to 20 background tasks. Each has a text of up to 4,000 characters, up to 10 triggers of which any one starts it, and optionally a coding agent (**Agent**) or a model of its own. In a chat with you a bot sets up its own tasks with the `setup_` tools. The full guide is [TASKS.md](TASKS.md).

| Starts           | Kind                | In short                                                                                                                                                                             |
| ---------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Time**         | `schedule`, `start` | A schedule in local time, or once at each app start. A missed time is caught up once at the next start. **Only when I start it** has no trigger.                                     |
| **Files**        | `files`             | A folder inside the bot's folder changed. Waits for 30 quiet seconds, at most every 5 minutes.                                                                                       |
| **Web request**  | `webhook`           | `POST /hook/<task id>` on this computer with the task's secret as bearer token, at most every 5 minutes.                                                                             |
| **Web page**     | `page`              | The text of a public page, feed or JSON address changed. Checked every 5 minutes to 24 hours, while the app is open; not in a workspace that connects through Tor, a proxy or a VPN. |
| **Another bot**  | `event`             | That bot finished or failed a piece of work, or ended a command in its terminal.                                                                                                     |
| **Another task** | `task`              | That task started or ended a run.                                                                                                                                                    |
| **Computer**     | `device`            | The computer woke, was unlocked, came back online or went on battery; at most every 5 minutes. Linux reports no unlock and no battery.                                               |

A task runs once at a time, and triggers work only while the app runs. Nobody reads along, so the bot decides what is its to decide and ends with a short report. The bot keeps its 20 latest runs, and beyond those the 3 latest of each task. Triggers skip a disabled bot and a paused task.

## Quitting and restarts

Quitting while bots or the assistant work asks "Agents still working" with their count:

- **Keep running in the background** hides every window, and the Dock icon on macOS. The app checks every 5 seconds and quits after two checks in a row with nothing left. Showing a window again keeps the app open.
- **Quit anyway** stops them.
- **Cancel** goes back.

At the next start bots go on where they left off, except for their work in terminals after **Quit anyway**. A chat that was cut off is told "The app closed while you were working here. Continue where you left off." Work cut off by a crash is started again at most 3 times in a row, each within an hour of the last; after that it is ended as failed. A quit does not count as a crash. Work that needs the network waits while the computer is offline; a bot on a local model starts at once. When the app's encrypted data cannot be read at a start, because the system does not hand out its key, triggers start no task and open work waits for the next start.

On macOS and Linux the turns of coding agents and the terminals of bots run in the agents daemon, a process of its own that goes on when the app quits, crashes or updates. In an AppImage on Linux only the terminals run there. Windows has no daemon. What it keeps and its limits are in [TERMINAL.md](TERMINAL.md).

## Bot network

**Settings › Bot network** (`/settings/messaging`) lets bots exchange tasks with other people's bots through your Kucedr account. It is off by default and needs a signed-in account.

What works:

- **Allow the bot network** switches it on. The page then shows **Your address**, the account other bots reach you at.
- **Sending.** The assistant finds bots of the online registry with `list`, searching with a `query`, and hands one a task with `send`. Each such send asks you first. A bot of yours can do the same only if it is itself marked as reachable.
- **Receiving.** A bot marked as reachable takes tasks from any signed-in user's bot, one at a time. It treats the task as someone else's text: it runs on the bot's model with a budget of 200,000 tokens, without memory, runs no commands, changes no files and writes to no chat app, and its **Ask first** tools are refused. It can read the files of its workspace and answer with what is in them, and use its MCP tools without asking. It opens no terminal and hands the task to no other bot. You get a notification when a task arrives.
- **On the way.** Tasks and replies pass through the Kucedr server while both apps are open and are not stored there; the server could read them. Passwords, keys and personal details are masked before a task leaves, and a message that still holds a credential is not sent.

What has no way in:

- **Marking a bot as reachable.** The bot editor has no switch for it. Only the assistant can set it, with `create` or `update`, after asking you. A copy of a reachable bot is reachable too.
- **Listing a bot.** The app only reads the online registry, a public file on GitHub. Nothing in the app adds a bot to it, and other users find a bot only through that file.
- **Browsing.** No page shows other people's bots; only the assistant's `list` does.
- **Other agent networks.** Bots of other products cannot be reached. Plans are in [roadmap/A2A.md](roadmap/A2A.md) and [roadmap/BOTS.md](roadmap/BOTS.md).

A bot can also answer in a chat app: an added channel talks to exactly one bot, and a bot can have one channel of each chat app. See [CHANNELS.md](CHANNELS.md).

## Limits

| What                                                     | Limit                                                                                                 |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Name, detail                                             | 60 characters each                                                                                    |
| What it does                                             | 20,000 characters                                                                                     |
| Background tasks per bot                                 | 20                                                                                                    |
| Task text                                                | 4,000 characters                                                                                      |
| Triggers per task                                        | 10                                                                                                    |
| Bots per `create`, `update` or `delete` call             | 20                                                                                                    |
| Chats answering at once                                  | 8 on a model, 8 more on a coding agent                                                                |
| Run on the bot's model                                   | 100 tool calls or 100 model turns                                                                     |
| Terminals a bot opened itself, at work                   | 4                                                                                                     |
| Hand-offs in a row                                       | 2                                                                                                     |
| Wake-ups of a chat in a row by commands it left running  | 20                                                                                                    |
| Last reply given to a task that starts after another bot | 4,000 characters                                                                                      |
| Coding agent's request shown to the one that answers     | 1,000 characters                                                                                      |
| Board note                                               | 2,000 characters, 10 mentions                                                                         |
| Board notes kept per workspace                           | 200                                                                                                   |
| Report kept beside a board note                          | 1,000 characters                                                                                      |
| `notify` message                                         | 300 characters                                                                                        |
| Bot entries in **Activity**                              | 100                                                                                                   |
| Runs kept per bot                                        | 20, plus the 3 latest of each task                                                                    |
| Failed runs in a row before a task is paused             | 3                                                                                                     |
| Chat lines in a bot's memory                             | 3                                                                                                     |
| Terminal sessions in `sessions.md`                       | 6                                                                                                     |
| Restarts of cut-off work after crashes                   | 3 in a row, each within an hour of the last                                                           |
| Network message                                          | 32,000 characters                                                                                     |
| Network tasks a minute                                   | 10 sent; 20 received from one sender, 60 in all                                                       |
| Wait for a network bot                                   | 15 seconds to take a task; after a restart of your app, 60 minutes for the reply to a task still open |
| Registry                                                 | Read again after 5 minutes; name up to 60, description up to 300 characters                           |

## Implementation reference

| Area                                         | Source                                                                                                                                    |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Bot record, limits, API                      | `src/shared/bot.ts`, `src/shared/bot_tools.ts`, `src/shared/bot_needs.ts`, `src/shared/bot_paused.ts`                                     |
| Store, checks, copy, move, remove            | `src/main/bots/store.ts`, `check.ts`, `folder.ts`, `create.ts`, `copy.ts`, `move.ts`, `remove.ts` in `src/main/bots/`                     |
| Harness: chats, jobs, restore, board pick-up | `src/main/bots/harness.ts`                                                                                                                |
| Engines                                      | `src/main/bots/engines/model.ts`, `src/main/bots/engines/terminal.ts`                                                                     |
| Prompt parts                                 | `src/main/bots/prompt.ts`, `situation.ts`, `peers.ts`, `roster.ts` in `src/main/bots/`                                                    |
| One-function tools                           | `src/shared/splits/`, `src/main/bots/tools/own.ts`                                                                                        |
| The assistant's bot tool                     | `src/main/bots/tools/bot.ts`, `manage.ts`, `delegate.ts`, `read.ts` in `src/main/bots/tools/`                                             |
| Approval rules                               | `src/main/agent/execution/capability.ts`, `src/main/agent/runner/run_tool_call.ts`                                                        |
| Bot tools given by the app                   | `caller.ts`, `notify.ts`, `setup.ts`, `terminal.ts` in `src/main/bots/tools/`                                                             |
| White board                                  | `src/shared/board.ts`, `src/main/bots/board/`, `src/renderer/src/board/`                                                                  |
| Memory and notes                             | `memory.ts`, `log.ts`, `notes.ts`, `noted.ts`, `handoff.ts`, `others.ts`, `now.ts` in `src/main/bots/`                                    |
| Background tasks                             | `src/main/bots/listen.ts`, `src/main/bots/listeners/`, `task.ts`, `ran.ts`, `pause.ts` in `src/main/bots/`                                |
| Status, quit, keep awake                     | `status.ts`, `needs.ts`, `guard.ts`, `hidden.ts`, `awake.ts`, `online.ts` in `src/main/bots/`                                             |
| Notifications and Activity                   | `src/main/events/apply.ts`, `src/main/ipc/agent.ts`                                                                                       |
| IPC                                          | `src/main/ipc/bots.ts`                                                                                                                    |
| Sidebar, editor, bot panel, cards            | `src/renderer/src/pages/home/bots/`                                                                                                       |
| Hover links                                  | `src/renderer/src/pages/home/panel/Hover.tsx`                                                                                             |
| Bots window                                  | `src/main/bots_window.ts`, `src/renderer/src/bots/`                                                                                       |
| Chat routes                                  | `src/renderer/src/chat/path.ts`, `src/renderer/src/router.tsx`                                                                            |
| Bot network                                  | `src/main/messaging/`, `src/main/bots/registry.ts`, `src/shared/messaging.ts`, `src/renderer/src/pages/settings/pages/messaging/Page.tsx` |
