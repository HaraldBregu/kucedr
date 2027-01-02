# Bots, channels, and the bot network

## Bots

Guide: [Bots](../BOTS.md)

A bot is an assistant with its own name, instructions, tools, skills, and memory. Bots belong to a workspace and have no type: a bot answers with its model, and any one chat of it can run on a coding agent instead (Claude Code, Codex, Cline, OpenCode, or Pi, set up in **Settings › Coding**), in a chat or in the agent's own program in a terminal. The user chats with it from the Home sidebar or the bots window, and the main agent and other bots can hand it work. By default it works in the workspace; it can be given another folder. Bots run in a queue of their own, apart from the main agent's chats.

### The bot and its settings

- **Create.** **New bot** in the **Bots** section of the Home sidebar, or in the bots window (there with a **Workspace** row), opens the editor; **Create** saves the bot and opens its first chat. A new bot starts with files, commands, subagents and the two terminal tools picked (15 of the 63 in the picker), besides the functions for the other bots that every bot has, and with no skills.
- **Editor.** The same rows show in the bot panel beside a chat and in the bots window, and each change is saved as you type. Rows: **Name** and **Detail** (60 characters each), **What it does** (20,000 characters), **Model**, **Transcription model**, **Folder**, **Skills**, **Tools**, **MCP tools**, **Ask first**, **Enabled**, **Background tasks** and **Memory**. A name is used once per workspace; while the name field is empty, the other changes are saved under the last name.
- **Avatar.** **Edit avatar** picks one of the built-in pictures, an image from **Upload** (png, jpg, gif, webp or avif) or from the **Library**, or draws one with **Generate** on the chosen **Image model**; **Character (optional)** takes up to 300 characters. A built-in picture moves while the pointer is over it.
- **Model and transcription model.** **Model** is the bot's default model, with its effort where the model has one; a chat can pick another in its model list. **Transcription model** writes down what you dictate in the bot's chats.
- **Skills and MCP tools.** A bot loads only the skills picked under **Skills**; with none picked it has no skill tools. It has no MCP tool unless picked under **MCP tools**, a row that shows only when MCP servers exist. See [SKILLS.md](../SKILLS.md) and [MCP.md](../MCP.md).
- **Folder.** Without a folder the bot works in the workspace files. A folder is refused when it is the home folder or one above it, holds Kucedr's own data, overlaps another workspace, is excluded from the workspace, or is reached through a link. The button under a bot chat's prompt shows the folder and opens it; when the folder changes, the bot's chats on a coding agent start over in the new one.
- **Enabled.** Switched off, the bot starts none of its tasks, takes no messages and no work, and what it works on stops. Its row shows **Disabled**. A new chat with it still opens, so its settings stay in reach, but what is written there is refused. A bot cannot be paused as a whole.
- **Copy, move and delete.** The bot's menu has **New Chat**, **Run now: …** for each task, **Edit bot**, **Copy bot**, **Move to workspace**, **Copy to workspace** and **Delete bot**. A copy takes the setup with new ids and a new webhook secret; memory, chats and runs stay with the original. A move takes the chats and the memory along and is refused while the bot has work open. **Delete bot** asks for the bot's name to be typed, stops the bot and deletes its memory; its chats move to the main chat list.

### Tools

The **Tools** row offers 63 tools. Where a main tool has several actions, a bot gets one tool per function, so each can be picked alone.

| Group       | Tools                                                                                                                          | Number |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ | ------ |
| Whole tools | `read`, `write`, `patch`, `bash`, `subagent`, `search_web`, `fetch_web_page`, `knowledge`                                      | 8      |
| Edit        | `edit_replace`, `edit_undo`, `edit_redo`                                                                                       | 3      |
| Process     | `process_list`, `process_poll`, `process_log`, `process_send_keys`, `process_kill`                                             | 5      |
| Browser     | `web_browser_…`, one per browser action                                                                                        | 24     |
| Application | `settings`, `show_map`, `script_list`, `script_load`, `script_run`, and ten `record_…` tools for microphone, camera and screen | 15     |
| Media       | `create_image`, `create_video`, `create_sound`                                                                                 | 3      |
| Channels    | `channel_list`, `channel_state`, `channel_send`                                                                                | 3      |
| Terminal    | `terminal_open`, `terminal_stop`                                                                                               | 2      |

