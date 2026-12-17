# Terminal IPC Architecture

Kucedr provides a backend API for local interactive shells backed by real operating-system
pseudoterminals. It does not implement a terminal renderer in the main Kucedr UI.

## Data flow

```text
Main renderer input -> terminalAPI -> validated Electron IPC -> PtyManager -> node-pty
node-pty output -> viewer-only Electron IPC -> terminalAPI event -> main renderer
Main renderer resize -> terminalAPI -> node-pty resize
```

`node-pty` runs only in the Electron main process. The preload exposes a narrow typed API and never
exposes `ipcRenderer`, `require`, `fs`, `child_process`, or `node-pty`. Callers cannot choose an
executable. A shell belongs to the approved `webContents` that created it. A bot chat's terminal is
known by the chat id and its program runs in main, started by a window or by main with no window; a
window that creates it while it runs becomes one more viewer and gets the output so far (the last
MiB, cut at a line or an escape sequence) to replay, after the DEC private modes that output left
set. A window that stops showing the chat detaches and is no longer a viewer; showing it again
creates it again. A create while main is closing the chat's program waits for it to exit and starts
it anew, and main's close of a chat whose program is still starting ends it once it has started.
Only trusted main windows may create terminals, and only a session's viewers may write to it, resize
it, or end it; app views, unknown renderers, subframes, and other windows cannot control that
session.

macOS sessions merge the Finder/Dock environment with the user's login-shell environment through
`shell-env`, then set only terminal-specific variables (`TERM`, `COLORTERM`, and `TERM_PROGRAM`).
Windows prefers PowerShell 7, then Windows PowerShell, then Command Prompt. Unix systems prefer
`$SHELL`, then zsh, bash, and sh.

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
- Reload, crash, or close the owner and confirm no child shell remains, while a bot chat's program
  keeps running and shows its output again in the next window that opens the chat.
- Show another chat and go back to a bot chat: its program kept running, is drawn again from the
  replay in its modes (alternate screen, cursor, mouse), and takes this window's size.
- Verify commands installed through Homebrew, nvm, pnpm, Bun, Cargo, pyenv, and rbenv are found on
  macOS when they are available in the normal login shell.
- Verify an app view and a second window cannot control another owner's PTY.
- Verify packaged macOS, Windows, and Linux applications load the unpacked native module.

## Current scope

A bot chat's terminal is shown in the main renderer, in panes: each pane splits in two, side by side
or one above the other (the buttons that show over a pane; Cmd+D and Cmd+Shift+D on macOS,
Ctrl+Shift+E and Ctrl+Shift+O elsewhere), in halves; the line between two panes drags to resize them. The first pane runs the chat's program; when
that program exits by itself, the pane goes on as the user's shell in the same folder, and a button
over the pane starts the program again. An added pane is a new terminal session of the bot on the
same program, listed with the bot's sessions; its Close ends its program. A pane dragged by its grip
onto another changes places with it. The panes are laid out only while the chat is shown. App views cannot consume this layer.
Tabs, display serialization, and SSH backends are not part of the current scope. PTYs
live in the Electron main process. A shell ends when its owner reloads, closes, or crashes; a bot
chat's program ends when a viewer restarts it, main closes it, or it exits. All end when the
application quits, those still starting once they have started, and no terminal starts after that.
