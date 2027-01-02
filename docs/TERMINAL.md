# Terminal

Kucedr has a terminal that runs on real operating-system pseudoterminals. A user meets it in two
places: as their own shells, which fill the Home page in the place of the chat, and as the terminal
chats of bots, where a coding agent's own command-line program (Claude Code, Codex, OpenCode, Pi or
Cline) or the user's shell runs as a chat of the bot. One set of components draws both. This page says
first what the user gets, then how it works: the pseudoterminals, the data flow and IPC, shell
integration, what a bot's terminal tells the app, the agents daemon and the builds.

A coding agent that answers in a normal chat in place of a model runs in no terminal: see
[Coding agents](CODING.md). Bots are described in [Bots](BOTS.md).

## In the window

### Where terminals show

| Place                                                                       | What runs there                                                                             | How to open it                                                                                                                                                                    |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home page, in the place of the chat                                         | The user's shells: one drawer for each workspace, each shell in the folder of the workspace | `` ⌃` `` (`` Ctrl+` `` on Windows and Linux), **Terminal** in the `/` menu of the prompt, or the **Terminal** button on the **New Chat** row of the sidebar |
| The Terminal window | The same shells, of the workspace picked in it; without **Ask in Chat** | **Terminal** in the menu of the tray icon |
| A terminal chat of a bot, on `/bots/<bot>/<session>` and in the Bots window | A coding agent's own program as the bot, or the user's shell in the bot's folder            | **Start terminal** in the bot's list of chats: **Terminal** for the shell, or a program under **Harness**                                                                         |

The **Terminal** button shows the terminal used last in the workspace, or starts a first one. While the
drawer shows, the navigation bar names the terminal shown, which drops down the list of terminals, and holds **New Terminal**, **New
Terminal on Another Shell**, **More Actions** (**Find**, **Recent Commands**, **Clear**, **Split
Right**, **Split Down**, **Kill All Terminals**) and **Hide Panel**. Going to a chat or another page
hides the drawer, and so does anything that asks for the chat, such as **Ask in Chat**. Settings opens
over it and leaves it as it is. Terminals that are not shown keep running. Killing a terminal asks
first, in a dialog of the system ("Kill the terminal?", with "Still running: …" or "What it shows will be lost."),
when a command runs in it or it holds more than its prompt; killing the last one
closes the drawer. A pane of the drawer closes when its shell exits; one that failed within its first
two seconds stays, with "Exited with code N." and **Restart**, to tell why.

**Start terminal** lists the programs installed on this computer ("No coding agent is installed" when
there is none). The program is the user's own installation and uses the sign-in it has in any other
terminal. A terminal chat has no message box: the user writes in the terminal. Its header holds
**Pause** or **Resume**, **Split Right**, **Find** and **More Actions**.

- **Pause** shows while the chat is at work and does not wait for the user. It stops the turn as the
  user would, with Escape, and keeps what waited behind it. **Resume**, or writing in the terminal,
  lets it go on ("Paused. It goes on where it left off when you resume it."). A pause holds through a
  restart of the app. Single terminal chats and tasks pause, never a whole bot.
- When the program exits by itself, the pane prints `[<program> exited with code N]` and goes on as
  the user's shell in the same folder ("… exited, this is your shell"). **Start … again** brings the
  program back.
- A disabled bot starts no terminal.

### Terminal sessions in the navigation bar

The name of the terminal shown, at the left of the navigation bar, opens **Terminal sessions**. It lists the
terminals of the workspace's drawer. The terminal chats of bots are not in it: they are listed with
the chats of their bot.

- **Sessions and terminals.** A terminal and its panes are a session. Each session has a name of its own, and so
  has each terminal of a split one; the navigation bar reads **session / terminal** then. The pencil beside
  it renames the session.
- **Row.** The name the user gave, else the title of the program that runs, else the first line of the
  running command, else the shell. The folder's name follows when it is not the workspace's, or the
  host over a remote connection. The terminals of a split session hang
  below it with `├ └`.
- **Actions.** A click shows the terminal and closes the list. The pencil that
  shows under the pointer, or F2, renames it (64 characters at most; an empty name gives back what runs), a
  middle click or Delete kills it, and a drag onto another row moves it there. A right click offers
  **Rename**, **Split Terminal**, **Unsplit Terminal** (on a split one) and **Kill Terminal**.