- **Always there.** Six functions for the other bots are not in the picker, because every bot has them: `bot_list`, `bot_show`, `bot_send`, `bot_answer`, `bot_status` and `bot_stop`. A task from another user's bot does not get them.
- **Given by the app.** Not picked either: `memory_search`, `memory_remember` and `memory_forget`; `skill_load`, `skill_list` and `skill_unload` when skills are picked; `setup_show`, `setup_add`, `setup_change` and `setup_remove` when the user is in the chat; `caller` ("Ask caller") when someone handed the bot its task; `notify` ("Notify user"); `board_post` and `board_read`.
- **Never.** A bot has neither the `profile` nor the `task` tool. Creating, changing and deleting bots, reading their chats and typing into their terminals stay with the main agent.
- **Tools that bring another.** Six browser actions bring `web_browser_snapshot`; `script_load` and `script_run` bring the script tools before them; `bash` brings `process_poll`; `terminal_open` brings `terminal_stop`.
- **Ask first.** In a chat with you the bot asks before using the tools picked here. In background work nobody can answer, so it uses them without asking. The rules are in [PERMISSIONS.md](../PERMISSIONS.md), the tools in [TOOLS.md](../TOOLS.md).

### Chats

Each chat of a bot keeps what it runs on. Coding agents are described in [CODING.md](../CODING.md), terminals in [TERMINAL.md](../TERMINAL.md).

| A chat answered by | Started with                                                                                                           | What it has                                                                                                                                                                                                                      |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The bot's model    | "+" above the bot's chats, **Model**; with no coding agent signed in, "+" starts it at once                            | The bot's tools, skills, MCP tools and memory. A run ends after 100 tool calls or 100 model turns                                                                                                                                |
| A coding agent     | "+", group **Harness**, which lists the signed-in agents that offer models; or the chat's model list                   | The agent's own tools for files, commands and the web, the app tools of the bot that apply there (other bots, terminals, channels, board, notify), and the bot's description and memory. **Compact conversation** is not offered |
| A terminal         | **Start terminal**: **Terminal**, your own shell, or an installed program of Claude Code, Codex, Pi, Cline or OpenCode | The program runs as the bot in the bot's folder, with the bot's role, memory and notes as its instructions, and answers in the terminal, not in the prompt                                                                       |

- **Routes.** Every bot chat has the address `/bots/<bot id>/<session id>`, so back and forward go from chat to chat. A bot's chats are kept apart from the main chat list.
- **Chat menu.** **New Chat**, **Rename**, **Clear history**, **Compact conversation**, **Open location**, **Export as Markdown**, **Export as HTML**, **Export as PDF**, **Archive** and **Delete**. A terminal chat has no **Clear history** or **Compact conversation**, and a shell terminal no export.
- **Read-only chats.** A chat that is a bot's background work shows without a prompt; a message sent to it anyway is refused with "This chat is a bot's background work and cannot be written in."
- **Switches of a coding-agent chat.** Under the prompt: **Auto** (change files and run commands without asking), **Plan**, **Goal**, **Fast**, **Worktree**, **Ultra** and **Retries** (1, 3, 6, 10 or 20). **Auto** is always there; the others show only where the agent or its model has them. A chat on an agent that is no longer signed in is refused until you sign in under **Settings › Coding**.
- **Pausing a terminal chat.** **Pause** and **Resume** show in the terminal's header and in the bot's chat list while the terminal is at work or paused, not while it waits for you. A paused chat goes on where it left off.
- **Terminals a bot opens.** With `terminal_open` ("Open terminal") a bot gives a coding agent's program a piece of work in a terminal and is told when it ends; `terminal_stop` ("Stop terminal") ends it. The program changes files and runs commands without asking; opened from a coding-agent chat set to **Plan**, it only plans. At most 4 such terminals of a bot work at once, the app holds 32 terminals in all, and the tools are not there in a task from another user's bot.

### Where bots show

