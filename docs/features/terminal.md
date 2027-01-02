# Terminal, coding agents, and git

## Terminal

Guide: [Terminal](../TERMINAL.md)

Shells in the place of the chat, and the coding agents of bots in their own programs. Both split into panes, search their output and open the files and links printed in them. In zsh and bash each command shows how it ended, and its output can be copied or put in the chat's message.

### Terminals on the Home page

- **Terminal in the chat's place.** A terminal fills the chat page where the chat would show; it has no route of its own. It opens with `` ⌃` `` (macOS) or `` Ctrl+` ``, with **Terminal** in the `/` menu, or with the **Terminal** button on the **New Chat** row of the Home sidebar, which shows the terminal used last in the workspace. While it shows, the navigation bar names the terminal shown and holds **New Terminal**, **New Terminal on Another Shell**, **More Actions** (**Find**, **Recent Commands**, **Clear**, **Split Right**, **Split Down**, **Kill All Terminals**) and **Hide Panel**.
- **Shells that keep running.** Each terminal is a shell in the workspace folder, and each workspace has its own terminals. Hiding the panel, opening a chat or another page, or switching the workspace leaves them running; **Ask in Chat** hides the panel so the chat shows. Killing a terminal that holds more than its prompt, or whose command still runs, asks **Kill the terminal?** in a dialog of the system ("What it shows will be lost.", "Still running: …"), and killing the last one closes the panel.
- **Terminal sessions.** The name of the terminal in the navigation bar drops down **Terminal sessions**, the workspace's terminals. A row shows the name the user gave, else the running program's title, else the first line of the running command, else the shell, with the folder when it is not the workspace folder; the terminals of a split session hang below it, and both the session and each terminal have a name of their own. Click shows it, the pencil or F2 renames it (up to 64 characters), middle click or Delete kills it, dragging reorders, and a right click offers **Rename**, **Split Terminal**, **Unsplit Terminal** and **Kill Terminal**. A second window on the same workspace lists the same terminals.
- **Status marks.** A row shows a percentage when the program reports progress, a bell (**It called for you**), a green or red dot (**A command finished**, **A command failed**) for what happened since the terminal last had the focus, or a dot for **Running**.
- **Split panes.** **Split Right** and **Split Down** split a terminal any number of times. A divider drags between 10% and 90% and a double click evens it; **Maximize or Restore** shows one pane alone. **Unsplit Terminal** moves a pane out into a terminal of its own and keeps its shell. Each terminal has a bar (in a bot's terminal from two panes on) with its name at the left, which a double click or **Rename** changes on Home, and **Split Right**, **Split Down**, **Maximize Pane** or **Restore Panes**, **More Actions** and **Kill Terminal** at the right; dragging the bar onto another pane swaps them.
- **Shell choice.** A new terminal runs the user's own shell (`$SHELL`, then `/bin/zsh`, `/bin/bash`, `/bin/sh`; a login shell on macOS). **New Terminal on Another Shell** lists the other shells found: zsh, bash, fish, nu and pwsh on macOS and Linux; PowerShell, Windows PowerShell and cmd on Windows.
- **Environment.** A terminal gets the app's environment without the variables of the editor, terminal app or Claude Code session that Kucedr was started from, and with `TERM=xterm-256color` and `COLORTERM=truecolor`. On macOS it also gets the environment a login shell would have: it is read once, with a limit of 5 s; after a failure it is read again after 60 s, then at doubling intervals.

### Commands and output

- **Marked commands.** In zsh and bash the terminal knows where each prompt, command and output starts and ends, the exit code and the current folder; fish tells this by itself. The app's scripts read the user's own startup files as the shell would. A terminal keeps its last 500 commands. The marks only draw and offer; nothing is run from them.
- **Command blocks.** Over a shell's rows the terminal draws a line between commands, a dot before each (green done, red failed, hollow running, faint when the end is unknown), a tint and "exit N" on a failed one, and the duration from 1 second on. Exit codes 0, 130 (Ctrl+C) and 141 (the reader closed) do not count as failed. The command under the pointer gets **Copy Output**, **Use Again**, **Ask in Chat** and **More Actions** (also **Copy Command** and **Copy Command and Output**); **Use Again** puts the command at the prompt without running it.
- **Pinned command and jumps.** While a command's output is in view and its start is not, the command line stays pinned at the top (**Go to the command**). **Go to the end** appears when the terminal is scrolled up, and two keys go to the previous and the next command.
- **Recent Commands.** A searchable list ("Search recent commands and folders") of the commands run in this window's terminals and the folders they ran in, newest first, at most 200 of each, in the groups **Commands** and **Folders**. Picking a command puts it at the prompt, picking a folder puts `cd` and the quoted path there; the user presses Enter.
- **Find.** A find bar searches the scrollback from the newest output upwards, marks every match and steps through them, with **Match Case**, **Match Whole Word**, **Use Regular Expression**, **Previous Match** and **Next Match**. The counter reads "3 of 12", `1000+` from 1,000 matches, "No results" or "Not a pattern". F3 and Shift+F3 step too, and on macOS ⌘G and ⌘⇧G.
- **File and web links.** Names of files and folders that exist become links, resolved against the terminal's current folder; the hover text reads "⌘ + click to open" (Ctrl on Windows and Linux). A file of the workspace with a supported type opens in the Workspace editor, any other file or a folder is revealed in the file manager, and `http` and `https` addresses open in the app's browser pane. Up to 64 words of a line are checked, a name with a space needs quotes, and no file is linked over a remote connection.
- **Copy, paste and dropped files.** **Copy**, **Paste** and **Select All** work as in a terminal app. Pasting several lines into a shell that would run each line at once asks first (**Paste N lines?**), and pasted text loses its control characters. Files dropped on a pane are pasted as quoted paths. When the clipboard holds only a picture, the paste key is passed on, so a coding agent's program can take the picture itself. A program may put text on the clipboard only while its terminal has the focus, and can never read the clipboard.
- **Ask in Chat.** **Ask in Chat** on a command, or **Ask About Selection** in the context menu, puts the command (with its exit code when it is not 0) and its output (the last 20,000 characters), or the selected text, into the chat's message box and shows the chat. Nothing is sent by itself.
- **Notices.** The terminal reads a program's title, bell, notifications and progress. When the terminal is out of sight or the window is not focused, the system notifies "… finished in …" or "… failed after … with exit code …" for a command that ran 30 s or more, and "… calls for you." when a program sends a notification. A notice names the program alone, never its arguments or output.
- **Hidden keys.** Keys and tokens the app has stored show as stars in terminal output. Other secrets a program prints show as they are.
- **Text size and look.** Terminals follow the app's theme. **Larger text**, **Smaller text** and **Reset text size** set one size for all terminals: 8 to 32, default 12. Scrollback is 10,000 lines. Screen-reader mode follows the system's accessibility setting.
- **Dictation.** A **Dictate** button floats over the bottom right corner of every pane, also in a bot's terminal; with several panes it shows for the pane under the pointer. While it listens it reads **Stop**, beside "Listening 0:07" or "Recording 0:07" and an X (**Cancel dictation**). What was said is pasted where one types, followed by a space, so nothing runs by itself. It uses the speech-to-text model chosen in Settings: live when the model allows it, else recorded and then transcribed ("Transcribing…"). It ends by itself after 2.5 s of silence once something was heard, and is dropped after 10 s with nothing heard. Without a speech-to-text model the button is disabled ("Choose a speech-to-text provider and model in Settings."). See [Voice and media](../MEDIA.md).

### Keyboard shortcuts

The terminal's keys are listed under **Settings › Shortcuts** (`/settings/shortcuts`), group **Terminal**: 21 entries, fixed in code.

| Action                     | macOS        | Windows and Linux                          |
| -------------------------- | ------------ | ------------------------------------------ |
| Show or hide the terminal  | `` ⌃` ``     | `` Ctrl+` ``                               |
| New terminal               | `⌘T`         | `Ctrl+Shift+T`                             |
| Close terminal or pane     | `⌘W`         | `Ctrl+Shift+W`                             |
| Split right                | `⌘D`         | `Ctrl+Shift+E`                             |
| Split down                 | `⌘⇧D`        | `Ctrl+Shift+O`                             |
| Maximize or restore        | `⌘⇧↩`        | `Ctrl+Shift+Enter`                         |
| Go to the pane beside      | `⌘⌥` + arrow | `Ctrl+Alt` + arrow                         |
| Next terminal              | `⌘⇧]`        | `Ctrl+PageDown`                            |
| Previous terminal          | `⌘⇧[`        | `Ctrl+PageUp`                              |
| Find                       | `⌘F`         | `Ctrl+Shift+F`                             |
| Go to the previous command | `⌘↑`         | `Ctrl+↑`                                   |
| Go to the next command     | `⌘↓`         | `Ctrl+↓`                                   |
| Recent commands            | `⌃⌥R`        | `Ctrl+Alt+R`                               |
| New line in a coding agent | `⇧↩`         | `Shift+Enter`                              |
| Copy                       | `⌘C`         | `Ctrl+Shift+C`                             |
| Paste                      | `⌘V`         | `Ctrl+V` (Windows), `Ctrl+Shift+V` (Linux) |
| Clear                      | `⌘K`         | `Ctrl+Shift+K`                             |
| Larger text                | `⌘+`         | `Ctrl++`                                   |
| Smaller text               | `⌘−`         | `Ctrl+-`                                   |
| Reset text size            | `⌘0`         | `Ctrl+0`                                   |
| Dictate into the terminal  | `⌘⇧M`        | `Ctrl+Shift+M`                             |

On macOS the editing keys of a native terminal work too: `⌥⌫` deletes a word, `⌘⌫` deletes to the start of the line, `⌘←` and `⌘→` go to the line's start and end, `⌥←` and `⌥→` go a word left and right. On Windows `Ctrl+C` copies when there is a selection.

### Terminals of bots

Any bot can have terminals beside its chats. Bots themselves are described in [Bots](../BOTS.md).

- **Start terminal.** In a bot's list of chats, **Start terminal** opens a menu: **Terminal** (the user's shell in the bot's folder) and, under **Harness**, each coding agent's program installed on this computer (`claude`, `codex`, `pi`, `cline`, `opencode`), or **No coding agent is installed**. The program is the user's own installation and uses the user's own sign-in for it, not the sign-ins of **Settings › Coding**. It runs as the bot, with the bot's role, memory, notes folder and Kucedr's tools, and opening the chat again resumes the program's own session. Once no window shows it and no work goes on in it, a program nobody typed in is closed, and so is one whose bot's description, folder or tools changed since it started. A disabled bot starts no terminal.
- **Header actions.** The terminal fills the chat's place, and the page header holds **Pause** or **Resume** (when it applies), **Split Right**, **Find** and **More Actions**. A split starts a new terminal chat of the same bot and program. **Ask in Chat** is not offered here: a bot's terminal has no chat beside it.
- **When the program exits.** The pane prints "… exited with code N" and becomes the user's shell in the same folder, with **Start … again**. A shell that ended shows "Exited with code N." and **Restart**.
- **Permissions.** A terminal the user starts asks before it changes files or runs commands. One a bot opens itself runs without asking, whatever the bot is set to, and in plan it only reads. **Full access** of **Settings › Coding** does not apply to terminals. Each program is held to this through its own flags and settings; see [Coding agents](../CODING.md).
- **What the program gets.** The bot's prompt, the bot's notes folder, Kucedr's tools as an MCP server and hooks that report its turns, each through that program's own flags and config. One call of a Kucedr tool may take up to 600 s. Launch files are kept in `~/.kucedr/terminal/`.
- **Turns the app follows.** The app knows when the program starts and ends a turn, what it was asked, what it answered, which shell commands it ran (the last 2,000 characters of output) and when it waits for the user. Each ended turn is written into the chat, one line into the bot's memory when memory is on, and one line into `sessions.md` of the bot's notes. A program that prints nothing for 30 s while it should work counts as gone quiet ("Its terminal has gone quiet in the middle of its work."); work the user stopped halfway ends as stopped after 5 minutes; for Claude Code the end of a turn is held for up to 10 minutes until its transcript shows that it did not go on.
- **Messages the app types.** Work given to a terminal chat (a task, a handover, another bot's report) is typed into the program as the user would type it, one message at a time. The app waits until the program is idle: not within 30 s of the user's last key, not while a draft of the user's is in the input (after 120 s the user is told), not while the program asks something. After 4 tries the work fails with "The terminal did not take the message." A program that is not running is started without a window, at 120 × 32, and takes the message at its start.
- **Pause and resume.** One terminal chat can be paused by itself, in its header or in the bot's list of chats, while it is at work and does not wait for the user. Pausing stops the turn with Escape, keeps what waited behind it and holds through an app restart; the pane reads "Paused. It goes on where it left off when you resume it." Resuming types "Continue where you left off.", and writing in the terminal resumes it too. A whole bot cannot be paused.
- **Tools.** A bot opens such terminals itself with its tool **Open terminal** (`terminal_open`, with `agent`, one of the five programs, and `text`, or with `session` to go on in one it opened) and stops the work in one with **Stop terminal** (`terminal_stop`); a new bot has both. The assistant starts one with its `bot` tool (`send` with `harness` and `terminal: true`), reads a terminal's screen with action `read` and types text or keys into it with action `type`. Typing is refused while the user writes there, and into a terminal that waits for the user until the user has replied. See [Tools](../TOOLS.md).

### What keeps running

| Event                                         | Terminals of the panel and of bots                                                           |
| --------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Panel hidden, another page or workspace shown | Run on.                                                                                      |
| Window reloaded or closed                     | Run on. The window attaches again and the kept output is drawn again.                        |
| App quits or crashes (macOS, Linux)           | Run on in the `kucedr-agents` process and are shown again at the next start.                 |
| App quits (Windows)                           | End with the app.                                                                            |
| Computer restarts                             | Nothing runs. The panel starts each terminal anew, on its last shell and in its last folder. |

- **Agents daemon.** `kucedr-agents` is a background process that holds terminals and the turns of coding agents, so they go on when the app quits or crashes, and hands them back at the next start. It keeps the last 1,048,576 characters of each terminal's output and up to 33,554,432 characters of messages the app has not taken yet, in memory only. On macOS it keeps the computer awake while a turn works or a bot's program printed within the last 60 s. It ends when no app is connected, nothing runs and nothing is kept. Its socket and token are in `~/.kucedr/agents/`.
- **Approvals while the app is closed.** A coding agent's turn that has full access goes on without asking, except for questions that need typed input. Every other approval waits for the app.

### Limits

| What                                           | Limit                                                  |
| ---------------------------------------------- | ------------------------------------------------------ |
| Terminals open at once, bot terminals included | 32 ("Close a terminal first: at most 32 can be open.") |
| Scrollback                                     | 10,000 lines                                           |
| Output kept to draw a terminal again           | 1,048,576 characters, cut to three quarters when full  |
| Marked commands kept per terminal              | 500                                                    |
| Recent Commands                                | 200 commands and 200 folders                           |
| Find counter                                   | `1000+` from 1,000 matches                             |
| File links                                     | 64 words of a line                                     |
| Ask in Chat                                    | last 20,000 characters of the output                   |
| Name of a terminal                             | 64 characters                                          |
| Text size                                      | 8 to 32, default 12                                    |
| Notification for a finished or failed command  | only after 30 s or more                                |
| One write to a terminal                        | 1,048,576 characters                                   |
| Size of a terminal                             | 1,000 columns or rows                                  |
| Screen text the assistant can read             | the screen and the last 200 lines above it             |
| A killed shell that does not end               | forced after 3 s (not on Windows)                      |

A window can write to, resize or kill only a terminal it shows ("Terminal session is owned by another window."); a panel or bot terminal can show in several windows at once.

### Not connected

- There is no Settings page for the terminal: no default shell and no scrollback or font setting. The keys under **Settings › Shortcuts** are a list, not editable.
- Command dots, durations, block actions and **Recent Commands** need marked commands. PowerShell, cmd and nu have none, and neither has a coding agent's program.
- **Recent Commands** is not a kept history: it knows only the commands that the terminals shown in this window still hold.
- On Windows there is no `kucedr-agents` process, so no terminal outlives the app. On every system a restart of the computer ends all terminals.
- **Start terminal** picks only the program. A terminal chat has no model list, effort or **Plan** switch; those are set only when the assistant starts the terminal chat.
- OpenCode 2 tells the app nothing of its turns. A terminal the user starts runs, but one that a bot or the assistant starts is refused there ("Kucedr cannot follow OpenCode 2 yet…").

## Coding agents

Guide: [Coding agents](../CODING.md)

A chat, a bot's chat, a background task or a channel can run on a coding agent in place of a model. Five are built in: Cline, Pi, Claude, Codex and OpenCode. The interface says **Harness** in pickers and task rows and "coding agent" in **Settings › Coding**; both mean the same.

Two different things carry these five names. A harness runs the agent through its SDK or app server in a process of the app's and answers in a normal chat; this section is about it. A terminal chat runs the agent's own command-line program in a terminal as a bot; see "Terminals of bots" under Terminal above. They do not share a sign-in: a harness signs in under **Settings › Coding**, a terminal uses the user's own installation.

### The five agents

| Agent    | Runs through                                                             | Must be installed     | Signs in with                                                 | Own modes                              |
| -------- | ------------------------------------------------------------------------ | --------------------- | ------------------------------------------------------------- | -------------------------------------- |
| Cline    | its SDK (`@cline/sdk` 0.2.3), shipped with the app                       | nothing               | a Cline account, a ChatGPT subscription or Oracle Code Assist | Plan, Worktree, Retries                |
| Pi       | its SDK (`@earendil-works/pi-coding-agent` 1.11.0), shipped with the app | nothing               | a subscription account or a provider API key                  | Plan                                   |
| Claude   | the Claude Agent SDK (0.3.355) and the installed `claude` program        | `claude`              | a Claude account or an Anthropic API key                      | Plan, Goal, Ultracode, PDF attachments |
| Codex    | `codex app-server`, in Codex's own sandbox                               | `codex`               | a ChatGPT account or an OpenAI API key                        | Plan, Goal, Fast, Ultra                |
| OpenCode | its SDK (`@opencode-ai/sdk` 1.19.6) and a local `opencode serve`         | `opencode`, version 1 | OpenCode's providers, by account or API key                   | Plan                                   |

The list is fixed in code, in this order. Plugins cannot add a coding agent.

- **Claude.** It runs with a config folder of its own (`~/.kucedr/coder/claude/config`), so it shares neither the sign-in nor the settings of the user's own Claude Code. `CLAUDE.md` files up to the home folder are read as text. In **Plan** commands and edits are denied. **Ultracode** adds Claude's Workflow tool, on models that have the Extra high effort. The efforts Off and Minimal run as Low.
- **Codex.** It has a home of its own (`~/.kucedr/coder/codex/codex`, apart from `~/.codex`). A ChatGPT sign-in goes by device code ("Enter this code at … to finish signing in.", valid 900 s). `AGENTS.override.md` and `AGENTS.md` are read up to 32 KiB. Goals are `/goal <objective>`, `/goal pause`, `/goal resume` and `/goal clear`; a goal takes no pictures. **Fast** is Codex's priority service tier.
- **OpenCode.** Kucedr starts a local `opencode serve` on `127.0.0.1` (30 s to start) without the folder's own OpenCode config. Its sign-ins are those of the user's own `opencode` command, and a sign-in made here is written there. Models read `provider/model`, deprecated ones are left out, and on **Default** no effort is offered. In a folder that holds an OpenCode plugin it runs only with full access and **Plan** off ("OpenCode would run a plugin of the folder it works in without asking: …").
- **Pi.** Sign-ins are in `~/.kucedr/coder/pi/agent/auth.json`, sessions in `~/.kucedr/coder/pi/sessions`. Projects are not trusted, and Pi's extensions, prompt templates and themes are not loaded. Its commands are `/compact`, `/export [html|jsonl]`, `/fork`, `/tree` and `/share` (a GitHub gist through `gh`, after an approval).
- **Cline.** It gives up after 6 mistakes in a row unless **Retries** says otherwise. When a model tells no context size it assumes 128,000 tokens, and it shortens the conversation at 80% of the limit. With **Worktree** the chat works in a detached git worktree under `~/.kucedr/coder/cline/worktrees/`; that is refused when git ignores the folder, and the worktree goes with the session unless it holds uncommitted changes or commits on no branch.

### Settings › Coding

- **The page.** **Settings › Coding** (`/settings/coding`) lists the agents under **Agents** ("Each agent signs in with its own account. Prompts and the files it reads go to its provider as they are."). Each opens a page of its own, `/settings/coding/<agent>`.
- **An agent's page.** **Account** (**Sign in**, **Add account**, **Sign out**), **Model** ("The model this agent uses for new sessions."), **Effort** and **Full access**. A new installation has no model chosen, effort **Medium**, and full access off. Opening **Settings › Coding** or an agent's page starts each agent shown to read whether the user is signed in; in first-run setup the same row waits for **Check** ("Checking starts … to see whether you are signed in.").
- **Sign-in.** One dialog ("Sign in to …") shows what the agent asks for: progress, a browser address, a device code, a choice or a text field. A sign-in is given up after 10 minutes. Where it asks for an API key, a key already saved under **Settings › Providers** can be used instead ("Use a key saved in Settings > Providers:"); Claude takes only Anthropic's and Codex only OpenAI's.
- **Stored keys.** A key typed here is kept in `~/.kucedr/coder/credentials.json`, encrypted with the system's keychain. On Linux without a keyring it is not saved. Each agent's own files are under `~/.kucedr/coder/<agent>`.

### Where a coding agent answers

| Place           | How it is picked                                                                                                      | Notes                                                                                                                                  |
| --------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Main chat       | The model list under the prompt (**Change model**): **Harness**, then the agent with **Default** or one of its models | Not in a sealed case, an anonymous chat or a chat from a channel. The pick also becomes the start for new main chats. No mode switches |
| Bot chat        | The bot's new-chat button (+), under **Harness**, or the model list of the chat                                       | Mode switches under the prompt. The assistant starts one with its `bot` tool (`send` with `harness`)                                   |
| Background task | Row **Harness** in the task editor, then row **Permissions**                                                          | "Pick a harness, a coding agent such as Claude Code, to run this task in place of the model." See [Background tasks](../TASKS.md)      |
| Channel         | Rows **Harness** and **Permissions** in the details of a chat app's first channel, the one that reaches the assistant | A channel added beside it talks to a bot and has no such rows. Never in a sealed case. See [Channels](../CHANNELS.md)                  |
| Bot terminal    | **Start terminal** in the bot's list of chats                                                                         | The agent's own program; see Terminal above                                                                                            |

- **Who is listed.** An agent shows in a chat's list only when it is signed in, or when the chat already runs on it. A chat on an agent reads "agent · model" or "agent · Default"; **Default** is the model set in **Settings › Coding**.
- **No tool of the assistant's own.** The assistant has no tool that runs a coding agent by itself. A coding agent works through a chat, a task, a channel or a bot.
- **Several at once.** Runs on coding agents are counted apart from runs on models; see [Agent runtime](../AGENT.md).

### Models, effort and approval

- **Effort.** The levels are Off, Minimal, Low, Medium, High, Extra high and Max. A chat offers only the levels the chosen model has, never Off, and none for OpenCode on **Default**.
- **Asking first.** By default a coding agent asks before it changes files or runs commands. The request shows in the chat when the user is there; in a background run it waits under **Activity** in the top bar with **Allow** and **Deny**, and the system notifies when no window has the focus.
- **Without asking.** **Full access** on an agent's page ("This agent changes files, runs commands and uses the network without asking, outside the project folder too. Applies to new sessions."), **Auto** in a bot chat, or **Allow edits and commands** under **Permissions** of a task or a channel. **Permissions** also offers **The agent's own** and **Ask first**. Each agent keeps to it in its own way: Claude's permission mode, Codex's sandbox and approval policy, OpenCode's permission rules, tool confirmations in Pi and Cline.

### Switches under the prompt of a bot chat

| Switch                              | Tooltip                                                                        | Shown for                             |
| ----------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------- |
| **Auto**                            | Change files and run commands without asking                                   | every agent                           |
| **Plan**                            | Plan first and change nothing                                                  | every agent                           |
| **Goal**                            | Send this message as a goal: … keeps working until it is met                   | Claude, Codex                         |
| **Fast**                            | Faster answers at a higher price                                               | models that have it (Codex)           |
| **Worktree**                        | Work in a git worktree of its own for each chat, leaving the files as they are | Cline                                 |
| **Ultra**, **Ultracode** for Claude | Split big work over many agents of its own                                     | models that have it (Claude, Codex)   |
| **Retries**                         | Retries: mistakes in a row before it gives up                                  | Cline: **Default**, 1, 3, 6, 10 or 20 |

Each change is saved with the chat and applies from its next turn. **Goal** is not saved: it puts `/goal ` in front of the message being written and takes it away again. Through the `bot` tool retries can be 1 to 50.

### What a chat on a coding agent does

- **Tools.** The agent works in the chat's folder with its own tools for files, commands and the web, and gets Kucedr's other tools beside them as an MCP server. A call of a Kucedr tool runs as it does for a model: under the settings of **Settings › Chat › Tools**, shown in the chat, and asking there. Of the agent's own work only its words reach the chat; its commands and tool calls are in the session's log under **Activity**. See [Tools](../TOOLS.md).
- **Memory.** Memory goes to the agent whole on the first turn, and afterwards only its new lines. See [Memory](../MEMORY.md).
- **Slash commands.** Typing `/` lists the agent's commands in a group named after it, starting with `/clear` (**Start over with an empty context**), in place of skills and task commands. A message that starts with a command goes to the agent as it is. Claude lists what its SDK reports, Codex lists `goal`, Pi its five commands.
- **Starting over.** `/clear` or `/new` drops the agent's session ("… starts over with an empty context from your next message."). Changing the chat's agent or folder starts the agent over too, without the earlier context.
- **Skills and folders.** Kucedr's skills are linked into each agent's own skills folder. Agents are kept out of credential stores and Kucedr's own secret stores, and the folders a workspace excludes are refused to each agent, through its own rules or sandbox where it has them. See [Skills](../SKILLS.md) and [Permissions](../PERMISSIONS.md).

### Sessions and Activity

- **One process per turn.** Each turn runs in a process of its own (`Kucedr <agent>`), which the app can stop and steer. On macOS and Linux the `kucedr-agents` process holds the turn, so it can go on when the app quits or crashes; not in an AppImage build and not on Windows. While Kucedr is closed, a Kucedr tool answers "Kucedr is closed, so this tool cannot be used now."
- **Activity.** Every coding session shows under **Activity** in the top bar with its agent, model, tokens, changed files and last event. Statuses: **Running**, **Waiting for you**, **Done**, **Stopped**, **Failed**. Controls: **Details**, **Stop** (while it works or waits), **Stop all**, **Delete** (otherwise), **Allow** and **Deny** on a request. After a restart, a session that was running or waiting shows as **Stopped**.
- **Details.** The dialog shows the session's folder, its changed files and the full log: each instruction ("Instruction"), each answer under the agent's name, each command with its output ("$"), and one line per tool call and approval ("running", "done", "failed", "allowed", "denied", "cancelled"). While the session works, "Write a correction or the next instruction" with **Send** steers it.
- **Usage.** The line reads "N tokens, billed externally", or "N tokens, about $X by its own estimate, billed externally" when the agent gives a cost. Tokens are input plus output. The agent's provider bills them, not Kucedr.
- **What is kept.** Session records are under `~/.kucedr/coder/workspaces/` and the list of sessions in `~/.kucedr/coder/sessions/activity.json`, sealed like chats (see [Privacy and security](../PRIVACY.md)). The list keeps the last 12,000 characters of text and 50 events per session. A session's folder may not be the root, the home folder or a folder above it.

### Not connected

- **Effort** on an agent's page offers all seven levels for every agent, also Off; the agent then runs at the nearest level its model has.
- **Ask before acting** under **Approvals** is an explanation, not a switch. The switch is **Full access** on each agent's page.
- A main chat on a coding agent has no **Auto**, **Plan**, **Goal**, **Fast**, **Worktree**, **Ultra** or **Retries** switch. It runs with the agent's settings from **Settings › Coding**.
- OpenCode 2 is refused as a harness ("Kucedr needs OpenCode 1, and OpenCode … is installed…").

## Git

Guide: [Coding agents](../CODING.md)

A branch button under the prompt shows the branch of the folder a chat works in, and its popover switches or creates branches, opens worktrees, adds, commits, fetches, pulls and pushes.

- **Branch button.** It sits under the prompt of main chats and bot chats, in the main window and the bots window, beside the folder button. It shows the branch name (or the short commit id, or **No branch**), `● n` changed files, `↑ n` commits to push and `↓ n` to pull. It is hidden when the folder is not in a git repository, or the repository spans the home folder or Kucedr's own data. The folder is the chat's worktree when it has one, else the bot's folder, the task's files or the workspace's files.
- **Popover.** Repository name, branch and what it follows, the last commit with its age, the pull request line, the changed files (or **No changes**), the commits to push and to pull, then the list of branches and worktrees with **Find a branch**. The state is read when the chat shows, when the window gets the focus, when the popover opens and after each action, but not while a turn runs with the popover closed.
- **Switch to a branch.** **Switch to a branch** switches the chat's folder, for every chat that works in it; uncommitted changes come along. Branches are listed last used first, then those only a remote has, without those checked out in a worktree. It is refused while a chat, bot, task or a terminal at work is in that checkout ("A chat, bot or task is working in this folder…"), when git would overwrite uncommitted changes, and in a repository with filters of its own, such as git-crypt, which the app does not run.
- **New branch.** **New branch…** creates a branch from the current commit and switches to it (**Create branch "…" and switch**). A name git does not accept, or one that is taken, is refused ("There is already a branch with this name."). The repository needs at least one commit.
- **Worktree in a new chat.** **Open a worktree in a new chat** and **New worktree in a new chat…** open a new chat that works in a worktree of the branch and leave the current folder as it is; uncommitted changes stay behind. A worktree that exists is used again; a new one is made in `<repository>-worktrees/<branch>`, next to the main checkout. The new chat works in the same sub-folder as the old one, and a bot's chat stays with its bot. Deleting the chat leaves the worktree and its branch.
- **Where a worktree is refused.** In a repository without commits, when the workspace excludes a folder of that repository ("…a worktree would show it again…"), when the folder is reached through a link that commands could have made, and when it would be the home folder or one above it, hold Kucedr's own data or overlap another workspace. The folder rules themselves are in [Permissions](../PERMISSIONS.md).
- **Add and commit.** A checkbox per changed file stages or unstages it (half-checked when partly staged), and **Add all** stages every change. **Commit** needs a staged file and a text in **Commit message**, and shows the number of staged files. The repository's hooks do not run, so checks before a commit are skipped.
- **Fetch, pull and push.** **Pull**, **Push** and the refresh icon (**Fetch**) show when the branch has a remote and the workspace may go online. A push is never forced and goes to the branch's own name, which the branch follows afterwards. A pull fetches and only fast-forwards; it is refused while something works in the checkout and when both sides have new commits ("…Merge or rebase them in a terminal, or ask in the chat."). All three use the user's own git sign-in over HTTPS or SSH; git cannot ask for a password here.
- **Pull request line.** When the branch has a pull request on GitHub, the popover shows `#<number> <title>`, its state (**Open**, **Draft**, **Merged**, **Closed**) and "checks passed", "checks failed" or "checks running"; a click opens it in the system's browser. It comes from the user's own `gh` program each time the popover opens. Nothing shows without `gh`, a sign-in or a pull request.
- **What the app's git never runs.** The repository may be one an agent made or changed, so the app's own git calls run none of what the repository names: no hooks, no file monitor, no filters, no submodule steps, no upkeep in the background, and no network unless the action is a fetch, pull or push. Refused, to be done in a terminal: switching, adding, pulling and new worktrees in a repository with filters of its own; committing, fetching, pulling and pushing where the repository's settings name a program (such as `core.sshCommand`, a credential helper or `gpg.program`); and pushing with Git LFS.
- **Commands of a chat in a worktree.** Sandboxed commands of such a chat can write the git folder the worktree shares with its repository, so they can commit; its hooks and settings stay closed.

### Limits

| What                                        | Limit                     |
| ------------------------------------------- | ------------------------- |
| Changed files listed                        | 100, then "and N more"    |
| Commits listed to push, and to pull         | 50 each                   |
| Branches listed                             | 50, then "and N more"     |
| Worktrees remembered for chats not sent yet | 50                        |
| A git call                                  | 10 s, output up to 32 MiB |
| Add, unstage, commit                        | 60 s                      |
| Switch, new worktree, fetch, pull, push     | 300 s                     |
| Pull request lookup                         | 15 s                      |

### Not connected

- The popover has no merge, rebase, stash, discard or diff, and no force push. A pull request can be read, not created or merged. Where the app refuses, the message ends with "Do this in a terminal."
- On a task's session page the branch button shows details only: no actions and no list of branches.
- The app never removes a worktree it made from the branch button.
- In a sealed case there is no fetch, pull or push ("This workspace does not go online, so it cannot pull or push."). Privacy Mode would block them too, but it is switched off in code.
- **Worktree** under the prompt of a Cline chat is another thing: a detached worktree in Kucedr's data that goes with the session; see Coding agents above.