- **Status.** A percentage while the program reports progress, a bell ("It called for you"), a green
  or red dot for what happened since the terminal last had the focus ("A command finished", "A command
  failed"), or a dot for "Running".

A second window on the same workspace lists the same terminals and can show them too.

### The Terminal window

**Terminal** in the tray menu opens the terminals in a window of their own. Another click on the item brings the open
window up. Closing it leaves the shells running; killing the last one closes it.

- **Workspace.** The switcher at the left of its navigation bar picks the workspace whose terminals it shows. It is
  the window's own: the main window stays on its workspace, and the terminal window opens again on the one it had.
- **Every desktop.** Off at first. The pin in its navigation bar (**Show on every desktop**), or **Terminal window on
  every desktop** in **Settings › General**, in the native **Settings** menu and under **Settings** in the tray menu, keeps the window above the others and shows it on every desktop you
  move to. The window is made anew when this changes, its shells running on. Windows cannot show a window on all its
  desktops, so there it only stays above the others.

### Split panes

A terminal splits any number of times: **Split Right** (⌘D, Ctrl+Shift+E) and **Split Down** (⌘⇧D,
Ctrl+Shift+O). A new pane takes half of the pane it was split from. The line between two panes drags
to give one between 10% and 90% of their space, and a double click on it evens them. **Maximize or
Restore** (⌘⇧↩, Ctrl+Shift+Enter) shows one pane alone while the others run on, ⌘⌥ with an arrow
(Ctrl+Alt with an arrow) goes to the pane beside, and **Close** (⌘W, Ctrl+Shift+W) ends a pane.

- **Bar.** Every terminal of the drawer has a bar: its name at the left, which a double click renames, and at
  the right **Rename**, **Split Right**, **Split Down**, **Maximize Pane** or **Restore Panes** (with several panes), **More
  Actions** and **Kill Terminal**. A bar dragged onto another pane swaps the two.
- **In the drawer** a new pane is a shell in the folder and on the shell of the pane it was split
  from. **Unsplit Terminal** moves a pane out into a terminal of its own and keeps its shell.
- **In a bot's terminal** a split starts a new terminal chat of the same bot on the same program.
  Each of several panes has the same bar, without renaming. Closing a pane ends its
  program, after a question while that is at work. The chat's own pane cannot be closed. The layout is
  kept and laid out again when the chat is shown again, without the panes whose chats are gone.

### Shells and marked commands

A new terminal runs the user's own shell. **New Terminal on Another Shell** lists the shells found on
the computer, the user's own first. There is no setting for a default shell.

| System       | The user's own shell                                                                 | Others offered                                                                                              |
| ------------ | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| macOS, Linux | `$SHELL`, else `/bin/zsh`, `/bin/bash`, `/bin/sh`; a login shell (`-l`) on macOS     | `zsh`, `bash`, `fish`, `nu` and `pwsh` found in `/opt/homebrew/bin`, `/usr/local/bin`, `/usr/bin` or `/bin` |
| Windows      | PowerShell 7 (`pwsh.exe`), else Windows PowerShell, else `%ComSpec%`, else `cmd.exe` | The rest of that list                                                                                       |

In a shell with marked commands the terminal knows where each prompt, command and output starts and
ends, how the command ended and which folder the shell is in. Commands with their marks, **Recent
Commands** and the folder of file links build on that.

| Shell                                        | Marked commands                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------- |
| zsh, bash (bash 3.2 of macOS too)            | Yes, through the app's own scripts; see [Shell integration](#shell-integration) |
| fish                                         | fish prints the marks itself                                                    |
| Any other, PowerShell and Command Prompt too | The app adds none. The shell works, and its commands show without marks         |

A coding agent's program has no such marks, until it exits and leaves its pane to the user's shell.

### Commands and Recent Commands

Over the rows of a shell with marked commands the terminal draws a line between commands and a dot
before each: green when it ended well, red when it failed, hollow while it runs, faint when its end is
not known. A failed command is tinted and shows `exit N`; one that took a second or more shows how
long. Exit codes 130 (stopped with Ctrl+C) and 141 (its reader had read enough) do not count as
failed. A full-screen program has none of this.

- **Under the pointer** a command shows **Copy Output**, **Use Again**, **Ask in Chat** and **More
  Actions**. The dot, or **More Actions**, opens **Copy Command**, **Copy Output**, **Copy Command and
  Output**, **Use Again** and **Ask in Chat**.
- **Use Again** puts the command at the prompt and runs nothing. It is off while a command runs.
- **Ask in Chat** puts the command, its exit code when not 0 and the last 20,000 characters of its
  output in the chat's message box, for the user to send. **Ask About Selection** in the context menu
  does the same with the selected text. A bot's terminal offers neither, as it has no chat beside it.
- **Moving.** ⌘↑ and ⌘↓ (Ctrl+↑, Ctrl+↓) go to the command before and after. While the output of a
  command is in view and its start is not, the command stays at the top ("Go to the command"). A
  round **Go to the end** button shows when the terminal is scrolled up.
- **Recent Commands** (⌃⌥R, Ctrl+Alt+R; also in **More Actions** and the context menu) is a list to
  search ("Search recent commands and folders") of the commands run in this window's terminals and
  the folders they ran in, newest first, each once: 200 commands and 200 folders at most. A command
  picked is put at the prompt; a folder as `cd <folder>`. Nothing runs until the user presses Enter.
  It is no kept history: it knows only the commands a terminal of the window still holds, 500 for each
  terminal.

### Find

**Find** (⌘F, Ctrl+Shift+F) opens a bar over the terminal that searches all it holds, 10,000 lines of
scrollback, and marks every match, also beside the scrollbar. The search starts at the newest output:
Enter goes to the match above, Shift+Enter to the one below; F3 and Shift+F3, and ⌘G and ⌘⇧G on
macOS, step too. The bar has **Match Case**, **Match Whole Word**, **Use Regular Expression**,
**Previous Match** and **Next Match**, and a counter ("3 of 12", "No results", "Not a pattern") that
reads `1000+` from 1,000 matches. A one-line selection becomes the query when the bar opens.

### Links

- **Web addresses** open in the app's browser on a click ([Browser](BROWSER.md)).
- **Files and folders** named in a line become links when the pointer comes to the line ("⌘ + click to
  open", Ctrl elsewhere). Up to 64 words of the line are looked up from the folder the shell is in; `~`
  stands for the home folder, and a `:line:column` after a name is left out. With the key held, a file
  of the workspace opens on the Workspace page when the app can show its type; any other file, and
  every folder, is shown in the file manager.
- A name with a space in it gets a link only where the output quotes it. Over a remote connection, and
  for a Windows network share, nothing is looked up.

### Copy, paste and dropped files

**Copy** is ⌘C (Ctrl+Shift+C; on Windows Ctrl+C copies too while text is selected), **Paste** is ⌘V
(Ctrl+V on Windows, Ctrl+Shift+V on Linux). With no text selected, **Copy** takes the command last
gone to with what it printed.

- Pasted text loses its control characters. A shell that would run each pasted line at once gets one
  line without its line end, and several lines only after "Paste N lines?" ("This shell runs each line
  as soon as it is pasted."). A coding agent, and a program that takes pastes as pastes, gets the text
  as it is.
- With only a picture on the clipboard, a coding agent is sent its own paste key, so it reads the
  picture itself.
- Files dropped on a pane are pasted as quoted paths.
- A program may put text on the clipboard while its terminal has the focus. No program reads the
  clipboard.

### Dictation

A **Dictate** button floats over the bottom right corner of each pane, a bot's too; ⌘⇧M (Ctrl+Shift+M)
does the same for the pane that has the keyboard. While it listens the button reads **Stop**, with the
time beside it ("Listening 0:07", or "Recording 0:07" when the model takes a recording) and an X
("Cancel dictation"). **Stop** writes what was said where one types, as a paste with a space after it,
so nothing runs by it.

- It uses the speech-to-text model chosen in Settings: live where the model allows it, else recorded
  and then written ("Transcribing…"). Without such a model the button is off ("Choose a speech-to-text
  provider and model in Settings."). See [Media](MEDIA.md).
- It ends by itself after 2.5 seconds of silence once something was heard, and is dropped after 10
  seconds with nothing heard.
- With several panes the button shows only for the pane under the pointer, or while it listens, writes
  or has an error to tell.

### Marks and notices

The terminal reads what programs tell it beside their output: their title, the bell, notices (OSC 9,
OSC 777), progress in percent (OSC 9;4) and text to copy (OSC 52). A mark in the list's row, or in
the bar of a bot's pane, is set only while the terminal does not have the focus. A system notification
follows only when the terminal is out of sight or the window is not in front, and for a command that
ended only when it took 30 seconds or more: "… finished in …", "… failed after … with exit code …",
"… calls for you." A notice names the program alone, never what it was given or what it printed. For a
bot's program the notice is left to the main process, which reads what the program tells. The terminal
also answers a program that asks which terminal it is, and tells one that asked for it when the app's
theme turns light or dark.

### Keys and text size

**Settings › Shortcuts** lists the terminal's keys under **Terminal**; they are fixed.
[Desktop](ui/DESKTOP.md) has the whole table. While a terminal has the focus its keys come before the
app's: on macOS the three that both use (⌘F, ⌘D, ⌘⇧D), elsewhere all of them, as Ctrl with a letter
belongs to the program in the terminal. Shift+Enter is a new line in a coding agent. On macOS ⌥⌫ and
⌘⌫ delete the word and the line before the cursor, ⌘← and ⌘→ go to the start and end of the line, and
⌥← and ⌥→ move by word, as in other Mac terminals.

Terminals follow the app's theme. **Larger text**, **Smaller text** and **Reset text size** (⌘+, ⌘−,
⌘0; Ctrl++, Ctrl+-, Ctrl+0) set one size for all terminals, from 8 to 32, 12 at first.

### What survives

| What happens                                                      | A shell, of the drawer or of a bot's terminal chat                                                        | A bot chat's program                                                                                                              |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| The drawer is hidden, or another chat, page or workspace is shown | Runs on                                                                                                   | Runs on once the user wrote in it, or while it has work; otherwise it is closed, and opening the chat resumes the agent's session |
| The window reloads or closes                                      | Runs on; the next window that opens it draws its kept output again                                        | As in the row above; one that runs on is drawn again the same way                                                                 |
| Kucedr quits, macOS and Linux                                     | Runs on in the [agents daemon](#agents-daemon)                                                            | Runs on there; **Quit anyway** ends one that is at work                                                                           |
| Kucedr quits, Windows                                             | Ends                                                                                                      | Ends                                                                                                                              |
| The computer restarts                                             | Ends. The drawer lists its terminals again and starts each anew, on its shell and in the folder it was in | Ends. Opening the chat resumes the agent's session                                                                                |
| The workspace is deleted                                          | Ends                                                                                                      | Ends                                                                                                                              |

- **Quitting does not end these shells on macOS and Linux.** They, and what runs in them, go on
  in the background until the terminal is killed, the shell exits or the computer restarts.
- The shell that takes over from a bot's exited program belongs to its pane: it ends when the window
  stops showing the chat, reloads or closes, and when the app quits.
- Of what a terminal printed, at most the last MiB is kept and drawn again, each part at the size it
  was printed at. Commands drawn again show without their start time and duration.
- A terminal the window has not shown since a reload keeps, in the list, the name it had before.
- A bot's shell and program end too when its chat or the bot is deleted. The coding agent keeps such a
  chat among its own sessions as well, in the data of the user's own Claude Code, Codex, OpenCode, Pi
  or Cline. That copy stays when the chat, the bot or the workspace is deleted in Kucedr.
- When the app quits while bots or the assistant work, a dialog offers **Keep running in the
  background**, **Quit anyway** and **Cancel**; see [Desktop](ui/DESKTOP.md).

The layout is kept in `localStorage`, which all windows of the app share; `terminal-drawer`,
`terminal-last` and `terminal-panes` are kept apart for each workspace:

| Key                  | What it holds                                                                     |
| -------------------- | --------------------------------------------------------------------------------- |
| `terminal-open`      | Which workspaces show their drawer                                                |
| `terminal-drawer`    | The terminals of a drawer, the one shown, their panes and the names the user gave |
| `terminal-last`      | For each pane its last name, folder and shell, and whether a command was at work  |
| `terminal-panes`     | The panes of bots' terminals                                                      |
| `terminal-font-size` | The text size, one for all workspaces                                             |

A terminal is the user's own shell: what is typed there runs with the user's rights, and the approvals,
folder rules and sandbox that hold the assistant do not apply to it ([Permissions](PERMISSIONS.md)).
A coding agent's program in a terminal is held by that program's own permission mode; see
[Permissions in a bot's terminal](#permissions-in-a-bots-terminal).

## Data flow

```text
Window input    -> terminalAPI -> validated Electron IPC -> PtyManager -> node-pty
node-pty output -> PtyManager -> Electron IPC to the windows that show it -> terminalAPI event
Window resize   -> terminalAPI -> validated Electron IPC -> PtyManager -> node-pty resize
```

`node-pty` runs only in the Electron main process and in the [agents daemon](#agents-daemon), and is
loaded with the first terminal, not at start-up. A terminal created with a `session` runs in the
daemon where there is one, and `PtyManager` (`src/main/terminal/manager.ts`) talks to it as to
`node-pty`. Any other terminal, and every terminal on Windows, runs in main.

A `session` is the terminal's own id, by which every window knows it: the pane's id for a shell of the
drawer, the chat's id for a bot's terminal chat. A bot's program is started by a window at the
window's size, or by main with no window at 120 columns and 32 rows.

- **Viewers.** A window that creates a session's terminal while it runs becomes one more viewer and
  gets the output so far to replay: at most the last MiB, cut at a line or an escape sequence, after
  the DEC private modes that the lost output left set. The replay notes the size each part was printed
  at (`printedAt` in `src/shared/terminal.ts`), and `replay.ts` draws each part at its size before it
  takes the window's.
- **Detach.** A window that stops showing the terminal detaches and is no viewer any more; a create
  shows it there again. A create while main is closing the program waits for its exit and starts it
  anew, and main's close of a program that is still starting ends it once it has started.
- **Without a session** a terminal belongs to the window that created it and ends when that window
  closes, reloads or crashes. The shell that takes over from a bot's exited program is one.
- **Output** is sent in batches: every 16 ms, every 32 ms while it keeps coming, or at once from 64
  KiB. On the way, each key or token that Kucedr stores is replaced by stars of the same length. That
  covers the values the app itself holds, not other secrets a program prints.
- **Ending** a program sends a forced kill after 3 seconds when it has not gone, except on Windows.

Main itself also reads and types into a bot chat's terminal; see
[What a bot's terminal tells](#what-a-bots-terminal-tells).

## IPC

The preload exposes a narrow typed API, `window.terminalAPI` (`src/preload/terminal.ts`), and never
`ipcRenderer`, `require`, `fs`, `child_process` or `node-pty`. Callers cannot choose an executable: a
window can only name one of the shells found on the computer, or one of the five programs `claude`,
`codex`, `pi`, `cline` and `opencode`.

| Call               | Channel                          | What it does                                                                                                                                                        |
| ------------------ | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `create`           | `terminal:create`                | Starts a terminal, or shows a session's running one in this window too. Answers with the shell, folder, size and host, the replay, and whether a screen reader runs |
| `write`            | `terminal:write`                 | Types into a terminal this window shows                                                                                                                             |
| `resize`           | `terminal:resize`                | Gives it this window's size                                                                                                                                         |
| `kill`             | `terminal:kill`                  | Ends the program, in every window                                                                                                                                   |
| `detach`           | `terminal:detach`                | This window stops showing a session's terminal, which runs on                                                                                                       |
| `programs`         | `terminal:programs`              | The coding agents' programs installed on this computer                                                                                                              |
| `shells`           | `terminal:shells`                | The names of the shells installed, the user's own first                                                                                                             |
| `locate`           | `terminal:locate`                | Which of up to 64 paths, taken from a folder, exist                                                                                                                 |
| `reveal`           | `terminal:reveal`                | Shows a file or folder in the file manager                                                                                                                          |
| `focus`            | `terminal:focus`                 | Tells main whether a terminal of the window has the focus, for the keys                                                                                             |
| `onData`, `onExit` | `terminal:data`, `terminal:exit` | Output and the exit of the terminals this window shows                                                                                                              |

`src/main/ipc/terminal.ts` checks every call (`focus` goes to `src/main/shortcuts.ts`, which only uses
it to decide whose keys come first):

- Only the main frame of a window of the app may call. App views, unknown renderers and subframes are
  refused.
- A window writes to and resizes only a terminal it shows ("Terminal session is owned by another
  window."). It ends one it shows, or one that no window shows, as it lists those it has not shown
  since its start.
- An id is 8 to 128 letters, digits, `_` or `-`. A size is 1 to 1000 columns and rows, a folder an
  absolute path of at most 4096 characters, and a write at most 1 MiB (the window sends longer input
  in parts). A shell is a name of at most 32 characters; one that is not among those found starts the
  user's own shell.
- At most 32 terminals are open at once in the whole app, bots' included: "Close a terminal first: at
  most 32 can be open."

## Environment

macOS sessions merge the Finder/Dock environment with the user's login-shell environment
(`src/main/terminal/login.ts`), then set only terminal-specific variables (`TERM`, `COLORTERM` and
`TERM_PROGRAM`). The login shell gets five seconds to answer and is waited for once
(`EnvironmentManager`): one that does not answer is asked again by itself a minute later, then after
twice as long each time, and until it answers terminals, coding agents and local MCP servers start at
once with the Finder/Dock environment alone.

Taken out of every terminal's environment (`environment.ts`, `internal.ts`): the variables of the
program Kucedr was started from, such as an editor's terminal or a Claude Code session, those of other
terminal programs such as Kitty, Ghostty, WezTerm, iTerm and tmux, and those of Electron, Node and the
app itself.

A coding agent's program is looked for on `PATH` and then in the folders installers use:
`~/.local/bin`, `~/.claude/local`, `/opt/homebrew/bin`, `/usr/local/bin`, `~/.bun/bin`, `~/.volta/bin`,
`~/.npm-global/bin` and the Node versions of nvm, newest first. Its folder is put first on its `PATH`,
except on Windows.

## Shell integration

zsh and bash start through the app's own scripts in `resources/terminal`
(`src/main/terminal/integrate.ts`): zsh with `ZDOTDIR`, bash with `--init-file`. The scripts read the
user's startup files as the shell would, then add hooks that print the marks terminals agree on: OSC 133
around each prompt, command (with its text) and output (with the exit code), and OSC 7 with the folder.
In bash the marks stand in the prompt, and the start of a command is told from `PS0`, before bash 4.4 from
a `DEBUG` trap made of expansions alone, so `$?`, `$_` and `PIPESTATUS` stay the user's. A shell started
from there prints no marks, even where `PS1` is exported. Where the prompt command reads other shells'
history in, a line bash cannot read gets no mark, as the newest line can be another shell's.
fish prints them by itself. Any other shell, PowerShell too, starts as it is and shows its commands
without marks. A shell whose scripts cannot be read starts as it is too.

`track.ts` in the window reads the marks. Any program can print them, so they only draw and offer:
nothing is run because of them. A command put back at the prompt goes in as a paste does, without control
characters, and `paste.ts` asks before several lines go to a shell that would run each of them at once.
On Windows a folder that names a network share is left out, as looking it up signs in to the share.

## What a bot's terminal tells

The program in a bot chat's terminal is a coding agent's own, unless the user started their shell there:
that one tells the bot and the main agent nothing, and takes no messages. The program starts as the bot:
with the bot's prompt, memory and notes folder, the app's tools for the bot, and the agent's own session
of the chat to resume. It tells the app what it does through its hooks, a plugin, or its session file
(`src/main/terminal/listen.ts`):

| Program     | Turns and commands                                               | Waits for the user                                 | The app's bot tools |
| ----------- | ---------------------------------------------------------------- | -------------------------------------------------- | ------------------- |
| Claude Code | Hooks                                                            | Hooks                                              | MCP server          |
| Codex       | `notify` and its session file, since its own hooks need trusting | The terminal's OSC 9 message                       | MCP server          |
| OpenCode    | Plugin                                                           | Plugin                                             | MCP server          |
| Pi          | Extension                                                        | Extension                                          | Extension           |
| Cline       | Plugin                                                           | Plugin, and "Cline is asking a question" on screen | Plugin              |

Each launch has an id and a token of its own, under which its hooks post to a server on this computer
only and its calls of the app's tools are answered. A call of the app's tools may take up to ten
minutes. What a launch writes is under `terminal/` in the app's data folder: files only the user can
read, removed when the program ends, and the app's extension or plugin for Pi, OpenCode and Cline.

- **A turn** that starts marks the chat as working, whoever started it; its end settles the work the
  chat was handed and counts as the bot's work for other bots' triggers. Each ended turn gets a line in
  the notes every session of the bot shares; one that ended without an error is also kept in the chat
  and, when the bot's memory is on, gets a line there ([Memory](MEMORY.md)).
- **A command** that ends is told with its text, its exit code and the last 2,000 characters of its
  output, and starts the tasks of other bots that wait for it ([Background tasks](TASKS.md)).
- **The program's exit** ends what was still open: work it was handed fails when no reply came.

Main types a message into the program once it is idle: the text as one paste (bracketed where the
program takes that, else on one line), then Enter once the program shows it. A message or a task goes in
as the agent, the bot or the user wrote it, with no line of the app's in front; what comes back from work
the bot handed on, and what set a task off, are told in the app's words. A text the program could read as
a command, an option, a file or a subcommand has a blank in front that shows nothing
(`src/main/terminal/handed.ts`), when it starts the program too.
Main never types behind what the user has started to write, nor within 30 seconds of their last key:
after two minutes they are told that "A message waits until what is written in its terminal is sent, or
cleared with Ctrl+U." A question or permission the program shows is the user's to answer: a program that
shows nothing of the pasted text has one up, so no Enter follows and the user is told that it waits. An
answer they began and left halfway shows as waiting again after 30 quiet seconds. A program that shows
the message and does not take it gets Enter once more, then the message again; after four tries the
work fails with "The terminal did not take the message." A message the program has not taken yet is
given again after a restart of the app, and a result or a question once more to the chat's next program
when this one closes before it has taken it.

Work the app gave a chat ends with the turn that took it, as failed when that turn failed or its program
exited first. When the user stops that turn, or the program goes quiet for 30 seconds in the middle of
it, the chat shows as waiting for the user, and what they write next goes on with the work; five minutes
after a stop with nothing written, it ends as stopped. Claude Code tells of a stop from version 2.1.335
on. Codex can end a turn while a question of its is still open: the work goes on with the user's answer,
or ends after the same five minutes with what Codex said last. Claude Code tells the end of a turn before a
goal or a stop hook sends it on, so its turn counts as over once its session file says that all such hooks
have run and none sent it on. Where the file does not say, it is over once the program has printed nothing
for three seconds, or after ten minutes (`hold` in `engines/terminal.ts`, `src/main/terminal/continued.ts`).

A program runs on without a window once the user has written something of their own in it. Any other is
closed as soon as no window shows it and nothing is left to do in it, so that chats opened only to read
leave nothing running; opening the chat again resumes the agent's session. One that was idle when the
app takes it on again after a restart may have been written in before, so it runs on too. A program takes
the bot's description, tools and folder, and the chat's model, effort and permissions, only when it
starts. So once the bot's description, tools or folder change, an idle program is closed the same way
even when it was written in, unless a text waits there to be sent or it left something running. After a
restart the app knows of neither, so there such a program is closed all the same. A tool taken from the
bot is refused at once in a program that runs on. All of a bot's programs are closed when the bot is
switched off, when it moves to another workspace and when its workspace is sealed or unsealed, and the
files a launch wrote are removed at the next start when its program ended unheard (`leftover.ts`).

The main agent can read what a coding agent's terminal shows (`PtyManager.screen`, drawn with 200 lines
of what scrolled away) and type there for what only a keyboard can do (`bot` action `type`). A text is
sent or dropped before any other key, and nothing is typed while the user is writing there. The user is
asked before a command of the program (text that starts with `!` or `/`), a key that picks something,
and anything typed while the terminal waits for them.

## Permissions in a bot's terminal

A terminal chat the user starts asks first. One a bot opens itself does not ask; see
[Terminals a bot opens](#terminals-a-bot-opens). The main agent can start one either way, or to plan
only ([Bots](BOTS.md)). How each program is held (`src/main/terminal/bot.ts`):

| Program     | Plan only                                      | Ask first                                      | Without asking                        |
| ----------- | ---------------------------------------------- | ---------------------------------------------- | ------------------------------------- |
| Claude Code | `--permission-mode plan`                       | `--permission-mode default`                    | `--permission-mode bypassPermissions` |
| Codex       | `-s read-only`                                 | `-a on-request -s workspace-write`             | `-a never -s danger-full-access`      |
| OpenCode    | Everything denied but its reading tools        | `edit`, `bash`, `webfetch` and `websearch` ask | Everything allowed                    |
| Pi          | Its tools `read`, `grep`, `find` and `ls` only | The app's extension asks before any other tool | The extension does not ask            |
| Cline       | `--plan`                                       | `--act --auto-approve false`                   | `--act --auto-approve true`           |

In every mode the program may use the app's tools for the bot.

**Ask first** holds for Claude Code whatever its settings allow: what the allow rules of the user's or
the folder's settings let through asks, reading apart (`src/main/terminal/allowed.ts`), and its sandbox
runs no command by itself. Hooks run there also when those settings switch them off, since the app hears
of the turns only through them.

The bot's prompt names the folders the workspace excludes, whichever program runs. In every mode Claude
Code's file tools are also kept out of those folders and out of the places where Kucedr and the other
coding agents keep keys and sign-ins ([Workspaces](WORKSPACES.md)).

The app's bot tools run in a terminal without the program asking, so a call that needs the user's yes is
refused there: a task for another user's bot, for example, and every tool the bot's editor lists under
**Ask first** (`src/main/bots/tools/serve.ts`). The agent is told to say in its reply what it wanted to
do; in the bot's own chat the same call asks.

## Terminals a bot opens

A bot opens a terminal with `terminal_open` and stops its work with `terminal_stop`, the two functions of
its `terminal` tool (`src/main/bots/tools/terminal.ts`; [Tools](TOOLS.md)). `terminal_open` takes the
coding agent (`claude`, `codex`, `pi`, `cline` or `opencode`) and the full task; with the session of a
terminal it opened before, the text goes there instead. The bot is told in its chat when the terminal
finishes, fails or has a question.

Its program changes files and runs commands without asking, whatever the bot's permissions say:
`src/main/bots/engines/terminal.ts` sets it to `auto`, the same as **Allow edits and commands**, the last
column of the table above. For Pi and Cline that means the app's extension does not ask and Cline's
auto-approve is on.

- A terminal opened from a chat on the same coding agent takes that chat's model and effort; one opened
  from a chat that only plans only reads.
- At most 4 terminals a bot opened itself work at once. A bot that works for another bot, or for another
  user's bot, opens none, and neither does a bot's own terminal chat.
- Neither a bot nor the main agent can open a terminal on OpenCode 2, or on an OpenCode whose version
  cannot be read: its terminals do not load the app's plugin, so nothing of its turns is heard and the
  bot would wait for good. The user can still start one from the bot's list of chats.
- To be asked before a terminal opens in a chat with a bot on a model, add **Open terminal** to **Ask
  first** in the bot's editor.

## Agents daemon

`kucedr-agents` is a process of its own, so what bots do goes on when the app quits, crashes or
updates (`src/main/daemon/agents.ts`; the app's side is `client.ts`). It runs the programs of bot
chats, the user's shells and the turns of bots on a coding agent, each turn in a worker process
(`src/main/coding/host/worker.ts`). The app starts it with Electron as Node, detached, and connects
again at the next start.

- **Connection.** A Unix socket and a token in `agents/` of the app's data folder (`~/.kucedr`), both
  for the user only; one line of JSON a message, one app at a time. The files carry the version of what
  is said over them (`agents-2.sock`, `agents-2.token`), so after an update an older daemon runs on
  beside the new one until its programs end. The app takes on the programs of the daemon of versions up
  to 1.3.0 (`agents.sock`), and starts none there. After starting the daemon the app tries the socket 30
  times, 100 ms apart, and waits 10 seconds for its answer.
- **Nothing is missed.** What a turn says and asks, what a program's hooks tell, and a program's exit
  are numbered and kept until the app confirms them. After a start the app sets up its chats, says
  `ready`, and gets what is left in order. A program's last prompt, and that it waits for a
  permission or that its turn was stopped, are kept until they are out of date, for an app that starts
  in the middle of a turn. Of a program's output at most the last MiB is kept. At most 32 MiB are kept in all;
  a turn's oldest words go first.
- **Hooks.** The programs' hooks post to the daemon, on a loopback port it picks, with a token for each
  program.
- **Without the app.** A permission or a question waits for the next start; a turn of a coding agent set
  to change files and run commands without asking gets its yes from the daemon, though never an answer
  to a question. On macOS the computer does not go to sleep on its own while a turn works and does not
  wait for the user, or while a bot's program at work printed within the last minute. The daemon ends a
  few seconds after nothing runs, nothing is kept and no app is connected.
- **Limits.** What it keeps is in memory, so a restart of the computer loses it. Windows has no daemon,
  and an AppImage's turns run in the app, whose files are gone once it closes: there, as after such a
  restart, the bot is told at the next start to go on where it left off, a coding agent with the last
  message it was given. An AppImage's terminals still run in the daemon.

What the bots have open is in `settings/bots.json` (`left`), written at every start and end of work.
`BotHarness.restore` reads it at the next start and follows what the daemon still has. Any other bot is told to go
on, after at most three crashes in a row with less than an hour between them, and terminal work whose
program is gone is kept as failed. A quit does not count as a crash, and **Quit anyway** ends the work of
terminals as stopped; a chat that opened one is told so at the next start.

## Limits

| What                                              | Limit                                                                          | Source                                                      |
| ------------------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| Terminals open at once in the app, bots' included | 32                                                                             | `src/main/terminal/manager.ts`                              |
| Terminals a bot opened itself, at work at once    | 4                                                                              | `src/main/bots/harness.ts`                                  |
| Output kept to draw again, for each terminal      | The last MiB, cut back to three quarters when full                             | `src/main/terminal/manager.ts`, `src/main/daemon/agents.ts` |
| Kept by the daemon for the app, in all            | 32 MiB                                                                         | `src/main/daemon/agents.ts`                                 |
| Scrollback of a terminal                          | 10,000 lines                                                                   | `live.ts`                                                   |
| Marked commands held, for each terminal           | 500                                                                            | `track.ts`                                                  |
| **Recent Commands**                               | 200 commands and 200 folders                                                   | `Recent.tsx`                                                |
| Match counter of **Find**                         | `1000+` from 1,000 matches                                                     | `Find.tsx`                                                  |
| Words of a line looked up for file links          | 64                                                                             | `links.ts`, `src/main/ipc/terminal.ts`                      |
| Output put in the chat by **Ask in Chat**         | The last 20,000 characters                                                     | `ask.ts`                                                    |
| Name of a terminal                                | 64 characters                                                                  | `Row.tsx`                                                   |
| Text size                                         | 8 to 32, 12 at first                                                           | `size.ts`                                                   |
| Size of a terminal                                | 1 to 1000 columns and rows                                                     | `src/main/ipc/terminal.ts`                                  |
| One write from a window                           | 1 MiB                                                                          | `src/main/ipc/terminal.ts`                                  |
| Wait for the login shell's environment            | 5 seconds, asked again after 60 seconds, then twice as long each time          | `src/main/terminal/environment.ts`                          |
| Notice for a command that ended                   | From 30 seconds on                                                             | `live.ts`                                                   |
| Dictation                                         | Ends after 2.5 seconds of silence, dropped after 10 seconds with nothing heard | `src/renderer/src/pages/home/hooks/useSilence.ts`           |

Files named without a folder are in `src/renderer/src/pages/home/terminal`.

## Development

Building `node-pty` from source needs Xcode Command Line Tools on macOS, Visual Studio Build Tools with
the Desktop C++ workload on Windows, or Python, make, GCC, and G++ on Linux.

```bash
npm ci
npm run test:terminal
npm run dev
```

`npm ci` runs the `postinstall` script, which installs Electron and makes `node-pty`'s prebuilt
macOS `spawn-helper` executable; `node-pty` ships prebuilt binaries for macOS and Windows, and packaging
rebuilds native modules (`npmRebuild` in `electron-builder.json`). `npm run test:terminal` uses
Electron's embedded Node runtime, starts a shell in a pseudoterminal and waits ten seconds for a line it
asked the shell to print. A development run keeps its data, the daemon's socket too, in `~/.kucedr_debug`.
See [Development](DEVELOPMENT.md).

## Production builds

```bash
npm run build
npm run dist:mac
npm run dist:win
npm run dist:linux:appimage
```

Electron Builder rebuilds native dependencies for each target architecture and unpacks `node-pty`
from ASAR. The shell scripts of `resources/terminal` are copied beside the archive, as the user's shell
reads them. Release validation should launch every packaged target and repeat the PTY smoke check;
cross-platform artifacts cannot be fully validated from one host OS.

## Verification checklist

Checks to do by hand on a packaged build.

- Create a session, write a deterministic command, receive its output, resize it, and kill it.
- Send Ctrl+C, Ctrl+D, Ctrl+Z, Tab, Backspace, arrows, Alt/Option, and function-key sequences through
  the API and verify the PTY receives them unchanged.
- Run `vim`, `less`, `top`, `tmux`, `ssh`, and `fzf` through an approved client.
- Produce sustained output and verify chunks are delivered directly to the event subscriber.
- Reload, crash, or close the owner and confirm that a shell started in place of an ended program ends
  with it, while the drawer's shells and the program of a bot chat you typed in keep running and show
  their output again in the next window that opens them.
- Type in a bot chat, show another chat and go back: its program kept running, is drawn again from the
  replay in its modes (alternate screen, cursor, mouse), and takes this window's size.
- Open an old terminal of a bot, which starts its program again, type nothing and leave it: the
  program ends.
- Kill the app while a bot's terminal and a bot's chat on a coding agent work, wait until they are done, and
  open it again: both replies are in their chats once, and `kucedr-agents` ends after the next quit
  when no shell of the drawer is left.
- Do the same while one waits for a permission: it shows under **Needs you**, and goes on once answered.
- Have a bot open a terminal on each program, from a chat on its model and from one on a coding agent set to ask first: it
  changes a file and runs a command without asking, and the result comes back in the chat that opened it.
- Quit while bots work: **Keep running in the background** hides the app and quits it when they are
  done; **Quit anyway** ends the programs and workers that were at work. Do the same while the
  assistant replies and a scheduled task runs.
- Dictate into a shell and into a coding agent's program: the words are written and nothing runs.
- Verify commands installed through Homebrew, nvm, pnpm, Bun, Cargo, pyenv, and rbenv are found on
  macOS when they are available in the normal login shell.
- Verify an app view and a second window cannot control another owner's PTY.
- Verify packaged macOS, Windows, and Linux applications load the unpacked native module.

## Not in scope

- App views cannot use the terminal.
- SSH backends, images in the terminal, and marks for PowerShell and Command Prompt.
- A setting for the default shell, and keys the user can change.
- A kept history of commands: **Recent Commands** knows only what the window's terminals still hold.
- On Windows nothing outlives the app, and nowhere does a terminal outlive a restart of the computer.
- While a screen reader runs, xterm leaves out text that comes without a key press, such as an emoji from
  the system's picker.

Proposals and open work are in the [roadmap](roadmap/TERMINAL.md).

## Implementation reference

| Path                                                                                                    | What is there                                                                                                    |
| ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `src/main/terminal/manager.ts`                                                                          | `PtyManager`: terminals, viewers, the replay, batches, shutdown, taking programs on from the daemon              |
| `src/main/terminal/shell.ts`, `environment.ts`, `login.ts`, `internal.ts`                               | The shells found, and the environment a terminal starts with                                                     |
| `src/main/terminal/integrate.ts`, `resources/terminal/zsh`, `resources/terminal/bash`                   | Shell integration                                                                                                |
| `src/main/terminal/locate.ts`, `screen.ts`                                                              | The files a line names; a terminal's screen as text                                                              |
| `src/main/terminal/bot.ts`, `listen.ts`, `codex.ts`, `pi.ts`, `opencode.ts`, `cline.ts`, `extension.ts` | How a bot's program starts and how its turns are heard                                                           |
| `src/main/terminal/handed.ts`, `continued.ts`, `allowed.ts`, `leftover.ts`, `adopt.ts`                  | Messages handed to a program, Claude Code's held turn end and ask rules, leftover files, programs taken on again |
| `src/main/bots/engines/terminal.ts`                                                                     | `TerminalChats`: the work of terminal chats, typing, pause, what closes a program                                |
| `src/main/bots/tools/terminal.ts`, `src/shared/splits/bots.ts`                                          | The bot's `terminal` tool and its two functions                                                                  |
| `src/main/daemon/agents.ts`, `client.ts`, `pty.ts`                                                      | The agents daemon and the app's side of it                                                                       |
| `src/main/ipc/terminal.ts`, `src/preload/terminal.ts`, `src/shared/terminal.ts`                         | The IPC handlers, the preload API and its types                                                                  |
| `src/main/shortcuts.ts`, `src/shared/app_types.ts`                                                      | Whose keys come first; the `SHORTCUTS` entries with `area: 'terminal'`                                           |
| `src/renderer/src/pages/home/terminal`                                                                  | The window's side                                                                                                |

In the window's folder: `live.ts` holds one terminal (xterm, its link to the pty, and what the interface
shows of it); `Shells.tsx` and `Drawer.tsx` the drawers and their list; `Terminal.tsx`, `Pane.tsx`,
`Bar.tsx` and `layout.ts` the panes; `track.ts`, `Blocks.tsx`, `Dot.tsx` and `Tools.tsx` the commands;
`Recent.tsx`, `Find.tsx` and `finding.ts` the two searches; `links.ts`, `paste.ts` and `signals.ts` links,
pastes and what programs tell; `Dictate.tsx` and `useDictate.ts` dictation; `keys.ts` the keys beside
those of `SHORTCUTS`; `replay.ts` the replay.