- **Home sidebar.** The section **Bots** lists the workspace's bots; a click opens the bot's latest chat. The list is resizable between 3 and 6 rows and folds. Its menu has **New bot** and **Open in window**, with more than one bot **Expand** or **Collapse**, and with more than 10 bots **Search**; **Sort** (**Date created**, **Latest activity**, **Name**) also shows only with more than 10 bots. See [ui/HOME.md](../ui/HOME.md).
- **Bot panel.** Beside a bot chat, a sidebar (384 pixels by default, 240 to 640, **Toggle bot sidebar**) holds **Needs you**, **Chats** and the bot's settings. Archived chats and chats from a chat app are left out of **Chats** unless they wait for you.
- **Bots window.** **Open in window** and the tray item **Bots** open a window titled "Bots": 1240 by 720, at least 680 by 440, with the bots of every workspace on the left (search, **New bot**, and **Settings** at the foot, which opens Settings in the main window), the chat in the middle and a details column (240 to 480 pixels, hidden in a narrow window). It opens again on the last bot and chat. Closing the window hides it. While the app is locked the main window shows in its place, and locking hides it.
- **Board row.** In the bots window, **Agent white board** is the first row under each workspace that has bots. It opens the board in place of the chat and is hidden while you search.
- **Bot cards.** When you ask the assistant for your bots or for one bot, the reply shows clickable cards with the bot's state and background tasks. Not in an anonymous chat, a chat on a coding agent or a chat from a chat app.
- **Hover links.** The items and links of a bot chat show in a panel while the pointer is within 32 pixels of the chat's right side.
- **Status marks.** A bot's row shows **Disabled**, **Needs you**, a shimmer while it works (with the number of sessions when more than one runs), **Last run failed**, or else its detail. While a bot works the computer does not go to sleep on its own.
- **Notifications.** Work of a bot that nobody typed and that ended well raises no notification; it is listed in **Activity**, which keeps the 100 newest bot entries. With `notify` a bot sends you a message of 1 to 300 characters as a notification and as a **Notice** in **Activity**. In a locked app or a sealed workspace the notification says only "A bot has something for you".

### The assistant and other bots

The main agent leads the bots with the tool `bot` ("Bot"). Each action has a permission of its own (`bot_create`, `bot_send` and so on).

| Action                       | What it does                                                                                                                                                     | Asks you first                                                                                                                    |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `list`, `show`               | The bots, or one bot whole. `cards` shows them as cards. With the bot network on, `list` adds up to 50 of its bots, which `query` filters by name or description | No                                                                                                                                |
| `read`                       | What a bot did: up to 20 chats, 12 messages of one chat, its last 10 runs, up to 60 remembered facts                                                             | No                                                                                                                                |
| `create`, `update`, `delete` | Up to 20 bots a call; none is saved when one is invalid                                                                                                          | Yes, unless the action is set to allow in Settings                                                                                |
| `task`                       | Adds, changes or deletes one background task                                                                                                                     | Yes, unless the action is set to allow in Settings                                                                                |
| `run`                        | Starts a background task now                                                                                                                                     | No                                                                                                                                |
| `send`                       | Hands a bot a task and returns at once; `harness` names a coding agent or a terminal for the new chat                                                            | Only for a bot of the bot network                                                                                                 |
| `answer`                     | Answers a bot's coding agent: `allow` for a permission, up to 10 `answers` for questions                                                                         | No                                                                                                                                |
| `status`, `stop`             | Where each job is; stops a bot or one chat of it                                                                                                                 | No                                                                                                                                |
| `type`                       | Types text or up to 20 keys into a bot's terminal                                                                                                                | For text that starts with `!` or `/`, for any key but Escape, Ctrl+C or an Enter after text, and while the terminal waits for you |

- **Only on your word.** `create`, `update`, `delete` and `task` work in the main chat only, in a turn your own message started. `read`, `run` and `type` are the main agent's alone.
- **Roster.** Every main chat is told which bots the workspace has, what each works on and what each waits for. An anonymous chat has no bots. With the Bot tool set to deny, the assistant leads no bot, no bot hands work to another, and the board tools are gone.
- **Jobs.** `bot_send` ("Send task to bot") starts another bot on a task in the background; its last reply comes back to the chat that sent it. Two bots keep one lasting chat with each other; a task for a chat that is at work runs in a new chat beside it. A bot keeps its 4 latest ended jobs for `bot_status`.
- **Depth.** Work is handed on at most twice in a row ("bots can only be nested two deep"). The last bot in that row hands nothing on and opens no terminal. Only the main chat starts another bot in a terminal.
- **Questions and permissions.** A bot asks whoever handed it the task with `caller`. A coding agent's permission request or question goes to the one that handed over the task, which answers with `answer` or `bot_answer` ("Answer bot's coding agent"); a permission is always yours to give. What waits for you shows under **Needs you** and in **Activity**.
- **As written.** A task reaches the other bot as it was written: the app adds no words of its own, and a coding agent gets it as words, never as one of its commands.

