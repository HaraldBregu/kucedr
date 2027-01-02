---
name: processes
description: Start, watch, talk to and stop long-running commands with Kucedr's bash and process tools - dev servers, file watchers, test watchers, REPLs, database shells and interactive CLIs that need a terminal. Covers background and yieldMs starts, polling for readiness, reading logs, sending input and keys, and cleaning up. Use when a task needs something to keep running while you work, when a command waits for input, or when the user asks what is running or to stop it.
version: 1.0.0
harnesses: [kucedr]
license: MIT
---

# Processes

Run things that do not finish on their own, keep an eye on them, and leave nothing behind.

## Start

- `bash` with `background: true` returns at once with a session id. Use it for servers and watchers.
- Without it, `bash` waits `yieldMs` (default 10 s) and then backgrounds the command if it is still running, returning its id. Use a short `yieldMs` when you want the first lines of output before deciding.
- Add `timeout` (seconds) to anything that should not outlive the task.
- Use `pty: true` for programs that refuse to run without a terminal or that you must type into: interactive installers, REPLs, TUIs, some coding CLIs.
- Pick a free port and pass it explicitly (`PORT=5174 npm run dev`) rather than guessing which one the tool chose.

## Wait until it is ready

1. `process` `poll` with a `timeout` (ms) waits for new output or exit. Look for the ready line ("listening on", "ready in", "compiled successfully").
2. Confirm from outside: `bash` `curl -sS -o /dev/null -w "%{http_code}" http://localhost:<port>/`.
3. If it exited, `process` `log` shows why. Fix the cause before starting again.

## Work with it

- `log` with `offset` and `lines` pages through output; read only the new part.
- `send-keys` types into a session started with `pty: true`: `literal` sends text as it is, `bytes` sends a key (`Enter`, `Up`, `Ctrl+C`) or an escape sequence. To answer a prompt, send the text, then `Enter`.
- A session started without `pty` takes no input; only `Ctrl+C` reaches it.
- After you change code, check the watcher's log for the rebuild result instead of restarting.

## Stop and clean up

- `process` `kill` (SIGTERM by default; pass `signal: "SIGKILL"` only if it ignores SIGTERM).
- `process` `list` before you finish: stop everything you started unless the user asked to keep it running, and say which sessions are still up and on which ports.
- Never kill processes you did not start without asking; use `list` to tell them apart.

## Report

Name each process you ran, its command, its port or purpose, and whether it is still running.
