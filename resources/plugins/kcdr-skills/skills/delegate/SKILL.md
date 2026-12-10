---
name: delegate
description: Split development work across Kucedr's helpers and brief them well - subagents for independent research or reading in parallel, external coding agents (the agent tool) for large multi-file changes, builds and test-fix loops, review mode for a second opinion, and saved tasks for checks that repeat. Covers choosing the helper, writing a self-contained brief, following sessions without polling, and reporting results, questions and changed files. Use when a job is too large for one pass, has independent parts, needs a second opinion, or the user asks to hand work to an agent.
version: 1.0.0
harnesses: [kucedr]
license: MIT
---

# Delegate

Give each part of a job to the right helper, with everything it needs, and bring the results back together.

## Choose the helper

| Work | Helper |
|---|---|
| Reading, searching or comparing many files; research that produces lots of output | `subagent` (one to three tasks) |
| A change across many files, a long build or test-fix loop, a named agent | `agent` with action `start` |
| A second opinion on code, a diff or a design | `agent` `start` with `review: true` |
| A check that should run again later or on a schedule | `task` (action `create`) (saved disabled; the user turns it on) |
| A small edit, a single file, a quick read | Do it yourself |

## Subagents

- They see nothing of this chat. Each `task` must state the objective, the paths, what is already known and the exact output wanted ("a list of file:line with one sentence each").
- One subagent gets your tools except spawning more; two or three run at the same time with read-only tools. Tools that need approval are unavailable to all of them.
- Give tasks stable `id`s; results come back in the same order, and one failure does not cancel the rest.

## Coding agents

1. `agent` `agents` lists the installed ones with how busy each is; `models` lists a chosen agent's models.
2. `start` with `name`, `type: "coding"`, the project `folder` and a full `task`: goal, files, constraints (style, no new dependencies, tests to keep green), the commands to verify, and what to report. It returns a session id at once; tell the user it is running.
3. One folder takes one changing session at a time; more are queued and start by themselves. Send independent tasks for separate repositories, or one after another for the same one.
4. Follow up with `status`, never in a loop. To collect several sessions from this turn, pass `sessionIds` with `wait: true`.
5. `send` corrects a running session or gives an idle one its next instruction; `stop` ends the current turn; `log` shows recent commands and output.
6. Status `waiting` means the agent needs the user's approval in the Activity button in the top bar: tell the user.

## Bring it back

- Report each helper's result: changed files, declined requests, open questions (pass the user's answers back with `send`).
- Check a coding agent's work yourself before calling it done: read the diff (`bash` `git diff`) and run the tests. A review's answer is an opinion, not a verification.
- `usage` in a result is billed by the agent's provider to the user's account, outside Kucedr. Quote it as the agent reports it; never present it as a Kucedr cost.