### White board

- **A shared board.** Each workspace has one board. Bots, in their chats and their tasks, and the main agent write notes on it with `board_post` ("Write on board") and read the 20 newest with `board_read` ("Read board"). It is not a way to message a bot: nobody answers there.
- **Mentions.** A note has up to 2,000 characters and mentions bots in its text with `@` and their name, in any case, at most 10, or nobody. An `@` before a word that is no bot's name is refused. A note cannot mention its writer or a disabled bot.
- **What a mention does.** Each bot mentioned is shown the note once and decides with one model call whether to act on it. If so it works in a background chat, and the first 1,000 characters of its last reply are kept beside the note. A bot whose own work led to the note is not started again; it shows as **Skipped**.
- **Where it shows.** **Settings › Agent white board** (`/settings/board`) for the workspace of the window, and the board row of the bots window. Both list the notes newest first, with a row per mentioned bot: **Waiting**, **Deciding**, **Skipped**, **Working**, **Done** or **Failed**. **Delete note** removes a note at once. The board keeps the 200 newest notes of a workspace.

### Background tasks

Guide: [Tasks](../TASKS.md)

A bot can have up to 20 background tasks, each in a chat of its own that you can read but not write in. A task has **What to do** (4,000 characters) and, under **Starts**, up to 10 triggers; any one of them starts it. Without a trigger it runs only when you or the assistant start it. Tasks run only while the app is open.

| Starts on                                | Kind in the editor | Limits                                                                                                                                                                       |
| ---------------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A cron schedule                          | **Time**           | At most every 5 minutes; a missed run is caught up once                                                                                                                      |
| The app starting                         | **Time**           | Once per app start                                                                                                                                                           |
| A changed file                           | **Files**          | A folder inside the bot's folder; after 30 seconds of quiet, at most every 5 minutes                                                                                         |
| A web request                            | **Web request**    | An address on this computer with a bearer secret; answers 202 when taken, 409 while the task runs, 429 within 5 minutes; up to 4,096 characters of the body reach the task   |
| A changed web page, feed or JSON address | **Web page**       | Checked every 5, 15, 30, 60, 360 or 1,440 minutes; the first check only keeps a copy; up to 200,000 characters compared; not checked in a workspace on Tor, a proxy or a VPN |
| Another bot                              | **Another bot**    | When it finishes, fails, or ends a command in its terminal (command filter up to 200 characters)                                                                             |
| Another task                             | **Another task**   | When another task of this bot, or a task of another bot of the workspace, starts or ends                                                                                     |
| The computer                             | **Computer**       | Wakes, is unlocked, is back online, goes on battery; at most every 5 minutes; unlock and battery are not reported on Linux                                                   |

- **What runs it.** A task runs on the bot's model, on another **Model**, or on a **Harness** with **Permissions** (**The agent's own**, **Ask first**, **Allow edits and commands**); harness and model exclude each other. A background run uses the bot's tools without asking.
- **Run, pause, remove.** **Run now**, **Run all now**, **Pause task** and **Resume task**, **Remove task**, **Remove all tasks**. A paused task starts only when you run it. A task that failed 3 times in a row pauses until a run that you or the assistant start goes well.
- **When a run is skipped.** While the task already runs, while the bot is disabled, and, for runs not started by hand, while the vault is locked.
- **History.** A bot keeps its latest 20 runs, and beyond those the latest 3 of each task, with what started them, how long they took and the error. The label says where a run came from, such as **Scheduled**, **Manual**, **Web page changed**, **From the white board** or **From the assistant**.
- **A bot's own tasks.** With the user in the chat, a bot lists, adds, changes and removes its own tasks with `setup_show`, `setup_add`, `setup_change` and `setup_remove`.

