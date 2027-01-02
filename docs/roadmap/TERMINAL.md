# 14. Terminal

Part of the [Roadmap](README.md). Status: 14.1 to 14.4 built, 14.5 its first half; 14.6
and 14.7 open. Read in code 2026-12-31: these states still hold, and the review findings below say
what was fixed.

## Built 2026-12-22: 14.2, 14.3 and the first half of 14.5

The drawer under the chat and the terminals of bots, both begun earlier in December, are one set of
components now, laid out as in VS Code, with what Warp does for commands: each command of zsh and bash is
marked with how it ended, and its output can be copied, or put in the chat's message with one click.
Tabs, splits, search, links on files and web pages, recent commands, theme and text size are in.
[Terminal](../TERMINAL.md#in-the-window) describes it.

- Checked by hand in the built app on macOS, with zsh and bash 3.2 and with stand-ins for the coding
  agents. Not on Windows or Linux, and not in a packaged build.
- Open of 14.1: flow control. A program that prints without end is limited only by the kept megabyte.
- Open of 14.5: the agent proposes a command and the user runs it with one click.
- Not there: marks for PowerShell, and images in the terminal.

## 14.1 progress, 2026-11-25

Checked in the built app through the preload API, with `/bin/sh`.

- Terminals survive page changes: same-document navigations no longer end them. A full reload
  still ends them; keeping them across reloads needs a reattach API, which belongs with 14.2.
- `node-pty` loads on the first terminal, not at start-up, so a broken native module can no longer
  stop the app from starting.
- Output is sent in batches (every 16 ms, every 32 ms while it keeps coming, or 64 KB): 1.5 MB of output arrived in 23 messages.
- Stopping sends a forced kill after 3 s if the shell has not exited; at most 32 terminals.
- The login-environment read (`shell-env`) gives up after 5 s and falls back to the inherited
  environment. Before, a shell whose startup files never finish made every terminal hang.
- `node-pty` 1.1.0 ships its macOS `spawn-helper` without execute permission, so every spawn failed
  with `posix_spawnp failed`. `postinstall` now restores the permission; check a packaged build.
- Still open from the review: flow control and kept history, and plugin views seeing the API.

## What exists today

The back end is built and unit-tested: sessions owned by a window, shell detection, IPC and a
preload API (`src/main/terminal/manager.ts`, `src/main/terminal/shell.ts`,
`src/main/ipc/terminal.ts`, `src/preload/terminal.ts`). [Terminal](../TERMINAL.md) documents it.

On 2026-11-19 nothing used it: there was no terminal screen in the app. Since December the drawer and
the bots' terminals do.

## Found in the review

Read from code on 2026-11-19; nothing here was run.

- **Likely bug.** The navigation handler in `src/main/terminal/manager.ts` ends a window's
  terminals on any main-frame navigation and ignores the same-document flag. The app uses hash
  routing (`src/renderer/src/router.tsx`), so changing page would probably close every terminal.
  Fixed 2026-11-25 ([14.1 progress](#141-progress-2026-11-25)).
- **Start-up risk.** The native terminal module is imported when the app starts. If it fails to
  load, the whole app may fail to start, not just the terminal _(inferred)_. Fixed 2026-11-25: it
  loads on the first terminal.
- **Environment.** Fixed 2026-11-28 (14.4): the user's shell no longer gets the app's internal
  variables (`src/main/terminal/environment.ts`). The agent's own commands get a stricter,
  allow-list environment (`src/main/agent/execution/environment.ts`).
- **Output.** Every chunk is sent to the window as it arrives, with no batching, no flow control
  and no kept history, so a session cannot be reattached after a reload. Batching fixed 2026-11-25.
  2026-12-31, read in code: the drawer's and bots' terminals keep their last MiB of output and are
  drawn again after a reload; flow control is still missing.
- **Stopping.** One signal is sent with no forced stop afterwards, and there is no limit on the
  number of sessions. Fixed 2026-11-25 ([14.1 progress](#141-progress-2026-11-25)).
- **Three separate command paths.** The agent's `bash` tool
  (`src/main/agent/tools/core/bash.ts`), its `process` tool
  (`src/main/agent/tools/core/process.ts`) and the coding page (`src/main/coding/shell.ts`, removed
  2026-12-09) each run commands their own way. None appears in a user terminal.
- **Single line of defence.** Plugin app views load the same preload and can see the terminal API;
  only the main-process sender check stops them.
- **Tests.** CI (`.github/workflows/pipeline.yml`) never runs the smoke test
  (`scripts/terminal-smoke.cjs`), and nothing checks that the native module loads in packaged
  builds. Linux has no prebuilt binary and builds it at package time. 2026-12-31, read in code: CI
  still does not run it (14.7).
- **Doc drift.** [Terminal](../TERMINAL.md) describes an install step the project does not use. Fixed
  2026-11-28.

## Features

| #    | Feature                | What the user gets                                                                                         | Builds on                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Size |
| ---- | ---------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 14.1 | Sound back end         | Terminals survive page changes and reloads, cannot stop the app from starting, and cope with large output  | Fixes to the findings above                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | M    |
| 14.2 | Terminal panel         | A terminal in the app, opening in the active workspace folder                                              | The existing API; needs a terminal view library (new dependency)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | M    |
| 14.3 | Tabs and essentials    | Several terminals, search, copy and paste, clickable links, theme and text size following the app          | 14.2                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | M    |
| 14.4 | Clean environment      | The shell gets the user's own environment without the app's internals                                      | Built 2026-11-28. The agent's filter is an allow-list (PATH, HOME, locale), too narrow for the user's own shell, so the terminal drops only what Electron, Node, the dev server and the app set: `ELECTRON_*`, `CHROME_*`, `VITE_*`, `KUCEDR_*`, `npm_*`, `NODE_OPTIONS`, `NODE_PATH`, `NODE_ENV`, `NODE_CHANNEL_FD`, `INIT_CWD` (`src/main/terminal/environment.ts`). Electron's replaced `XDG_CURRENT_DESKTOP` is restored from `ORIGINAL_XDG_CURRENT_DESKTOP`. The macOS login-shell environment is still merged on top, unfiltered. Checked with the environment manager: `EDITOR`, `SSH_AUTH_SOCK` and `LD_LIBRARY_PATH` kept, the app's variables gone, the desktop name restored; terminal tests and the PTY smoke test pass. 2026-12-31, read in code: the login-shell environment is no longer merged unfiltered: it is read without the app's variables, and the whole environment drops those of the editor or terminal that started Kucedr (`VSCODE_*`, `CLAUDECODE`, `ITERM_*`, `TMUX` and the like); `TERM`, `COLORTERM` and `TERM_PROGRAM` are set | S    |
| 14.5 | Terminal and chat      | Send a selection or an error to the chat; the agent proposes a command and the user runs it with one click | 14.2                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | M    |
| 14.6 | Agent commands visible | Commands the agent runs appear in a read-only terminal tab                                                 | The agent's `bash` and `process` tools                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | M    |
| 14.7 | Checks                 | The smoke test runs in CI; packaged builds are checked on all three systems                                | `scripts/terminal-smoke.cjs`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | S    |

## Open decisions

- **May the agent type into the user's terminal?** For a bot's terminal, yes since 2026-12-22: the main
  agent types messages and keys into it ([Bots](BOTS.md), 28.29). For the user's own shell the
  recommendation stays no by default. It proposes, the
  user runs. Direct typing only with approval, under the same permission rules as its own commands.
- **Where the panel lives.** Decided by the build of 2026-12-22: a drawer under the chat, in Home. The
  recommendation was a bottom panel in Workspace first, since it opens in the workspace folder. Since
  2026-12-29 the terminal takes the place of the chat, and the Home sidebar lists the sessions.
- **Order.** 14.1 and 14.4 before any screen is built on the back end.
- **Network.** Commands the user types are the user's own and are not filtered; commands the agent
  runs follow the [Network shield](SHIELD.md), 13.4.
