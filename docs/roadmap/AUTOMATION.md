# 16. Automation: scheduled tasks and health checks

Part of the [Roadmap](README.md). Status: 16.1–16.5 built; 16.7 in part; 16.6 dropped and 16.8 decided 2026-12-02. 16.9–16.14 added 2026-12-09.

## What exists today

- Scheduled tasks run on a timer while the app is open, and Settings has Tasks and Health pages.
- Tasks are created and edited in a form, or by the agent (16.1).
- A task record keeps its last 20 runs with their result and chat (16.2, since 2026-11-28).
- A failed run is shown on the task and raises a notification (16.3).
- A task can catch up a run missed while the app was closed (16.4, since 2026-11-28).
- A task runs at most once every 5 minutes, and at most 3 run at once (16.5).
- A health check that needs attention is only logged (`src/main/health/run.ts`), and several of its
  settings are not applied yet ([FEATURES.md](../FEATURES.md), marked partial).

## Features

| # | Feature | What the user gets | Builds on | Size |
| --- | --- | --- | --- | --- |
| 16.1 | Create and edit tasks | A form for name, instructions, schedule and allowed tools, with the schedule shown in plain words. Built 2026-11-25: New task and Edit open `tasks/edit/Page.tsx`; a task uses only the tools ticked there (none ticked means no tools), any other call fails with "not available for this agent". Since 2026-12-09 a task the agent creates (`create_task` has no tools field) is saved with an empty allowlist, so it has no tools until the user ticks them in the form, and the task page lists a task's tools. Tasks saved earlier with no allowlist keep the full catalog until edited in the form. Checked in the app: create, edit, plain-words schedule in English and Italian, only the chosen tool offered to the model, a call to another tool refused | `tasks:create` / `tasks:update` IPC, `tools/groups.ts` | M |
| 16.2 | Run history | Each task shows when it last ran, whether it worked, and a link to that run's chat. Built 2026-11-28: each settled run is saved in the task's `runs` (newest first, at most 20) with its time, its chat and any error (`tasks_fire.ts`; a task never runs twice at once, so the chat added during the run is that run's). The task page's history shows Worked or Failed (the error on hover) beside each chat, and Open chat shows it on the home page. Checked in the app with a mock provider: a working and a refused run showed Worked and Failed, and Open chat showed the run's reply | The chats a task already creates | S |
| 16.3 | Failures surfaced | A failed or stuck task is shown on the task and raises a notification. Built 2026-11-25: each run saves `lastRun` (time and error); a failed or timed-out run shows Failed in the list and the error on the task page, and the existing notifier says "Task failed". Checked in the app with a mock provider that refuses the request | Notifications ([User experience](EXPERIENCE.md), 3.1), `tasks_fire.ts` | S |
| 16.4 | Catch-up | A task missed while the app was closed runs once at next start, if the user chose that. Built 2026-11-28: "Run missed runs at start" in the task form (off by default; tasks the agent creates have it off) saves `catchUp`. At start, a task with it on runs once when its schedule had a time after its last run (or its creation) and before the current minute, in local time, looking back at most 31 days (`tasks_missed.ts`, called from `tasks_start.ts`; the usual running limits apply). Checked in the app: of three seeded tasks last run two days ago, only the daily one with catch-up on ran at start; a yearly one with it on and a daily one with it off did not; the switch saves from the form. Ceilings: day rules like `5#2` never count as missed; a run cut off by quitting leaves no last run, so it is caught up again | The schedule record | S |
| 16.5 | Limits | A minimum interval between runs and a cap on tasks running at once. Built 2026-11-25: a schedule may fire at most once every 5 minutes, refused when saved and skipped when scheduled (saved data included); at most 3 tasks run at once, Run now says so and a scheduled run is skipped. Checked in the app: `*/2` and `* * * * *` refused, a seeded every-minute task never fired, the fourth Run now refused | `tasks_limits.ts`, `tasks_interval.ts` | S |
| 16.6 | Health results | Dropped 2026-12-02: the health check is removed (16.8) | The Health page | M |
| 16.7 | Run while closed | Tasks run when the window is closed, from the menu bar or system tray | Partly there (found in the 2026-11-28 code check): the close button hides the main window instead of closing it (`create_window.ts`), the app does not quit when its windows close (`lifecycle.ts`), the tray is on by default, and task timers run in the main process, so tasks keep firing with the window hidden. Left: starting at login or in the background (no login item), task status and controls in the tray menu, what happens on close with the tray off, and a check in the running app | L |
| 16.8 | Health check removed | The health check, its page, tools and settings are gone; scheduled tasks cover periodic checks | Built 2026-12-02. Removed `src/main/health`, its two tools, the Settings page, `HEALTH.md`, its IPC, the `health` tool profile and session category, its strings, tests and `docs/FEATURES.md` rows. Old `health` sessions read as tasks and stay out of search; `~/.kucedr/health` is left on disk. Other docs and `CHANGELOG.md` still mention it | M |
| 16.9 | Propose, then accept | A task's run works on its own copy and reports what it would change; the user accepts or discards it from Reports | Added 2026-12-09. Today a run writes directly, so Settings → Tasks → Reports (built that day, not run in the app) is read and acknowledge only. Needs the run isolated first: a branch or a copy of the folder, still to be chosen | L |
| 16.10 | Start a task from a file or a webhook | A task runs when a file changes in a folder or when a request arrives | Added 2026-12-09. A schedule and Run now are the only triggers. There is no standing file watcher to subscribe to, and a webhook needs the app to listen on a port, which is a decision (below) | M |
| 16.11 | Queue tasks | A task takes small jobs from a queue one at a time, retries a failed one and sets aside one that keeps failing | Added 2026-12-09, proposal. Builds on the run record, the switch-off after three failed runs and the ceilings built that day | L |
| 16.12 | A team for one run | A task starts a small group of workers for one run and reports one result | Added 2026-12-09, proposal. Read-only subagents (three at once) and background coding sessions with one writer per folder exist ([Coding](CODING.md), 20.13); nothing lets a task start them | L |
| 16.13 | Goal planner | Give a goal and get a plan: the steps, who does each (a skill, a task, a coding agent), how each is checked and what it may cost. Nothing runs | Added 2026-12-09, design only, not started. It is the first rung of a ladder: a journal of decisions, stop conditions, a spending limit and a person's approval before anything that cannot be undone all come before any step runs by itself. To settle first: where it ends and presets ([User experience](EXPERIENCE.md), 3.44), tasks and 16.12 begin. It is not the tool-choosing step of [Performance](PERFORMANCE.md) 2.23 | L |
| 16.14 | Task details left | The task list says when a task being enabled has no tools; a model per task; ceilings a new task starts with | Added 2026-12-09. Built that day, not run in the app: Reports, a task switched off after three failed runs in a row, a token ceiling per run and a cost ceiling per month, where a call of unknown cost holds the task. Left: the switch in the list gives no hint that a task without tools answers in text only; a task uses the chat's default model; a task without ceilings is unlimited; the month's ceiling can be passed by one run | S |

## Open decisions

- **Approvals in unattended runs.** A task cannot ask the user. Recommended: a task may only use
  the tools chosen when it was created, and anything else fails with a clear message.
  Decided 2026-11-25 with 16.1: taken as recommended.
- **16.7** changes what "quitting" the app means and should be an explicit setting.
- **A port for webhooks (16.10).** A webhook trigger means the app listens for requests from outside.
  Not built; the owner decides whether it listens at all, and on which address.
- **Ceilings by default (16.14).** A task without ceilings is unlimited. Open: whether a new task
  starts with one.