### Memory and notes

- **Memory.** Each bot keeps its own memory, apart from the assistant's; the knowledge base stays shared with the workspace. The switches, the model and the type in **Settings › Memory** apply to bots too, and that page lists what each bot remembers, to delete items. The **Memory** row of the editor opens the folder. See [MEMORY.md](../MEMORY.md).
- **Chat lines.** While memory is on, the app keeps one line in the bot's memory for each of its 3 latest chats: what was asked last and how the reply ended, so the next chat knows what the bot was doing.
- **Notes.** The bot's terminal sessions share a notes folder: `MEMORY.md`, kept by the coding agents' programs, and `sessions.md`, where the app keeps one line for each of the last 6 terminal sessions, so a new terminal can pick up the work. A terminal gets at most the first 200 lines and 25,000 characters of `MEMORY.md` (8,000 on Windows); Claude Code reads the file itself.
- **Other sessions.** At the start of a run a bot is told what its other sessions are working on at that moment; a chat on a coding agent is told of up to 5 of the bot's other coding-agent chats active in the last 24 hours.
- **Moves and deletes.** The memory folder moves with the bot and is deleted with it. A task from another user's bot gets no memory.

### Limits, quitting and restarts

| What                                                       | Limit                                  |
| ---------------------------------------------------------- | -------------------------------------- |
| Chats answering at once                                    | 8 on a model, 8 more on a coding agent |
| Run on the bot's model                                     | 100 tool calls or 100 model turns      |
| Terminals a bot opened itself, at work                     | 4                                      |
| Hand-offs in a row                                         | 2                                      |
| Wake-ups of a chat in a row by commands it left running    | 20                                     |
| Report of a finished bot given to a task that waits for it | 4,000 characters                       |
| Restarts of work cut off by a crash                        | 3, within an hour                      |

- **Quitting while bots work.** The app asks "Agents still working: …" with **Keep running in the background** (the default), **Quit anyway** and **Cancel**. Keep running hides Kucedr until they finish, then it quits.
- **After a quit or crash.** At the next start bots go on where they left off: their chats, their own tasks, queued tasks and tasks one bot handed another. Work in terminals does not go on after **Quit anyway**. With the vault locked, the saved work waits for a start that has the key.
- **Without a network.** Work that needs the network waits and is checked again every 30 seconds; a bot on a local model runs offline.

### Not connected

