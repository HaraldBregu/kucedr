---
name: delegate
description: Split development work across Kucedr's helpers and brief them well - subagents for independent research or reading in parallel, and saved tasks for checks that repeat. Covers choosing the helper, writing a self-contained brief and reporting results. Use when a job is too large for one pass or has independent parts.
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
| A check that should run again later or on a schedule | `task` (action `create`) (saved disabled; the user turns it on) |
| A small edit, a single file, a quick read | Do it yourself |

## Subagents

- They see nothing of this chat. Each `task` must state the objective, the paths, what is already known and the exact output wanted ("a list of file:line with one sentence each").
- One subagent gets your tools except spawning more; two or three run at the same time with read-only tools. Tools that need approval are unavailable to all of them.
- Give tasks stable `id`s; results come back in the same order, and one failure does not cancel the rest.

## Bring it back

- Report each helper's result and its open questions.
