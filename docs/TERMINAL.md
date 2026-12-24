# Terminal IPC Architecture

Kucedr shows terminals backed by real operating-system pseudoterminals in two places: the user's own
shells, in the drawer under the chat, and a coding agent's own program, in the chats of bots of type
Terminal. One set of components draws both; see [In the window](#in-the-window).

## Data flow

```text
Main renderer input -> terminalAPI -> validated Electron IPC -> PtyManager -> node-pty
node-pty output -> viewer-only Electron IPC -> terminalAPI event -> main renderer
Main renderer resize -> terminalAPI -> node-pty resize
```

A bot chat's program, and a shell of the drawer, run in the [agents daemon](#agents-daemon) in
place of the main process, except on Windows; `PtyManager` talks to it as to `node-pty`.

`node-pty` runs only in the Electron main process and that daemon. The preload exposes a narrow typed API and never
exposes `ipcRenderer`, `require`, `fs`, `child_process`, or `node-pty`. Callers cannot choose an
executable: a window can only name one of the shells found on the computer or one of the coding agents
the app knows. A shell that took over from a bot's exited program belongs to the approved `webContents` that created it. A bot chat's terminal is
known by the chat id, a drawer's shell by its pane's, and a bot's program is started by a window or by main with no window; a
window that creates it while it runs becomes one more viewer and gets the output so far (at most the last
MiB, cut at a line or an escape sequence) to replay, after the DEC private modes that output left
set. A window that stops showing the chat detaches and is no longer a viewer; showing it again
creates it again. A create while main is closing the chat's program waits for it to exit and starts it
anew, and main's close of a chat whose program is still starting ends it once it has started.
Only trusted main windows may create terminals, and of the windows only a session's viewers may write
to it, resize it, or end it, or any of them once none shows it; app views, unknown renderers, subframes,
and other windows cannot control that session. Main itself also reads and types into a bot chat's
terminal; see [What a bot's terminal tells](#what-a-bots-terminal-tells).

macOS sessions merge the Finder/Dock environment with the user's login-shell environment
(`src/main/terminal/login.ts`), then set only terminal-specific variables (`TERM`, `COLORTERM`, and `TERM_PROGRAM`).
Windows prefers PowerShell 7, then Windows PowerShell, then Command Prompt. Unix systems prefer
`$SHELL`, then zsh, bash, and sh. The drawer offers the others that are installed too.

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
without marks.

`track.ts` in the window reads the marks. Any program can print them, so they only draw and offer:
nothing is run because of them. A command put back at the prompt goes in as a paste does, without control
characters, and `paste.ts` asks before several lines go to a shell that would run each of them at once.
On Windows a folder that names a network share is left out, as looking it up signs in to the share.

## What a bot's terminal tells

The program in a bot chat's terminal is a coding agent's own. It tells the app what it does through
its hooks, a plugin, or its session file (`src/main/terminal/listen.ts`):

| Program     | Turns and commands                                              | Waits for the user            | The app's bot tools |
| ----------- | --------------------------------------------------------------- | ----------------------------- | ------------------- |
| Claude Code | Hooks                                                           | Hooks                         | MCP server          |
| Codex       | `notify` and its session file, since its own hooks need trusting | The terminal's OSC 9 message  | MCP server          |
| OpenCode    | Plugin                                                          | Plugin                        | MCP server          |
| Pi          | Extension                                                       | Extension                     | Extension           |
| Cline       | Plugin                                                          | Plugin                        | Plugin              |

- **A turn** that starts marks the chat as working, whoever started it; its end settles the work the
  chat was handed and counts as the bot's work for other bots' triggers.
- **A command** that ends is told with its text, its exit code and the end of its output, and starts the
  tasks of other bots that wait for it.
- **The program's exit** ends what was still open: work it was handed fails when no reply came.

Main types a message into the program once it is idle: the text as a bracketed paste, then Enter once
the program shows it. A message or a task goes in as the agent, the bot or the user wrote it, with no
line of the app's in front; what comes back from work the bot handed on, and what set a task off, are
told in the app's words. A text the program could read as a command, an option, a file or a subcommand
has a blank in front that shows nothing (`src/main/terminal/handed.ts`), when it starts the program too.
Main never types behind what the user has started to write: after two minutes they are told that a
message waits until that is sent, or cleared with Ctrl+U. A question or permission the program shows is
the user's to answer: a program that shows nothing of the pasted text has one up, so no Enter follows
and the user is told that it waits. An answer they began and left halfway shows as waiting again after
30 quiet seconds. A message the program has not taken yet is given again after a restart of the app, and
a result or a question once more to the chat's next program when this one closes before it has taken it.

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
the bot's permissions, model, effort, instructions, tools and folder only when it starts, so once those change,
an idle one is closed the same way even when it was written in, unless a text waits there to be sent or it
left something running. After a restart the app knows of neither, so there such a program is closed all the same.
A tool taken from the bot is refused at once in a program that runs on. All of a bot's programs are closed when the bot moves to another workspace, and the
files a launch wrote are removed at the next start when its program ended unheard (`leftover.ts`).

**Ask first** in a terminal the user opened holds for Claude Code whatever its settings allow: what the
allow rules of the user's or the folder's settings let through asks, reading apart
(`src/main/terminal/allowed.ts`), and its sandbox runs no command by itself. Hooks run there also when those
settings switch them off, since the app hears of the turns only through them. A bot that may edit and run
commands without asking has full access on Codex too.

The app's bot tools run in a terminal without the program asking, so a call that needs the user's yes is
refused there: a task for another user's bot, and on a bot on a model the tools set to **Ask first**
(`src/main/bots/tools/serve.ts`). The agent is told to say in its reply what it wanted to do; in the bot's own
chat the same call asks.

The main agent can read what a terminal shows (`PtyManager.screen`) and type there for what only a
keyboard can do (`bot` action `type`). A text is sent or dropped before any other key. The user is
asked before a command of the program (text that starts with `!` or `/`), a key that picks something,
and anything typed while the terminal waits for them.

## Terminals a bot opens

A bot opens a terminal with `terminal_open` (`src/main/bots/tools/terminal.ts`). Nobody may be watching, so
the program asks the user before it changes a file or runs a command, whatever the bot's permissions and
the user's own settings say. Each program is told so in its own way (`src/main/terminal/bot.ts`):

- **Claude Code:** `ask` rules for `Bash`, `PowerShell`, `Edit`, `Write` and `NotebookEdit`, which come before
  every allow rule. `Edit` alone does not cover `Write`. Its sandbox's auto-allow is off, which would run commands
  past those rules.
- **Codex:** `-a on-request -s read-only` with the user as reviewer. What only reads runs; a write or the
  network needs a yes, and a write tried without asking fails. Its saved rules would still run a command unasked
  and outside the sandbox, and a hook can answer a request, so it gets a `CODEX_HOME` of links to the user's own
  without `rules` and `hooks.json` (`linked.ts`), and hooks are off, also those in its settings. MCP tools the user
  has allowed for good there ask again (`approved.ts`). From the repository's root down to the bot's folder,
  each folder with `.codex/rules` of its own, or that allows tools in its `.codex/config.toml`, is taken as untrusted
  (`ruled.ts`), which Codex has the user confirm at each start.
- **Pi and Cline:** the app's extension, and Cline's auto-approve off.
- **OpenCode:** `ask` for everything but its reading tools. The app's plugin puts these rules in place of what the
  user's settings allow for all or for one agent, subagents too. The folder's `opencode.json` and `.opencode` are
  left out. From 1.19 on OpenCode runs their plugins all the same, before anything can ask, so in a
  folder that has some a bot cannot open one (`src/main/shared/opencode_plugin.ts`); the user can. From 2.0.0 on its
  terminals share one server that keeps the settings it was started with, so the app gives each a server of its own
  (`--standalone`). The app's plugin does not load there and nothing of its turns is heard, so a bot cannot open one
  either.

The user can still loosen a running program by hand, in its own menu. What they have set up to answer in their place
can answer here too, such as a `PermissionRequest` hook in Claude Code's settings or a plugin of their own in OpenCode:
leaving those settings out would also drop the user's instructions, sign-in and deny rules.

## Agents daemon

`kucedr-agents` is a process of its own, so what bots do goes on when the app quits, crashes or
updates (`src/main/daemon/agents.ts`; the app's side is `client.ts`). It runs the programs of bot
chats, the shells of the drawer and the turns of bots on a coding agent, each turn in a worker process
(`src/main/coding/host/worker.ts`). The app starts it with Electron as Node, detached, and connects
again at the next start.

- **Connection.** A Unix socket and a token in `~/.kucedr/agents/`, both for the user only; one line
  of JSON a message, one app at a time. The files carry the version of what is said over them
  (`agents-2.sock`), so after an update an older daemon runs on beside the new one until its programs
  end. The app takes on the programs of the one 1.3.0 left (`agents.sock`), and starts none there.
- **Nothing is missed.** What a turn says and asks, what a program's hooks tell, and a program's exit
  are numbered and kept until the app confirms them. After a start the app sets up its chats, says
  `ready`, and gets what is left in order. A program's last prompt, and that it waits for a
  permission or that its turn was stopped, are kept until they are out of date, for an app that starts
  in the middle of a turn. Of a program's output at most the last MiB is kept. At most 32 MiB are kept in all;
  a turn's oldest words go first.
- **Hooks.** The programs' hooks post to the daemon, on a loopback port it picks, with a token for each
  program.
- **Without the app.** A permission or a question waits for the next start; a bot set to edit and run
  commands without asking gets its yes from the daemon. On macOS the computer does not go to sleep on its own
  while a turn works. The daemon ends a few seconds after nothing runs, nothing is kept and no app is
  connected.
- **Limits.** What it keeps is in memory, so a restart of the computer loses it. Windows has no daemon,
  and an AppImage's turns run in the app, whose files are gone once it closes: there, as after such a
  restart, the bot is told at the next start to go on where it left off, a coding agent with the last
  message it was given.

What the bots have open is in `settings/bots.json` (`left`), written at every start and end of work.
`BotHarness.restore` reads it at the next start and follows what the daemon still has. Any other bot is told to go
on, after at most three crashes in a row with less than an hour between them, and terminal work whose
program is gone is kept as failed. A quit does not count as a crash, and Quit anyway ends the work of
terminals as stopped; a chat that opened one is told so at the next start.

## Development

Native build requirements are Xcode Command Line Tools on macOS, Visual Studio Build Tools with the
Desktop C++ workload on Windows, or Python, make, GCC, and G++ on Linux.

```bash
npm ci
npm run test:terminal
npm run dev
```

`npm ci` runs the `postinstall` script, which installs Electron and makes `node-pty`'s prebuilt
macOS `spawn-helper` executable; `node-pty` ships prebuilt binaries, and packaging rebuilds native
modules (`npmRebuild` in `electron-builder.json`). The smoke test uses Electron's embedded Node runtime, starts a PTY, and verifies bidirectional data.

## Production builds

```bash
npm run build
npm run dist:mac
npm run dist:win
npm run dist:linux:appimage
```

Electron Builder rebuilds native dependencies for each target architecture and unpacks `node-pty`
from ASAR. Release validation should launch every packaged target and repeat the PTY smoke check;
cross-platform artifacts cannot be fully validated from one host OS.

## Verification checklist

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
- Kill the app while a bot's terminal and a bot on a coding agent work, wait until they are done, and
  open it again: both replies are in their chats once, and `kucedr-agents` ends after the next quit.
- Do the same while one waits for a permission: it shows under Needs you, and goes on once answered.
- Have a bot on a model and one on a coding agent, set to edit without asking, open a terminal on each
  program: it asks before the first file change and the first command, also where the user's and the
  folder's settings allow both, and the result comes back in the chat that opened it.
- Quit while bots work: Keep running hides the app and quits it when they are done; Quit anyway leaves
  no program or worker behind. Do the same while the assistant replies, a scheduled task runs and a
  coding session continued in Activity works.
- Verify commands installed through Homebrew, nvm, pnpm, Bun, Cargo, pyenv, and rbenv are found on
  macOS when they are available in the normal login shell.
- Verify an app view and a second window cannot control another owner's PTY.
- Verify packaged macOS, Windows, and Linux applications load the unpacked native module.

## In the window

The components and their logic are in `src/renderer/src/pages/home/terminal`. `live.ts` holds one
terminal: xterm, its link to the pty, and what the interface shows of it.

- **Commands.** `Blocks.tsx` draws over the rows of a shell: a line between commands, a dot that tells how
  each ended, the exit code of a failed one, the time of a long one, the actions of the one under the
  pointer, and the command at the top while its output scrolls. A full-screen program has none of it.
- **Drawer.** `Drawer.tsx` lists the shells at the right. Shells, panes, names and sizes are kept for each
  workspace in `localStorage`, with the folder and shell each was in, so after a restart of the computer
  they start there anew.
- **Bots.** A split starts a new terminal session of the bot on the same program, listed with the bot's
  sessions; closing its pane ends the program, after a question while that is at work. The panes are laid out again when the chat is shown
  again. When a program exits by itself its pane goes on as the user's shell, and Start again brings it
  back.
- **Replay.** The output kept for a window that opens later notes the size each part was printed at
  (`printedAt` in `src/shared/terminal.ts`). `replay.ts` draws each part at its size and then takes the
  window's, so lines do not break where they did not before.
- **Links.** Web links open in the app's browser. Words that name a file or a folder are looked up when the
  pointer comes to them (`src/main/terminal/locate.ts`), from the folder the shell is in, and open with
  Cmd or Ctrl held: a file of the workspace in the app, any other in the file manager.
- **What programs tell.** `signals.ts` reads titles, notices (OSC 9, OSC 777), progress (OSC 9;4), the bell
  and texts to copy (OSC 52), the last only while the terminal has the focus. Nothing reads the
  clipboard back to a program.
- **Keys.** The entries of `SHORTCUTS` with `area: 'terminal'` (`src/shared/app_types.ts`) are what
  Settings, the menus and the terminal use; `keys.ts` adds the ones not listed. While a terminal has the
  focus its keys come before the app's: on macOS the few that both use, elsewhere all of them, as Ctrl
  with a letter belongs to the program. The window tells main where the focus is (`terminalAPI.focus`).

## Current scope

App views cannot consume this layer. SSH backends, images in the terminal and marks for PowerShell are
not part of the current scope. While a screen reader runs, xterm leaves out text that comes without a key
press, such as an emoji from the system's picker. A drawer's shell runs on when its window is reloaded or closed and when
the application quits, except on Windows, until it is closed or exits. A shell that took over from a bot's program ends with its
window. A bot chat's program ends when a viewer restarts it, main closes it, or it exits; when the
application quits it goes on in the agents daemon, unless the user chose to stop the bots that work, and
on Windows it ends too. No terminal starts once the application quits.