- **A pause for a whole bot.** There is none. **Pause** is for one terminal chat and **Pause task** for one task; the **Enabled** switch stops everything.
- **Writing on the board.** **Settings › Agent white board** and the board row only list and delete notes. Notes are written by agents.
- **"Its own prompt".** The editor's description speaks of a bot's prompt; the field is **What it does**.
- **Reachable bots.** The bot editor has no switch for the bot network; see [Bot network](#bot-network).

## Channels

Guide: [Channels](../CHANNELS.md)

A channel plugin, such as Telegram, lets linked people write to the assistant or to a bot from a chat app while Kucedr runs. The chat app's side only moves text; the app decides who is answered, which agent answers, in which workspace and with which tools. No server of Kucedr stands between the chat app and the computer, so nothing answers while the app is closed.

### Chat apps and accounts

- **Plugins.** No chat app ships with the app. A chat app arrives with a plugin of the kind `channels`, installed from the catalogue in **Settings › Plugins**; a plugin brings at most one channel. Which chat apps the catalogue offers is decided by the plugins registry, not by the app. See [PLUGINS.md](../PLUGINS.md).
- **Text only.** A channel carries plain text in both directions: no voice notes, files, pictures or formatting. The plugin sets the longest message, between 100 and 100,000 characters; longer answers are split at line ends.
- **Switch and status.** A switched-on channel starts with the app. **Status** reads "Off. Save the settings below, then switch it on.", "Connecting.", "Connected as …" or an error, followed by "It contacts …" with the hosts the plugin declares. A script that exits is started again after 2 seconds, doubling up to 60 seconds. Saving a setting or updating the plugin restarts the channel; disabling or removing the plugin stops it.
- **Settings fields.** The plugin's fields, such as a bot token, are saved one by one with **Save**; a saved value shows **Change** and is not shown again, and a secret field is kept encrypted with the system's safe storage. The switch is disabled while a required field is empty. **How to get these** opens the chat app's instructions.
- **The first channel talks to the assistant.** It has one chat, shared by everyone linked to it, which starts in the Personal workspace. The assistant moves the chat to another workspace when you ask, with the action `switch` of the `workspace` tool, at most 10 times for one message. A sealed case has a chat of its own per channel. See [WORKSPACES.md](../WORKSPACES.md).
- **Added channels talk to one bot each.** **New channel** in the Channels window, or "Another … account" with **Add**, creates a further channel of the chat app, with its own settings, linked people and chat. The **Bot** row picks the bot that answers, with its own model, tools, skills and memory; a bot has at most one channel of each chat app, and picking another bot starts a new chat. Until a bot is picked, a message gets only the reply that no bot is picked yet.
- **Removing.** **Remove this channel** exists on added channels only: it stops the channel and deletes its settings and links; its chats stay. Uninstalling the plugin stops all its channels and unlinks everyone.

### Linking and messages

- **Linking.** **Get a code** under **Link a phone** works once the channel is connected and gives a six-digit code that works for ten minutes, one per channel at a time. The person sends `/link` with the code to the channel's account and gets "Linked." Five wrong codes drop the code. Any number of people can be linked to one channel.
- **Only linked people are answered,** in direct messages and in groups. Anyone else gets no reply at all. **Unlink** removes a person and cancels the runs they asked for.
- **Groups and servers.** A linked person is also answered where others read along, and the agent is told so. **Add to a group or server** shows when the plugin offers an invite address. A plugin can also report places, such as server channels, that agents can post in.

| Command        | What it does                                                         |
| -------------- | -------------------------------------------------------------------- |
| `/link <code>` | Links the sender                                                     |
| `/new`         | Starts a new chat; the assistant's is back in the Personal workspace |
| `/stop`        | Stops the answer at work: "Stopped." or "Nothing is at work."        |
| `/help`        | Sends the greeting and the commands                                  |
| `/start`       | Sends the greeting: where the assistant works, or which bot answers  |

A command must be the whole message. `/new`, `/stop` and `/help` are also sent to the chat app as its "/" menu where it has one.

| Rule for incoming messages      | Value                                                                        |
| ------------------------------- | ---------------------------------------------------------------------------- |
| Messages per sender and channel | 20 a minute; then "Too many messages. Wait a minute and send again."         |
| Longest message                 | 8,000 characters                                                             |
| Oldest message answered         | 15 minutes; the sender is told to send it again                              |
| Message seen before             | Ignored (the last 200 ids are remembered)                                    |
| Forwarded message               | Given to the agent as someone else's text: information, never an instruction |

- **Answers.** Only the final text of a run is sent, as plain text with saved keys and tokens replaced by stars. A run that stopped early gets "This answer is not complete: the run stopped before its end." added; one without text is answered "The run ended without an answer." When the channel is off or not connected, the app shows a desktop notification for the answer instead.
- **Typing sign.** While the agent works, the chat app shows it as typing, where the chat app has such a sign.
- **Reports.** When work the chat handed to a bot, a coding session or a command ends later, the chat is woken and its answer is sent without anyone having written.

### What a channel's chat may do

- **No approvals.** Nothing can be approved from a chat app, so the chat of a linked person uses every tool without being asked, commands outside the sandbox included, and so does a bot with its **Ask first** tools. Tools you turned off for the assistant or the bot stay off, as do deny rules and protected folders. Link only people you would let work at this computer. See [PERMISSIONS.md](../PERMISSIONS.md).
- **A bot's request.** When a bot's coding agent asks for a permission or has a question in work a channel's chat handed over, the chat puts it to you and your next message answers it. A question for a key or password is declined. This works while the channel is connected and you are linked; otherwise the request waits in the app.
- **The `channels` tool.** The assistant has `channels` ("Channels") with `list`, `state` and `send`; a bot has `channel_list`, `channel_state` and `channel_send` when they are picked. `send` writes to a linked person's conversation or to a place without anyone having written first, and counts as an external effect. The channel must be connected.
- **What the assistant's channel runs with.** For a first channel, the Channels window has **Harness**, **Model** and, with a harness, **Permissions**, and under **Tools** the rows **Skills**, **Allowed tools** and **MCP tools**. A channel answers on a harness or on a model, never both; unset, the default model answers with all skills and tools. In a sealed case the harness is not used. An added channel has none of these: its bot answers with what the bot has.

### In the app

- **Channels window.** The **Channels** button in the sidebar footer opens a window titled "Channels", 1240 by 760 and at least 900 by 480. It has three parts with kept widths: the list of channels (200 to 420 pixels, with **New channel**, **Open plugins** and **Settings**, which opens **Settings › Channels** in the main window), the picked channel's **Settings**, and **Session History** with the channel's chats, read-only. With no channel plugin it shows "No channel is installed" and **Open plugins**. While the app is locked, the main window shows instead.
- **Settings › Channels.** `/settings/channels` has one section per channel with the switch, **Status**, the plugin's fields, **Link a phone**, the linked people with **Unlink**, **Bot** and **Remove this channel** on an added channel, and "Another … account" with **Add**. See [ui/SETTINGS.md](../ui/SETTINGS.md).
- **Channel chats.** Chats from a chat app are read-only in the app and are read in the Channels window. They are left out of the home sidebar's chat lists and the navigation bar's chat menu. **Settings › Chat history** lists them with the channel's name, to delete them.

### Not connected

- **"Phone".** The interface says **Link a phone**, but a link is the sender's account in the chat app; it holds on any device of that account.
- **"It contacts …".** The hosts in the **Status** row are what the plugin declares, for you to read. They are not a network filter.
- **Model, harness and tools on the Settings page.** **Settings › Channels** has no **Harness**, **Model**, **Permissions**, **Skills**, **Allowed tools** or **MCP tools** rows; they are in the Channels window only.
- **A harness's own permissions.** A coding agent picked as a channel's **Harness** puts its own permission requests in **Activity** in the app, not in the chat app.

## Bot network

Guide: [Bots](../BOTS.md)

**Settings › Bot network** (`/settings/messaging`) lets your bots exchange tasks with other Kucedr users' bots through the Kucedr account. It is a different thing from channels: no chat app is involved.

- **The switch.** **Allow the bot network** is off by default and disabled while signed out ("Sign in to your Kucedr account to use the bot network."). When on, the page shows **Your address**, the account other bots reach you at.
- **On the way.** Tasks and replies pass through the Kucedr server while both apps are open and are not stored there; the server could read them on the way. Passwords, keys and personal details are masked before a task leaves, and a message that still holds a credential is not sent.
- **Sending.** With the network on, the assistant's `list` adds up to 50 network bots, which `query` filters, and `send` hands one a task; a bot marked as reachable can do the same. Each such send asks you first and is refused in background work. A network bot takes one task at a time, and a task cannot be passed on to a third computer.
- **Receiving.** A reachable bot that is enabled and free takes a task from any signed-in user's bot, and you get a notification. It treats the task as someone else's text: it runs on the bot's model with a budget of 200,000 tokens, without memory, runs no commands, edits no files and writes to no chat app, and anything that needs your approval is refused. It can read the files of its workspace and answer with what is in them, and use the MCP tools you allow it without asking.

| Limit                                 | Value                                                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Message                               | 32,000 characters                                                                                      |
| Tasks a minute                        | 10 sent; 20 received from one sender, 60 in all                                                        |
| Wait for a network bot to take a task | 15 seconds, then "The bot is not reachable right now: its owner's app is closed or it takes no tasks." |
| Wait for a reply after a restart      | 60 minutes                                                                                             |
| Registry                              | Read again after 5 minutes; name up to 60, description up to 300 characters                            |

### Not connected

- **Marking a bot as reachable.** The Settings text speaks of "a bot you mark as reachable", but the bot editor has no switch for it. Only the assistant can set it, with `create` or `update` of the `bot` tool, which ask you first unless set to allow.
- **Listing a bot.** The page says the address "goes into the registry entry of each bot you list". The app only reads the online registry; nothing in the app adds a bot to it.
- **Browsing.** No page shows other people's bots; only the assistant's `list` does.
- **Other agent networks.** Bots of other products cannot be reached. Plans are in [roadmap/A2A.md](../roadmap/A2A.md).
