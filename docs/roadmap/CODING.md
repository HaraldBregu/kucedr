# 20. Coding agents

Part of the [Roadmap](README.md). Status: 20.1, 20.5–20.7, 20.9 and 20.11–20.15 built between 2026-12-04 and 2026-12-10, the chat tool of 20.6 removed 2026-12-13; 20.8, 20.16 (a detached worktree for bots on Cline since 2026-12-15) and 20.18 in part; 20.2 and 20.17 open; 20.3, 20.4 and 20.10 dropped 2026-12-04. Plan: [Coding agent tools](../CODING_TOOLS.md).

> **2026-12-13:** the `agent` tool was removed on the owner's request. The chat agent and bots on a model can no longer start, steer or read coding sessions; a coding agent is reached only by a bot that runs on it ([Bots](BOTS.md), 28.22). Since 2026-12-22 the main agent can read such a bot's chats and stop or steer its work through the `bot` tool. Settings › Coding, the harness adapters, the folder queue and Activity stay. What follows describes the tool as it was.

Decided 2026-12-04: no coding page. The main agent starts, checks, steers and stops coding agents
through one tool, in the background by default; sessions are tracked on the Activity page
([3.36](EXPERIENCE.md)) and the user never chats with them. This replaces the
[Coding Chat](../CODING_CHAT.md) plan. 20.12–20.14 added 2026-12-09. 20.15–20.18 added 2026-12-10.

## What exists today

- A coding-agent harness (`src/main/coding/harness`) with sealed credentials, and a `Coder` service
  with a session store and journal (`src/main/coding`). Claude, Codex, Cline, Pi and OpenCode
  are built in (`src/main/coding/harnesses.ts`).
- No coding screen: it was deleted on 2026-12-04 (20.1), and the `code/*` route redirects away
  (`src/renderer/src/router.tsx`). Settings › Coding lists the agents with their sign-in, model, effort
  and full access.
- The coding agent does not follow the app's permission rules
  ([PERMISSIONS_AGENTS.md](../PERMISSIONS_AGENTS.md), left as a decision) _(from docs)_.
- The main agent reaches a coding agent only through a bot that runs on one ([Bots](BOTS.md), 28.22).

## Features

