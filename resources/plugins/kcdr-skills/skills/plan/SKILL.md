---
name: plan
description: Plan a goal before doing it. Use when the user states an outcome that needs several steps, several owners (skills, tasks, a coding agent, subagents), real cost or permissions, or asks for a plan. Records the steps with owner, check, cost class and permissions, lists assumptions and open questions, then stops and asks before anything runs.
version: 1.1.0
license: MIT
---

# Plan

Turn a goal into a plan the user can correct. You plan; the user decides what runs.

## When to plan

- The goal has more than two steps, or more than one owner, or something that costs money, leaves the machine or cannot be undone.
- The user asks for a plan, a breakdown or "how would you do this".
- Skip it for a single, small request. Just do that.

## Rules

- Call the `plan` tool once with the whole plan. It runs nothing.
- Do not call `task` (action `create`), `task` (action `run`), `agent`, `subagent`, a skill or any writing tool in the same turn as the plan.
- After the plan, stop. Show the open questions, ask which steps to run, and wait.
- Set `save` to true only when the user asks to keep the plan. It is written to `plans/<date>-<slug>.md` in the workspace folder.
- To revise a plan, call `plan` again with its `planId` and the `reason`.

## The journal

- Every plan keeps a journal. After the user approves a step, record it with `plan` (action `step`) as `approved` (the user confirms it), run the step yourself through the normal tools, then record it `done` or `failed` with what the check showed. Record `declined` when the user says no.
- `plan` (action `step`) records only. It never runs the step.
- Mark a step `irreversible` when it cannot be undone. It cannot be recorded done before its approval is.
- When a result says `stop`, stop working on the plan, tell the user the reason and wait. Do not retry or re-plan around it.
- A plan the user stopped refuses further records. Ask the user what to do next.

## Writing the steps

- State the goal as something that can be checked. If you cannot, ask the user what finished means before planning.
- One owner per step: `self`, `skill` (give its name), `task`, `coding_agent` or `subagent`.
- `doneWhen` is a check someone can run, not a restatement of the step.
- `costClass` is low, medium or high only when a price is known from the model or provider data you have. Otherwise `unknown`. Never write a number or a guess.
- `needsPermission` lists the kinds the step would ask for: read, write, execute, external, sensor, paid, persistence. Empty when none.
- Put every guess in `assumptions` and every thing only the user can answer in `openQuestions`.
- Do not add steps to look thorough. Fewer steps that advance the goal beat many that do not.
