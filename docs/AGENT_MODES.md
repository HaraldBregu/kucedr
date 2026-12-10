# Pluggable agent modes

Status: steps 1–5 are implemented. Modes are pure data in the bundled `bootstrap` plugin, and the
agent and chat input read them from `agent:list-modes`. Neither main nor the renderer contains code for
a specific mode. Step 6 (tests) is not done yet.

Next: [Agent state, hooks and modes](AGENT_STATE.md) proposes moving the mode primitives into host hooks,
session-owned modes, and a run state machine.

This document plans how to move Kucedr's agent modes into plugins. The core agent would start with no
modes, and adding a plugin would add a mode such as plan, goal, or fast.

## Why

Plan and goal are spread across about 45 source files, so the agent can't run without them and a new
mode means changing the runner.

Decisions:

- **Mode authors:** bundled and third-party plugins can both ship declarative modes. Protected
  prompts and model overrides are limited to bundled plugins.
- **No mode code in the host:** every mode, including Plan and Goal, is a `manifest.json` and a
  `SYSTEM_PROMPT.md`. The host only provides generic primitives: tool filters, shell and permission
  policies, effort and model overrides, output envelopes, actions, and tracked state.
- **Tracked state:** a mode with `state` keeps its progress in the session, in
  `<session>/modes/<mode-id>.json`: an objective, ordered items (pending, in progress, or done, with
  optional evidence), and a status (active, completed, or blocked). The host code is in
  `src/main/agent/modes/state/`. On every turn it adds the current state to the system prompt and
  offers one tool, `update_mode_state`. It refuses `completed` until every item is done, and with
  `evidence` every item also needs evidence. A state stays tracked after its mode is turned off until
  it is completed or blocked, so the run that implements a plan updates the plan's items.