| # | Feature | What the user gets | Builds on | Size |
| --- | --- | --- | --- | --- |
| 20.1 | Coding page removed | Re-scoped 2026-12-04 (was "Coding page shipped"). The hidden page and its routes are deleted; Settings > Coding keeps the harness list Built 2026-12-04, not run in the app. | The `Coder` back end, kept | S |
| 20.2 | Same permission rules | Every coding agent runs inside Kucedr's sandbox, like bash: protected files blocked, writes limited to its folder, process tree stopped on Stop | The app sandbox (`ExecSandbox`) | M |
| 20.3 | Terminal inside coding | Dropped 2026-12-04: there is no coding page. Commands show in the session log on the Activity page | — | — |
| 20.4 | Version control view | Dropped 2026-12-04: there is no coding page. Changed files are listed in the session result | — | — |
| 20.5 | More coding harnesses | Pick a harness other than Codex: Claude, OpenCode, Cline, Cursor, Pi, Oh My Pi or Factory Droid, each installed and signed in by the user. Built 2026-12-04 for Claude Agent, OpenCode, Cline, Cursor, Factory Droid and Oh My Pi over the official ACP SDK, Pi through its own SDK; Antigravity left out for its terms, checked with a fake agent, not run with a real one. Replaced 2026-12-07: Claude, Codex, Cline and Pi are built in, each through its own SDK or server (OpenCode since 2026-12-16); ACP, Cursor, Factory Droid and Oh My Pi are gone. | A second protocol adapter (`acp`), possibly a third for Factory Droid, [harness notes](../CODING_TOOLS.md#harness-notes) | L |
| 20.6 | Coding agent as a chat tool | Ask the main chat for a code change or fix; the agent starts a coding session in the background and keeps talking, or waits for a short job. One `coding` tool: harnesses, start, status, send, stop, sessions Built 2026-12-04 with Codex, checked with a fake harness, not run in the app. | The existing harness, 20.2, [plan](../CODING_TOOLS.md#the-tool) | M |
| 20.7 | Live coding-agent progress | Each session's messages, commands and file changes, live on the Activity page and in `status` Built 2026-12-04 on the Activity page (last event, log), not run in the app. | 20.6, [3.36](EXPERIENCE.md) | S |
| 20.8 | Ask or Auto | Per harness in Settings > Coding. Ask: a permission request waits for the user on the Activity page, in the chat and as a notification. Auto: no questions, still inside the sandbox. The model cannot change the mode Ask built 2026-12-04 (Activity page and notification; since 2026-12-13 also a card in a bot's chat). Full access, which asks nothing and runs outside the sandbox, built 2026-12-07 in Settings › Coding and set per bot since 2026-12-14; Auto inside the sandbox waits for 20.2. | 20.2, 20.6, the approval card | M |
| 20.9 | Steer a running coding agent | The agent sends a correction to a running session without stopping it. Only for harnesses that support it (Claude, Codex, Pi); the others need Stop and a new turn Built 2026-12-08 for Codex, Claude, Pi and Cline: `send` on a running session ([session control](../CODING_TOOLS.md#session-control-built-2026-12-08)). | 20.6, each harness's own protocol, since ACP has no steer message | M |
| 20.10 | Coding interface and module | Dropped 2026-12-04: there is no coding page. The module behind it is finished by 20.6 | — | — |
| 20.11 | Wake on session end | When a session ends or asks a question, its result appears in the owning chat and the agent tells the user what changed, even if the user moved on Built 2026-12-04: an internal message starts a run in the owning chat, which an open chat shows live. Not run in the app. | 20.6, a run started by an event | M |
| 20.12 | Compare two harnesses | Send one task to two coding agents and read the two answers side by side | Added 2026-12-09. Two read-only sessions may share a folder since that day, so one review can go to two harnesses; their results list one under the other in the chat's coding panel. Built 2026-12-09, not run in the app: the panel shows two read-only sessions with the same task, started within a minute in one chat, side by side with status, usage (billed externally) and final text, and Settings → Coding shows each harness's installed SDK version (read from its package, no process started) | M |
| 20.13 | Several sessions collected as one | The agent splits a job across folders, waits for all the sessions and answers once | Added 2026-12-09. Built that day, not run in the app: a session is refused when its folder equals, contains or sits inside the folder of another running session, also on `send` to an idle session, and the wake report names the sessions still running. Built 2026-12-09, not run in the app: `agent` `status` takes `sessionIds` (up to 6) and with `wait: true` returns all results in one call within the 8.5 minute wait, and a refused resume in the chat's coding panel shows its reason. Built 2026-12-10, not run in the app: while a writing session runs, the chat agent's tools that write files refuse paths inside its folder and name the session (reads stay allowed), `bash` in such a folder always asks and no standing grant skips it, and a writing session is refused in a folder of the same git repository as another running one; read-only sessions block neither. Since 2026-12-15 both rules leave out a bot's session (`87d8fcc740`, `dc4e4115fd`), and every session is a bot's since the chat tool was removed on 2026-12-13 | M |
| 20.14 | Skills in every harness | Factory Droid and OpenCode load the same skills as Claude, Codex, Cline and Pi, and a skill shows which harnesses it supports | Added 2026-12-09. Built that day, not run in the app: `version` and `harnesses` in a skill's front matter and one mounting layer per harness (`src/main/coding/skills`), checked by `npm run lint:skills`. The five harnesses in the app receive the skills, OpenCode since it became one on 2026-12-16; for Droid only the folder convention and its test exist, and Settings → Skills lists a skill's `harnesses` (read-only, built 2026-12-09, not run in the app). A bot's terminal sessions do not receive them. Workspace personas ([Workspaces](WORKSPACES.md), 10.18) were removed on 2026-12-10 | M |
| 20.15 | Queued sessions survive a restart | A session waiting for its folder keeps its place when the app closes and starts once the folder is free; an unreadable sessions file is set aside instead of stopping the app. Built 2026-12-10 (`c8da4d772e`), not run in the app. | The session queue (`src/main/coding/background.ts`) | S |
| 20.16 | Several agents in one repo | A second writing session in the same git repository runs in its own worktree on a `kucedr/<id>` branch instead of waiting; deleting the session removes the worktree and keeps the branch to merge. In part since 2026-12-15 (`b33af9c9c3`): a bot on Cline with **Worktree** on works in a detached worktree, made on its first turn; deleting the session removes it with its changes (`src/main/coding/agents/cline.ts`). Left: a branch that is kept, and the other agents | `blocker()` and the folder claim in `background.ts`, a new `worktree.ts` | M |
| 20.17 | Failures shown, not only logged | A session that could not be saved, an approval that failed and a correction that arrived after the turn ended appear in the session's log on the Activity page | A `notice` event in `src/shared/coding_types.ts`, `harness/sdk.ts`, `coding.ts` | S |
| 20.18 | Queue and branch on Activity | Each session shows its position in the queue, what it waits for (built), its worktree branch and its notices | `ActivityAgent.tsx`, `ActivityDetails.tsx`, 20.16, 20.17 | S |

## Open decisions

- **Account sign-ins.** Some harnesses are typically used with a consumer account (Claude,
  Antigravity). Recommended: offer only the sign-ins each vendor allows for third-party apps (API
  key for Claude), and confirm Antigravity's terms before shipping its manifest.
  Since 2026-12-14 Claude also takes a Claude account, signed in by the installed program itself.
- **Scheduled tasks.** Recommended: no coding tool in tasks for now; nobody is there to answer
  permission requests.
- The plan lists the rest, each with a recommendation ([Open decisions](../CODING_TOOLS.md#open-decisions)).