These follow the [plugin security model](PLUGIN_SYSTEM.md#9-security-model): no plugin code runs in
the main process. A plugin declares a mode as data, and the host enforces it.

**End state:** with the `bootstrap` plugin disabled, the app behaves like today's
default mode, with no mode commands. `src` contains no reference to a specific mode.

## Mode definition

Modes are a new `modes` contribution kind, added to `PLUGIN_KINDS` in `src/shared/plugin_types.ts`.
They are discovered through `pluginDirs('modes')`, as `src/main/plugins/scripts/plugin_script_list.ts`
does for scripts, and validated in `plugins_validate_contents.ts`. Reload and enable/disable reuse the
existing plugin code.

Each mode lives in its own folder at `plugins/<plugin-name>/modes/<mode-name>/`, in both the bundled
root (`resources/plugins/`) and the installed root (`~/.kucedr/plugins/`). A plugin can ship several
modes, one folder each. The mode id is the folder name, like other contributions.

```text
plugins/
  <plugin-name>/
    manifest.json            plugin info; doesn't list modes, they're found from the folders
    modes/
      <mode-name>/
        manifest.json        required: the mode's definition (fields below)
        SYSTEM_PROMPT.md     required: instructions the mode adds to the system prompt
      <mode-name>/
        manifest.json
        SYSTEM_PROMPT.md
```

| File                                   | Required | Purpose                                                                 |
| -------------------------------------- | -------- | ----------------------------------------------------------------------- |
| `<plugin-name>/manifest.json`          | Yes      | The normal plugin manifest. No new fields are needed for modes          |
| `modes/<mode-name>/manifest.json`      | Yes      | The mode's title, command, restrictions, output, and action             |
| `modes/<mode-name>/SYSTEM_PROMPT.md`   | Yes      | Non-empty text the mode adds to the system prompt, capped at 64 KB      |

The bundled modes:

```text
resources/plugins/
  bootstrap/
    manifest.json
    modes/
      plan/
        manifest.json        read-only tools and shell, output envelope, Implement action, state
        SYSTEM_PROMPT.md     today's plan prompt
      goal/
        manifest.json        persistent, state with evidence, with no restrictions
        SYSTEM_PROMPT.md     how to work toward a goal and report its criteria
```

`modes/plan/manifest.json`:

```json
{
	"title": "Plan",
	"description": "Inspect and propose a plan without changing anything.",
	"command": "/plan",
	"persistent": true,
	"protectedPrompt": true,
	"tools": "read-only",
	"permissions": "deny-asks",
	"shell": "read-only",
	"output": { "envelope": "proposed_plan" },
	"action": { "label": "Implement", "prompt": "Implement the approved plan." },
	"state": {}
}
```

| Field                        | Values                                                                                | Third-party                    |
| ---------------------------- | ------------------------------------------------------------------------------------- | ------------------------------ |
| `title`, `description`       | Strings                                                                               | Yes                            |
| `command`                    | Such as `/plan`; the first plugin to claim one wins, with a warning                   | Yes                            |
| `persistent`                 | Boolean; the mode stays on after a message is sent, until removed or its action runs  | Yes                            |
| `ask`                        | Boolean; interactive runs have the host `ask` tool by default, and `false` removes it | Yes                            |
| `protectedPrompt`            | Boolean; puts `SYSTEM_PROMPT.md` in the protected slot instead of the normal one      | Bundled only                   |
| `tools`                      | `"read-only"` (tools marked `readOnly`) or a tool id list; always intersected with what's allowed | Yes                  |
| `permissions`                | `"default"` or `"deny-asks"`                                                          | Yes                            |
| `shell`                      | `"default"`, `"read-only"`, or `"none"`                                               | Yes                            |
| `effort`                     | Applied only if the selected model supports it                                        | Yes                            |
| `model`                      | Model override                                                                        | Bundled only                   |
| `output`                     | `{ "envelope": "<tag>" }`                                                             | Yes                            |
| `action`                     | `{ "label", "prompt" }` on the output card; running it turns the modes off             | Yes                            |
| `state`                      | `{ "evidence"?: boolean, "continue"?: boolean }`; the host tracks the mode's progress (see Tracked state). With `continue`, a final answer while the state is still open gets a hidden nudge and the run goes on, until the state is completed or blocked, the turn limit is reached, two answers in a row come without a tool call, or three nudges were used in the run | Yes |

How the bundled modes use this:

| Mode | Uses                                                                      |
| ---- | ------------------------------------------------------------------------- |
| Plan | Protected prompt, read-only tools and shell, deny-asks, envelope, action, state        |
| Goal | Prompt, `persistent`, `"ask": false`, and state with evidence and `continue`           |

## Safety rules

1. **Fail closed:** an unknown or disabled mode id is an error, never a silent run with full tools.
   IPC rejects a malformed `modeIds` list instead of dropping it.
2. **Narrow only:** no field can add a tool or relax a sandbox.
3. **Trust comes from load location, not id:** an installed plugin can override a bundled one with the
   same id. A bundled-only field in an installed plugin fails validation.
4. **Pinned per run:** modes resolve at run start, so a plugin change affects the next run only.
5. **Combining:** tools intersect, the strictest `shell` and `permissions` win, and at most one active
   mode may set `output`.

Known limit: if the `bootstrap` plugin is disabled, `/plan foo` is plain text and runs as a normal message.
The missing chip is the only signal.

## Refactor steps

Each step should leave the app working.

### 1. Add the host mode layer, with no behavior change

- Add `src/main/agent/modes/`: schema, `resolve`, and `list`, one function per file. Resolving returns
  a policy: `tools`, `restricted`, `permissions`, `shell`, `prompt`, `output`, `effort`.
- Replace `AgentInteractionMode` with `modeIds: string[]` in `src/shared/agent_types.ts`,
  `src/main/agent/types.ts`, `session_trace_entry.ts`, and `compaction/compact.ts`. An empty list
  means no mode.
- Make runner files read the policy instead of checking for `'plan'`: `run_stream.ts`,
  `run_tool_call.ts`, `run_tool_calls.ts`, `run_builtin_tools.ts`, `system_resolve_context_mode.ts`,
  `tools/core/bash.ts`, and `sandbox.ts`.
- Move gates such as MCP loading, undo/redo, bootstrap, and `select_screen_source` to
  `policy.restricted`.
- Normalize at `src/preload/agent.ts:59`, `src/main/ipc/agent.ts:327`, and `src/main/agent/agent.ts:275`
  without coercing to default. Non-main runs get `[]`.

### 2. Make the plan code generic

- `plan/command.ts` and `wrapPlan` become read-only shell primitives.
- `plan/output.ts` becomes an envelope check taking any tag.
- `plan/tools.ts` becomes the policy filter, and `plan/context.ts` is replaced by `SYSTEM_PROMPT.md`.
- `planSafe` keeps its meaning, renamed `readOnly` across the tool definitions.
- The `ask` tool stays host-owned and is available when a restricted mode has an approval window.
- Subagents inherit `tools` and `shell` but not `prompt` or `output`.

### 3. Add the bundled modes

Each mode gets its folder under `resources/plugins/bootstrap/modes/`:

- `plan/`: `manifest.json` and `SYSTEM_PROMPT.md`, using today's prompt text.
- `goal/`: `manifest.json` and `SYSTEM_PROMPT.md`. This proves a new mode needs no host change.

### 4. Remove goal from the host

- Delete the goal module, its five tools, its tool category and settings group, and the command,
  context, and accounting calls in `agent.ts` and `run_stream.ts`.
- Saved `goal.json` files in existing sessions are no longer read.

### 5. Update the renderer

- One generic mode chip replaces `components/plan-command.ts` and `components/goal-command.ts`. Its
  input rule reads a live list from a new IPC call, so the editor isn't rebuilt when a plugin is
  installed.
- A leading `/command ` is also recognized at submit, which covers pasted text.
- The chip becomes the only source of truth. Delete `pages/home/hooks/mode.ts` and the `Page.tsx` plan
  and goal state, and clear chips on a new chat.
- `AssistantMessage.tsx`, `components/plan.ts`, and `useHomeAgent.ts` take the envelope and action from
  the mode. Running an action removes the chip.
- Replace the `plan-prompt-frame` and `goal-prompt-frame` styles in `index.css` with one mode frame
  style.

### 6. Update tests and docs

- Move the 8 plan and goal test files to the new paths, and make only the forced edits in the other 23.
  New tests cover only the fail-closed rule and bundled-only validation.
- Update this document to describe the built state, and link it from [Plugin system](PLUGIN_SYSTEM.md).
  Update [Feature reference](FEATURES.md), [Application guide](APPLICATION.md), [Home](ui/HOME.md), and
  [chat use cases](use-cases/chat.md).

## Known plan mode issues

These come from a code review of the current implementation. The app and tests were not run, so they
are traced from the code, and issue 8 needs a packaged build to confirm.

Fixed by this refactor:

| #   | Issue                                                                                                                                | Where                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| 1   | Implement runs in default mode but leaves the Plan chip in place, so the next message runs read-only again                           | `hooks/useHomeAgent.ts:304`, `home/Page.tsx:605`    |
| 3   | Subagents inherit the plan prompt and output check, so plain findings fail and are lost                                              | `tools/core/subagents.ts:57`                        |
| 4   | A pasted `/plan ...` isn't recognized and runs in default mode with write tools                                                      | `components/plan-command.ts:25`                     |
| 5   | The saved per-session mode is overwritten on mount and never restored, and nothing clears the chip on a new chat                     | `components/text-editor.tsx:95`, `home/Page.tsx:474` |
| 6   | Plan runs count against a goal's budget even though goal is hidden during them (goal budgets no longer exist)                        | `agent.ts:386`, `goal/account.ts:12-25`             |
| 2   | Text outside the envelope gets one rewrite retry; if that also fails, the answer is kept as a normal message without the card        | `runner/run_stream.ts`, `components/envelope.ts`    |

Still open after this refactor:

| #   | Issue                                                                                                                                | Where                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| 7   | `run_script` is marked `readOnly` but spawns plugin code outside the sandbox with the full `process.env`                             | `plugins/scripts/plugin_script_render.ts:23`  |
| 8   | The Plan shell runs `app.asar.unpacked/.../dist/cli.js`, but `asarUnpack` lists only `vendor/**`, so it may fail in packaged builds | `sandbox.ts:336`, `electron-builder.json:36`  |
| 9   | Plan sandbox settings are written to a directory the sandboxed command can write to. This is hardening, not a demonstrated exploit   | `sandbox.ts:297,320`                          |

Issue 8 matters more after this refactor, because Plan's read-only shell depends on it.

## Verification

The refactor will need the existing test suite run, which [CLAUDE.md](../CLAUDE.md) rules out unless
asked, so that run needs explicit approval at that point.

1. Typecheck, lint, and tests pass.
2. `git grep` finds no `interactionMode`, `planSafe`, or mode-specific code anywhere in `src`.
3. In the running app:
   - **`bootstrap` disabled:** no commands appear, and a normal chat with file edits works.
   - **Plan:** `/plan` blocks writes, renders the card, and Implement leaves Plan mode,
     including with a pasted `/plan x`.
   - **`bootstrap` disabled mid-session:** a send carrying a mode id returns an error.
   - **Goal:** `/goal x` stays on for the following messages until its chip is removed.
4. An installed plugin with `protectedPrompt` fails validation.
5. A packaged build runs one Plan `bash` command (issue 8).

## Where the goal planner stops

The `plan` tool (`src/main/agent/tools/plan/`) takes a goal and records a structured plan: ordered steps, each with an owner (self, a skill, a task, a coding agent or a subagent), a done-when check, a cost class (low, medium, high or unknown, never a number), the permissions it would need and whether it can be undone, plus assumptions and open questions. It starts nothing, and it writes `plans/<date>-<slug>.md` in the workspace folder only when the user asks to keep the plan. It is the first rung of the main brain; any step running by itself comes later.

Every plan keeps a decision journal: append-only JSONL, `plans/<planId>.jsonl` next to a saved plan, or `plans/<workspace>/<planId>.jsonl` in the app data folder while the plan is unsaved (it moves next to the plan once saved). It records the plan made or revised and each step proposed, approved, declined, done or failed, with the time, the reason and the cost class. The `plan` tool writes the first entries; the `plan_step` tool records a step's outcome after the user-approved action ran through the normal tools. `plan_step` records only and runs nothing; recording a step as approved asks the user to confirm, every time. Both tools are local writes.

Every journal write checks the stop conditions and returns `stop` with the reason when one holds:

- The same step failed twice in the current version of the plan.
- The goal was planned again more than three times without a step done.
- The chats the plan ran in spent more than $5 since it was made, or made more than 50 model calls of unknown cost (unknown cost counts toward that limit, never as zero). The figures come from the run traces in `src/main/agent/session/` and are fixed in code.
- A step marked as one that cannot be undone is never recorded done before its approval is in the journal; the record is refused instead.

The **Stop plan** button under a plan in the chat marks the plan stopped. From then on both tools refuse to record anything for it; the journal stays readable.

| | Planner (`plan` tool) | Plan mode (`/plan`) | Presets | Bots | Multi-agent |
| --- | --- | --- | --- | --- | --- |
| Is | A tool the chat agent calls | A run mode with read-only tools | A named set of active tools | A fixed job on a trigger | One task split across agents |
| Output | Steps with owner, check, cost class, permissions, and a journal | A proposed plan card, then Implement | Nothing, it changes configuration | A report per run | A merged result |
| Runs anything | Never (writes its journal) | Reads only | No | Yes, its one job | Yes, the split |
| Decides | What the steps are | What to change in code | Which tools exist | Nothing | How to split |

Rules that keep the lines apart:

- Plan mode is for code changes in one workspace and ends in Implement. The planner is for any goal, including ones that span skills, tasks and coding agents, and ends in a question to the user.
- The planner names owners but never starts them. Starting a task, subagent or coding session is the user's decision, taken with the permission prompts those tools already have.
- A preset decides which tools are on, so a planner step that needs a tool a preset hides is reported as a permission need, not worked around.
- Bots and multi-agent runs are owners a step may name. They do not plan.

## Out of scope

Modes with their own code or saved state. Adding them later would need an out-of-process hook and
session-state protocol.
