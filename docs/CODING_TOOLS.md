# Coding agent tools plan

> **2026-12-13:** the `agent` tool was removed on the owner's request. The chat agent and bots on a model can no longer start, steer or read coding sessions; a coding agent is reached only by a bot that runs on it ([Bots](roadmap/BOTS.md), 28.22). Since 2026-12-22 the main agent can read such a bot's chats and stop or steer its work through the `bot` tool. Settings › Coding, the harness adapters, the folder queue and Activity stay. What follows describes the tool as it was.
>
> **2026-12-16:** the ACP adapter and the harness manifests described in the first sections are gone too; the agents are listed in `src/main/coding/harnesses.ts`. The five coding agents (Claude, Codex, Cline, Pi and, since this date, OpenCode) run through their own SDKs or servers, Factory Droid has none, and Settings › Coding shows the version of the installed `claude`, `codex` and `opencode` programs. The dated sections further down are the current record.

Status: built but for step 1, and partly replaced since (see the notes above). Proposed 2026-11-26, reworked 2026-12-04. Steps 2–6 built 2026-12-04 with Codex, checked
with a fake harness and a production build, not run in the app. Step 8 built the same day for Claude
Agent, OpenCode and Cline, checked against a fake ACP agent, not run with a real one. Step 7 built
2026-12-08, step 1 open (see [Implementation order](#implementation-order)). Roadmap items
20.1, 20.2, 20.5–20.9 and 20.11 ([roadmap/CODING.md](roadmap/CODING.md)) and the Activity page
(3.36, [roadmap/EXPERIENCE.md](roadmap/EXPERIENCE.md)).

## Goal

The main chat agent hands coding work to an external coding agent (a "harness") such as Codex,
Claude, Cursor, Pi or OpenCode ([Harness notes](#harness-notes)) and manages it: start, check,
steer, stop. The user asks in the normal chat, for example "fix the failing test in my-app". The
agent starts a coding session, keeps talking to the user, and reports when the session ends.

- **No coding page.** The user never chats with a harness. Sessions are tracked and visible on the
  Activity page, and the hidden coding page is removed (decided 2026-12-04, replaces
  [CODING_CHAT.md](CODING_CHAT.md)).
- **Background by default.** `start` returns at once. A session's end wakes the owning chat, and
  the agent reports. Waiting in the foreground is asked for with `wait: true`.
- **One tool.** `coding` works with every harness. Harnesses are picked by ID from manifest data.
- **Harnesses are data.** Each one is a `coding-agent` model in a bundled plugin manifest. `src`
  holds no product names, as with providers today.
- **Two protocols.** The existing `app-server` adapter (Codex) and a new `acp` adapter for the
  [Agent Client Protocol](https://agentclientprotocol.com), which most other harnesses speak.
- **Same safety as bash.** Every harness runs inside Kucedr's sandbox, tied to the run's workspace.
- **The user sets the permission mode, never the model.** Ask (default) or Auto, per harness.

## What exists today

This is the state of 2026-12-04, before the plan was built.

- `src/main/coding` is the back end of the hidden coding page: a `Coder` service, a session
  store and journal, sealed credentials and per-harness home folders. All of it is kept.
- `src/main/coding/harness` defines `CodingHarness`. [protocols.ts](../src/main/coding/harness/protocols.ts)
  maps a protocol ID to an adapter, and only `app-server` exists.
- [harnesses.ts](../src/main/coding/harnesses.ts) lists harnesses from manifests with
  `modelsFor('coding-agent')`. Codex is the only one (`resources/plugins/openai/models/codex`).
- Codex is launched with flags hard-coded in `harness/rpc.ts`, from a
  binary found in the app's `node_modules` (`harness/executable.ts`).
- The main agent has no way to call any of this. The closest precedent is the `process` tool
  ([process.ts](../src/main/agent/tools/core/process.ts)): background bash processes in a registry
  owned by the chat, polled with a wait, stopped with their process tree.
- The coding page (`src/renderer/src/pages/code`) is unreachable: `code/*` redirects to
  `/workspace`. It is removed by 20.1; Settings > Coding reuses its harness connect code.

## The tool

`coding`, in `src/main/agent/tools/coding/coding.ts`, built with `tool`; `harness` is a plain string
checked against the manifest list, which `harnesses` returns. One tool with an `action` field, like
`process`. Sessions live in `CodingSessions` ([background.ts](../src/main/coding/background.ts)), injected
into the Agent and `run_stream` as memory is. Category `delegation`.
It is not preloaded and loads through `tool_search`, like `subagent`.

| Action      | Fields                                              | Returns |
| ----------- | --------------------------------------------------- | ------- |
| `harnesses` | none                                                | Available harnesses: ID, name, installed, signed in, permission mode, can steer, can review |
| `start`     | `harness`, `folder`, `task`, `review`, `wait`       | The session summary (below) |
| `status`    | `session`, `wait`                                   | The session summary, with the events since the last `status` |
| `send`      | `session`, `text`, `wait`                           | The session summary |
| `stop`      | `session`                                           | The final session summary |
| `sessions`  | none                                                | This chat's sessions, running and finished |

- `harness` defaults to the manifest default. `folder` is relative to the workspace files folder
  or absolute, and defaults to it. `review: true` means read only.
- `wait` defaults to `false`. With `true`, the call blocks until the turn ends, a permission
  request or question arrives, or 510 seconds pass (under the tool's 540-second timeout and the
  10-minute run timer). Then it returns the summary; the session keeps running either way.
- `send` on a running session steers it, only on harnesses that can steer (Claude, Codex, Pi); the
  others refuse with "stop the session first". On an idle session it starts the next turn, with
  the folder, harness and settings stored in the session.
- There is no permission field. The mode comes from Settings > Coding.

**Session summary**, modelled on the subagent result:

```json
{
	"session": "<session id>",
	"status": "running | idle | cancelled | failed",
	"harness": "<id>",
	"folder": "<real path>",
	"task": "<the start task>",
	"text": "<latest message, at most 12,000 characters>",
	"events": ["ran npm test", "changed src/app.ts"],
	"changedFiles": ["src/app.ts"],
	"declined": ["commandExecution: npm install"],
	"questions": ["Which branch should I target?"],
	"error": "<message>"
}
```

`idle` means the turn ended and the session can take another `send`. `events` holds what happened
since the last `status` (at most 50). Until step 5, permission requests and questions are declined
at once and listed in `declined` and `questions`; step 5 adds a `waiting` status for requests that
wait on the user. The full event stream stays in the Coder session journal.

**When the model uses it** (tool description and [TOOL_SELECTION.md](TOOL_SELECTION.md)): for
multi-file or multi-step changes in a code repository, running and fixing tests or builds, or when
the user names a coding agent. Small edits, single-file changes, reading code to answer a question
and anything that isn't code stay on the agent's own file tools. Background is the default: after
`start`, tell the user the session is running and carry on. Use `wait: true` only for short jobs
whose result is needed in the same reply. On `questions`, ask the user and pass the answer with
`send`. Never poll `status` in a loop; the wake turn reports the end.

**Where it is available:** main chat only. It is registered in `run_stream` next to the memory
tools, behind the same `category === 'main'` gate, and only when a harness is
available. It is excluded from voice (`shared/agent_tools.ts`, following the voice realtime-models
rule), from subagent children (`PARENT_ONLY_TOOL_IDS`) and from tasks (allowlist).

**Availability:** the tool is offered when at least one `coding-agent` manifest is installed. A
missing binary or sign-in fails on `start` with the harness's own error. A cached installed and
signed-in check, refreshed on catalog change and connect or disconnect, comes with Settings > Coding.

## Sessions

- **Owned by the chat** that started them, with the chat's window and workspace. `status`, `send`,
  `stop` and `sessions` only see the calling chat's sessions, as `process` does.
- **One running session per folder.** A second `start` in the same folder, a folder inside it or
  one around it is queued behind the running session (refused until 2026-12-10) and starts when
  that one's turn ends. So is a folder in the same git
  repository (the nearest `.git` above each folder), since sibling folders share one index and
  branch; a git worktree has its own `.git` and does not collide. Read-only sessions
  (`review: true`) are the exception: they cannot collide, so several can run in one folder, such
  as the same task given to two agents.
- **The chat keeps out of a writing session's folder.** While a session that is not read-only
  runs, the chat agent's own tools that write files (write, edit, patch, undo, redo and any tool
  that saves a file) refuse paths inside its folder, naming the session; reading stays allowed.
  `bash` cannot be checked path by path, so a command whose folders lie inside a held folder
  always asks first, and no standing or timed grant skips that question. Without anyone to ask,
  such as in a scheduled run, it is denied. Read-only sessions hold nothing.
- **Killed when the app quits**, but since 2026-12-07 not when the chat is deleted; a bot's turn goes on in the
  [agents daemon](TERMINAL.md#agents-daemon) when the app crashes. The journal stays, but
  a bot's chat that is deleted takes its session and log with it. While a session
  works the quit asks first, and Keep running hides the app until it is done.
- **Resumable later.** After a restart, `send` to a stored session resumes it through the
  harness's native session ID.
- **Stopping**: the adapter interrupts the turn, waits briefly, then stops the whole process tree,
  so test runners or dev servers the harness started don't keep writing.

## Wake turn

When a session's turn ends, fails, or starts waiting on a question, `Coder` emits a session event.
The owning chat then:

1. gets a session result card (harness, status, changed files, text) added to its history;
2. starts a short agent turn whose input is that result, so the agent tells the user what changed
   and how to continue. If the chat is already running, the result is delivered when that run
   ends;
3. raises the existing completion notification (3.1) when the window isn't focused.

This is the new piece: a run started by an event instead of a user message. It goes through the
same `run_stream` path, counts toward the 3 concurrent runs, and is skipped when the chat was
deleted. A permission request does not wake the agent; it goes to the user (next section).

## Permission modes

Set per harness in Settings > Coding. The model cannot change it.

- **Ask (default).** A harness permission request becomes a pending approval shown in three places:
  Activity → Needs you, an approval card in the owning chat, and an OS notification. The first
  answer wins; the harness waits until then. Stopping the session answers it `cancelled`.
- **Auto.** The harness runs without asking, launched with its own no-approval setting (Codex
  `approval_policy=never`; ACP permission requests answered with `allow_once`). The Kucedr sandbox
  still applies, so Auto removes the questions, not the boundary.

Questions the harness asks (`requestUserInput` in `app-server`) are never auto-answered: they wake
the agent, which asks the user.

## Activity page

A top-level page with a sidebar entry and a badge for pending approvals (roadmap 3.36). It shows
background work in one place, coding sessions first, scheduled task runs next:

| Section    | Shows                                                                            | Actions |
| ---------- | -------------------------------------------------------------------------------- | ------- |
| Needs you  | Pending permission requests from any session                                     | Allow, Deny |
| Running    | Harness, folder, owning chat, elapsed time, last event                           | Stop, Open chat |
| Recent     | Finished sessions with status and changed files                                  | Open chat, View log |

View log shows the session journal (messages, commands, file changes) read only. There is no
composer: the user talks to the main agent in the chat.

## Harnesses are manifest data

`ModelHarness` in [model_types.ts](../src/shared/model_types.ts) gets generic launch fields:

| Field      | Meaning                                                                              |
| ---------- | ------------------------------------------------------------------------------------ |
| `protocol` | `app-server` or `acp` (exists today as `metadata.protocol`)                          |
| `package`  | Optional. When set, the binary comes from the app's `node_modules` (bundled Codex).  |
| `binary`   | The executable. Without `package`, it is looked up on the login-shell `PATH`.         |
| `args`     | Launch arguments, with the placeholders `{home}` and `{credentials}` only            |
| `env`      | Fixed environment variables. Keys from the sandbox's blocked list are rejected.      |
| `homeEnv`  | Exists today. When set, the harness gets its own home under Kucedr's data.           |
| `apiKeyEnv` | The variable an API key is passed in, when the protocol can't take it directly      |

Codex's `app-server -c ...` flags move from `rpc.ts` into its manifest. The bundled-binary layout in
`executable.ts` stays as a documented exception, because it is the npm package format and not a
product name.

**Only bundled manifests may launch programs.** `binary`, `args` and `env` are honored only from
plugin manifests shipped in `resources/plugins`. User and imported provider packs override
built-ins today ([models.ts](../src/main/models.ts)). Without this rule they could turn any manifest into
a command the agent can start. Adding a harness therefore means shipping its manifest with the
app, and the code doesn't change.

**Finding the binary:** most harnesses are npm scripts starting with `#!/usr/bin/env node`. A
GUI-launched app on macOS has a minimal `PATH`, so both the lookup and the spawned environment use
the existing login-shell `EnvironmentManager` ([terminal/environment.ts](../src/main/terminal/environment.ts)).

**Harness homes:** when a manifest sets `homeEnv`, the harness gets its own home with its own
sign-in, as Codex has today. Without it, the harness uses the user's own config and sign-in, and
the user's own approval settings for it apply. Settings > Coding says which one applies.

## Protocol adapters

### `app-server` (Codex)

Exists (`harness/app_server.ts`; since 2026-12-08 in [agents/codex.ts](../src/main/coding/agents/codex.ts)). Changes:

- Launch arguments come from the manifest.
- On `fileChange` completion, the adapter reads the item's changes, so `changedFiles` can be
  filled. `HarnessEvent` gets an optional `paths` field.
- `item/tool/requestUserInput` is reported as a question, not answered with empty input.

### `acp` (new)

`src/main/coding/harness/acp.ts`, implementing `CodingHarness` over the existing JSON-RPC transport.
`rpc.ts` gets an option for the `"jsonrpc": "2.0"` field, a per-request timeout (none for
`session/prompt`, which only answers when the turn ends; it is bound to the abort signal instead),
and keeps the JSON-RPC `error.code` so `auth_required` can be detected.

| Step         | Behaviour                                                                          |
| ------------ | ---------------------------------------------------------------------------------- |
| Start        | `initialize` with `protocolVersion: 1` and no `fs` or `terminal` client capabilities, so the agent uses its own tools in the folder |
| Sign in      | `authenticate` for methods of type `agent`. Harnesses that offer only terminal sign-in are listed as "sign in outside the app" until the terminal panel (area 14) exists |
| New session  | `session/new` with the absolute folder and no MCP servers                          |
| Resume       | `session/resume` when advertised. Otherwise `session/load`, dropping every update that arrives before its response, because load replays the whole history. Otherwise a new session, and the result says so |
| Prompt       | `session/prompt` with one text block; the turn ends on its stop reason             |
| Updates      | Message chunks → text, thought chunks → thinking (optional), `tool_call` / `tool_call_update` → tool events, with diffs and locations feeding `changedFiles`. Unknown update kinds are ignored |
| Permissions  | To decline: the first `reject_once` option, else `reject_always`. To allow (Ask after the user allows, or Auto): only `allow_once`, and decline if there is none |
| Cancel       | The `session/cancel` notification, every pending permission answered `cancelled`, then the process tree is stopped |

No session modes are set: the protocol is replacing them with config options. The official ACP SDK
is not added unless the hand-written framing proves insufficient.

## Security

Kucedr's location rules only reach the folder a harness starts in. Inside that folder the harness
uses its own tools. Codex's sandbox reads the whole disk by default, depends on the platform
(bubblewrap on Linux), and most ACP agents have none. Copilot in ACP mode reportedly never asks for
permission. So:

- **Every harness runs inside Kucedr's sandbox** (`ExecSandbox.wrap`), like bash: protected reads
  denied (`~/.ssh`, credentials, app data and, with [WORKSPACES.md](WORKSPACES.md), other workspaces),
  protected writes denied, writes limited to the session folder, the environment allowlist, and
  process-tree kill. Network stays open, because the harness calls its own model. Codex's own
  sandbox is turned off inside it on macOS, because two sandboxes cannot nest there. This is the
  same rule set the main agent follows, so it covers 20.2 in both permission modes.
- **`review: true`** uses the sandbox's read-only mode, so it holds even for agents that never ask
  and in Auto.
- **Folder check on `start`:** the tool declares `write` and `exec` on the folder. Inside the
  workspace or a trusted location it runs without a card. Elsewhere it shows the approval card in
  chat. A folder that is broad (home, root) or contains a protected root is denied, not just
  carded: a card cannot replace the sandbox's write blocks.
- **Permission mode belongs to the user.** No tool field, prompt text or harness output can switch
  a session to Auto. A model that can lift its own sub-agent's approvals has no boundary.
- **Credentials:** `~/.kucedr/coder` (every harness home) is added to the protected reads, so the
  main agent's bash can't read harness sign-ins. API keys go through the protocol where it supports
  that (Codex does). Where only an environment variable works (`apiKeyEnv`), Settings > Coding says that
  commands the harness runs can see the key.
- **Privacy Mode** blocks every harness (`requireUnrestrictedNetwork`), and the tool says so. The
  mode is switched off since 2026-12-04.
- **Budget:** a session doesn't count as a paid call. The harness spends the user's own
  subscription or key, and the card shows the harness name. Each wake turn is one normal model call.

## Interface

- **Activity page** (above), new.
- **Tool card:** `coding` is added to `tool-label.ts` and `tool.tsx`, reusing `DelegationOutput`
  with a heading prop (it says "Subagent result" today) and changed files shown as file chips. A
  running session's card links to its Activity row.
- **Session result card** in the chat for the wake turn, the same component with the session's
  final summary.
- **Approval card:** the existing one, with the harness name and the request's summary.
- **Settings > Tools:** listed under coordination next to `subagent`, with Allow, Ask and Deny.
- **Settings > Coding:** the harness list with Connect and Disconnect and the Ask/Auto choice,
  reusing the coding page's connect code and the existing `ipc/coder.ts` flow. It shows "not
  installed" with the manifest's install hint, "sign in outside the app" where needed, and whether
  the harness uses its own home. This entry loses its "coming soon" mark.

## Workspaces

With [WORKSPACES.md](WORKSPACES.md), the tool's default folder is the run's workspace files folder, and
the protected reads come from the run's workspace. Harness homes and Coder sessions live under the
workspace root (`<root>/coder`), so sign-ins and harness threads stay per workspace. For the default
workspace that is today's `~/.kucedr/coder`. The Activity page shows the current window's workspace.

## Alternatives considered

**A coding chat** ([CODING_CHAT.md](CODING_CHAT.md)): a second chat kind talking to the harness
directly. Dropped 2026-12-04: two chat kinds to build and explain, and the harness loses the main
agent's memory, skills and tools around it.

**One blocking call per turn** (this plan before 2026-12-04): simpler, but a long job ties up the
run, needs a timeout and resume dance, and can't be steered or watched.

**Run the harness's headless CLI through bash.** Bash already has a `pty` option for coding
agents and gives the same sandbox. It loses structured events, resumable sessions, in-run approvals
and the changed-file list, and every harness has a different output format.

**One tool per harness or per action.** More prompt and schema cost for the same thing, and
harness names would leak into tool IDs.

## Harness notes

Checked 2026-11-26 from public docs and third-party adapters, not from running the binaries. Each
harness needs a bundled manifest before it is offered. All are user-installed except Codex.

| Harness       | Executable     | Protocol                                   | Sign-in                                   | Steer | Notes |
| ------------- | -------------- | ------------------------------------------ | ----------------------------------------- | ----- | ----- |
| Claude        | `claude`       | `acp` through `claude-agent-acp`; steering needs the CLI's own `stream-json` input and output | API key, Bedrock or Vertex | Yes | Anthropic does not allow third-party apps to offer claude.ai sign-in. Must not be named "Claude Code" |
| Codex         | `codex`        | `app-server`                               | ChatGPT account, API key or model provider | Yes | Bundled today. Steering through the app-server protocol, not yet confirmed |
| OpenCode      | `opencode`     | `acp` (`opencode acp`)                     | Configured inside OpenCode                | No    | Check the license before shipping a manifest |
| Cursor        | `cursor-agent` | `acp` (`agent acp`)                        | `agent login`, `CURSOR_API_KEY`           | No    | The docs now name the binary `agent`; the manifest checks both. Older builds lack `acp` |
| Antigravity   | `agy` ≥ 1.5.0  | `acp` (`agy acp`)                          | Keyring and Google sign-in (terminal)     | No    | A forum thread reports that wrapping `agy` in third-party apps is not supported on consumer plans. Confirm before shipping |
| Grok Build    | `grok`         | `acp` (`grok agent stdio`)                 | `grok login`, `XAI_API_KEY`               | No    | ACP conformance not confirmed |
| Devin CLI     | `devin`        | `acp` (`devin acp`)                        | `devin auth login`, `WINDSURF_API_KEY`    | No    | Reportedly advertises only a browser auth method in ACP and ignores stored CLI credentials |
| Pi            | `pi`           | `acp` through `pi-acp`; steering needs Pi's own RPC mode | Subscription login or API key | Yes | Sign-in is terminal only. Pi's RPC mode has no approvals |
| Oh My Pi      | `omp`          | `acp` (`omp acp`)                          | Configured inside Oh My Pi                | No    | Permission prompts map to `session/request_permission` |
| Factory Droid | `droid`        | `droid exec` with `stream-jsonrpc` input and output; ACP not confirmed | Device pairing, `FACTORY_API_KEY` | No | May need a third adapter if native ACP isn't official |

Eight of the ten work over `acp`. Steering an active turn (`send` while running, roadmap 20.9) is not part of ACP, so it
needs each harness's own protocol: Codex's `app-server`, Claude's `stream-json` and Pi's RPC mode.
Aider has no protocol and is not covered.

## Implementation order

1. **Launch shape and sandbox.** Generic manifest fields (bundled manifests only, validated),
   Codex flags moved to its manifest, `EnvironmentManager` for lookup and spawn environment,
   harnesses launched inside `ExecSandbox`, detached and tracked for process-tree stop,
   `~/.kucedr/coder` protected, per-request timeouts and error codes in `rpc.ts` → verify: a Codex
   turn through `Coder` still works; a harness asked to read `~/.ssh` or a protected app file is
   denied; stopping a turn also stops a child process the harness started; `grep` finds no launch
   flags in `rpc.ts`.
2. **The tool with Codex, polling only.** `Coder` sessions owned by the chat, the `coding` tool and
   its six actions, background by default with `wait`, the per-folder guard, `changedFiles`, the
   availability check, registration, card label and icon. Permission requests are declined and
   listed in `declined` until step 5 → verify with a mock model and a fake app-server harness:
   `start` returns at once; `status` shows new events; `wait: true` returns on the turn's end or at
   510 s with the session still running; a second `start` in the same folder is refused; Stop kills
   the process tree; another chat can't see the session; the tool is absent in voice, tasks,
   read-only modes and subagents.
3. **Remove the coding page** (20.1): `src/renderer/src/pages/code`, the `code/*` routes and the
   strings only it used; Settings > Coding keeps the harness list → verify: the app builds, Settings >
   Code connects Codex, nothing imports the old page.
4. **Activity page** (3.36): Running and Recent, Stop, Open chat, View log → verify: a session shows
   up live, Stop from the page ends it, the log matches the journal.
5. **Ask and Auto** (20.8): pending approvals in Activity, the chat and a notification, the first
   answer wins; Auto launches without approvals → verify: in Ask the harness waits, Allow continues,
   Deny declines, Stop answers `cancelled`; in Auto nothing is asked and a write outside the folder
   is still blocked; no tool input changes the mode.
6. **Wake turn** (20.11): session events, the result card, the event-started run → verify: a
   finished session adds a card and an agent reply to its chat while the user is in another chat;
   a chat that is running gets it after the run; a deleted chat gets nothing; a question wakes the
   agent, a permission request does not.
7. **Steer** (20.9): `send` on a running Codex session → verify: the correction reaches the running
   turn; on a harness that can't steer, `send` is refused with the reason.
8. **The `acp` adapter and harness manifests** (20.5) → verify with a fake ACP agent: initialize,
   new session, resume and load (no replayed history in the result), prompt, updates, unknown
   update kinds, permission options without a once-variant, cancel, and `auth_required`. A real
   harness is checked only with the user's go-ahead.

## Open decisions

Each has a recommendation, used above unless changed:

- **Bundled vs user-installed harnesses.** Recommended: only Codex bundled; other harnesses are
  installed by the user and found on `PATH`, with their manifests shipped in the app. As built: Cline and
  Pi run from their SDKs in the app; Claude, Codex (since 2026-12-15) and OpenCode from the user's
  installed programs.
- **Own home or the user's.** Recommended: per manifest. Use a separate home where the harness
  supports it, so the user's own auto-approve settings don't apply inside Kucedr; otherwise say that
  they do.
- **Default tool permission.** Recommended: Allow inside the workspace, like bash. Make Ask the
  default only after [PERMISSIONS_AGENTS.md](PERMISSIONS_AGENTS.md) finding 1 (Ask skips location
  blocks) is fixed.
- **Scheduled tasks.** Recommended: excluded in version 1. Nobody is there to answer requests, and
  a scheduled agent changing repositories needs its own decision.
- **Wake turn cost.** Recommended: always wake. The cheaper option, a result card with no agent
  reply, leaves the user to read and act on it.

## Built 2026-12-04

- `CodingSessions` ([background.ts](../src/main/coding/background.ts)) and the `coding` tool, with the
  Activity page (`src/renderer/src/pages/activity`, since the same day a popover in the navigation bar), Settings > Coding
  (`src/renderer/src/pages/settings/pages/coding`), Ask approvals with an OS notification, and the wake
  turn (`onSettled` in [bootstrap.ts](../src/main/bootstrap.ts), an internal message to `Agent.send`,
  and `agent:run-started` so an open chat shows the reply live).
- The coding page and its seven renderer tests are removed. Its main-process IPC (projects, files,
  markdown, layout, sessions) is now unused by the renderer and still registered.
- Not built: the approval card in the chat (approvals are on the Activity page and in the OS
  notification only), the session result card (the wake turn's reply stands in for it), `coding` in
  Settings > Tools, Auto (hidden until step 1), and recent sessions surviving a restart (the Activity
  page lists this run's sessions, at most 20 finished). Built since: Auto as Full access and sessions kept over a
  restart (2026-12-07), approvals in a bot's chat (2026-12-13).

## ACP built 2026-12-04

- `harness/acp.ts` (removed later the same day, when the agents moved to SDKs) uses the official `@agentclientprotocol/sdk`, pinned
  to 2.8.0, instead of hand-written framing. It speaks stable ACP v1: `initialize` without file or
  terminal capabilities, `session/new`, `session/load` (replayed updates dropped), `session/prompt`,
  `session/cancel`; permission requests go through Ask and pick `allow_once` or a reject option;
  read-only sessions reject without asking.
- The agents come from the ACP registry: `acp_agents.ts` holds
  Claude Agent, OpenCode, Cline, Cursor, Factory Droid and Oh My Pi with their command, arguments, any fixed environment and install hint. Oh My Pi is not in
  the registry; its `omp acp` comes from its README. Only agents the user
  installed run: the command is looked up on the login-shell `PATH`, and nothing is downloaded with
  `npx`. Sign-in stays in each agent's own CLI; Settings > Coding shows Installed or the install
  command.
- `CodingHarnessEntry` no longer carries a catalog model: manifest harnesses and ACP agents share
  `protocol`, `harness` or `launch`, `authentication` and `default`.
- Jest cannot load the ESM-only SDK, so main tests map it to `tests/mocks/acp-sdk.ts`, like chokidar
  and archiver.
- Antigravity is left out: Google staff on its forum say that running `agy` from a third-party app
  under a personal sign-in breaks section 6 of its terms and can suspend the account; the supported
  route is its Python SDK with an API key.
- Devin removed 2026-12-04 at the owner's request.
- Grok Build removed 2026-12-04: it has no agent SDK, only its CLI and ACP; Cursor, which has one
  (`@cursor/sdk`), stays.
- SDKs checked 2026-12-04: Codex, Claude Agent, OpenCode, Cline, Pi, Factory Droid and Devin publish
  one; Cursor, Grok Build and Oh My Pi offer only their CLI and ACP. ACP covers every agent above, so
  no SDK is added. The Claude Agent SDK (streaming input with `interrupt()` and `canUseTool`) is the
  candidate for steering Claude (20.9).
- Not built: Pi's own RPC mode for steering, `authenticate` for agent sign-in methods, and steering.

## Session control built 2026-12-08

The harnesses are now Codex, Claude, Pi and Cline, each run through its own SDK or protocol in a
utility process per turn ([agents](../src/main/coding/agents)). The ACP adapter and the Codex SDK
are gone.

- **Only through the `agent` tool.** The IPC that ran a harness turn or changed its sessions outside
  the tool is removed (`coding:send`, `coding:cancel`, `coding:response`, `coder:interaction:respond`,
  `coder:sessions:settings`, `coding:sessions:*`), and so is the rest of the old coding page's API
  (projects, files, Markdown, instructions, layout) with the code only it used. Settings > Coding
  keeps sign-in, model, effort and full access; Activity keeps Allow, Deny, Stop and resume.
- **Own folders.** Each harness keeps its settings and sessions under Kucedr's data, never in the
  user's own: `CLAUDE_CONFIG_DIR`, `CODEX_HOME`, Pi's agent folder, and `CLINE_DIR` for Cline, which
  otherwise reads and writes `~/.cline`.
- **Actions:** `agents`, `models`, `start` (with `model` and `effort`), `status`, `send`, `stop`,
  `sessions`, `log` and `delete`. A `model` is checked against the agent's `models` before start.
- **Steer:** `send` on a running session hands the text to the turn: Codex `turn/steer`, Claude
  streaming input, Pi `steer`, Cline's pending user message. The worker reports whether the agent
  took it; one that comes as the turn ends is refused, and `send` then waits for the turn to end and
  runs the text as the next turn. The session log shows a taken correction as a user message.
- **Codex** runs over the `codex app-server` of the program installed here (a bundled, pinned one until
  2026-12-15), with its experimental API. Ask: a permission profile of Kucedr's own that
  extends `:workspace` and denies the places with keys and sign-ins, with the `on-request` policy. The
  sandbox refuses a write outside the folder or the network, and the model then asks for that one command
  (`exec_permission_approvals`, which Codex 0.179 still marks as under development); without that switch
  an approved command would run without the network. Read only: the same with `:read-only`; what the model
  asks for is declined at once. `sandbox` is not sent, because Codex then ignores the profile. On Windows
  Kucedr first asks Codex whether its sandbox is ready and runs one empty command under the profile. If either
  fails, as with the older `unelevated` sandbox, the turn uses the `workspace-write` or `read-only` sandbox with
  the granular policy, and no place is closed. Full access: `danger-full-access`, never asks. Questions (`requestUserInput`) go to the chat agent. The effort
  is mapped to the nearest level the model supports, and the model list comes from `model/list`.
  Every folder from the repository's root to the session's is marked untrusted, so Codex runs no MCP server or
  hook of a repository's `.codex`; Codex skips `AGENTS.md` in such a folder, so Kucedr reads those files, up to
  32 KB, and sends their text with each turn. Stopping a goal clears it, whichever way Codex was installed.
- **Claude** gets Claude Code's own system prompt (the `claude_code` preset: without one the SDK
  sends an empty prompt) and the project's `CLAUDE.md` files read as text, up to the home folder.
  Project settings, hooks and permission rules stay off. `AskUserQuestion` is reported as a question,
  answered in the bot's chat when the user is there (since 2026-12-13) and declined otherwise. The run ends when Claude reports idle with nothing left to read: the conversation is
  closed then, because its CLI would otherwise wait up to ten minutes for a background shell. Its
  tools are set by Kucedr: the coding ones (read, search, edit, write, bash, subagents, tasks, web);
  Workflow, ScheduleWakeup, worktrees and the like start work Kucedr cannot see or end. Commands run
  in bash with the login environment Kucedr resolved, since snapshotting the user's zsh config cost
  about ten seconds a turn. Following Anthropic's branding rules, it is described as Claude Agent,
  not Claude Code.
- **Cline** has no `ask_question` tool: it asks in its reply, which the chat agent reads. A command
  it reports with `success: false` is logged as failed.
- **Stop** ends the turn and every process the harness started; so does the end of every turn. The
  commands go first (`reap` in the worker): once a CLI or server exits, what it was running belongs to
  the system and could no longer be found. The process tree is ended last (`harness/tree.ts`).
- **Delete** removes a session that is not running, its log, and the harness's own copy (Codex
  `thread/delete`, Claude `deleteSession`, Pi and Cline session files). When the harness is gone or cannot
  delete its copy, that is logged and the rest is deleted all the same.
- Checked 2026-12-08 and 2026-12-09 outside the app, each adapter driving its real program: Pi with
  live models; Codex's app-server with a live model, then against a scripted Responses API; the Claude
  CLI against a scripted Messages API; Cline's SDK against a scripted chat completions API. For each:
  a turn with an approval (allowed and declined for Codex), a correction taken mid-turn and one
  refused after the end, Stop with no process left, read only, resume and delete. Also Claude's
  system prompt (preset and `CLAUDE.md`) and tool list, AskUserQuestion, a background shell ending
  with the turn, and the user's `~/.cline` and `~/.pi` left untouched. On 2026-12-09 the whole path
  also ran inside Electron for Claude, Codex and Cline: `CodingSessions` (the agent tool's calls),
  `Coder`, `SdkHarness`, a utility process running the built `coder.js`, and the real program against
  a scripted model. Not yet run with a live model: Claude and Cline (no API key or sign-in here) and
  Codex after the move to the granular policy (its account had reached its usage limit).

## Orchestration built 2026-12-10

The chat agent distributes work over the coding agents, every session is tracked, and the user
controls each one from Activity.

- **Queue.** A turn whose folder or git repository is held by another running session gets status
  `queued` and starts by itself when that turn ends, oldest session first; `waitsFor` names the
  session ahead. This covers `start` and `send` to an idle session. `send` to a queued session adds
  the text to the waiting turn. `stop` takes it out of the queue, and Continue or `send` puts it
  back. After a restart a queued session keeps its place and starts once its folder is free. A bot's
  sessions share the workspace's files and never queue (since 2026-12-14). There is no limit on how many sessions run at once.
- **Distribution.** The `agent` tool is loaded in every main chat with a signed-in agent, no longer
  found through `tool_search`. Its description tells the model to split a job into independent
  tasks, one session each, and to spread them using `running`, the count of sessions each agent
  has running in every workspace, which `agents` now returns. The model picks the agent; the code
  does not.
- **Tracking.** Each session records `lastEventAt`, the time of its last event of any kind, in its
  summary and in Activity. Streamed output refreshes Activity at most every five seconds.
- **Stop.** The tool's `stop` returns once the turn has ended (at most five seconds), so its
  summary is the final one, and takes `sessionIds` to stop several.
- **Activity.** The popover's agent rows show the model, usage, last activity and what a queued
  session waits for, with Stop all, Stop, Continue, Delete and Details. Details opens the session's
  log and changed files with a message box: the message steers a running session or starts the
  next turn of a stopped or finished one (`coding:activity:send`, `coding:activity:delete`).
  Since 2026-12-23 a bot's session has Continue and the message box only while its turn runs: a turn
  started here was none of the bot's, had none of the app's tools and reached no chat.
- Known gaps: a read-only session started later can run before a queued writing one; a queue
  behind a session that waits for the user waits with it; queued sessions of a deleted chat still
  start.
- Checked 2026-12-10 outside the app: the registry against a fake `Coder` (queue order, wake for
  each session, stop and continue of a queued session, a start that fails when its turn comes,
  `status` with `wait` on a queued session) and the Activity rows and dialog rendered with a fake
  bridge. Not run in the app, and not with a real agent. Whether a harness's processes end when the
  app quits mid-turn is not checked: the stop is not awaited at quit.

## OpenCode built 2026-12-16

OpenCode is a fifth harness, run through `@opencode-ai/sdk` ([agents/opencode.ts](../src/main/coding/agents/opencode.ts))
and as the program of a bot's terminal ([terminal/opencode.ts](../src/main/terminal/opencode.ts)).

- **OpenCode 1.** Version 2 has another API and other options, and the SDK has no release for it: a turn, the model
  list and a terminal bot then end with a message that says version 1 is needed.
- **The user's own OpenCode.** Unlike the other harnesses, it shares the sign-ins, settings and sessions of the
  installed `opencode` command, as the OpenCode plugin did on 2026-12-04: sign-in in Settings > Coding writes
  OpenCode's own `auth.json` through its server, and its free OpenCode Zen models count as signed in. Moving its
  data under Kucedr's would take the XDG folders, which every command the agent runs inherits.
- **Server.** Each turn or call starts `opencode serve` on a free local port with a password of its own; the SDK
  client talks to it. The SDK's own server start is not used: a shell holds the server and ends it when the
  worker closes the shell's input, so a worker killed at any moment leaves no server behind (not on Windows).
  A folder's `opencode.json` and `.opencode` stay off (`OPENCODE_DISABLE_PROJECT_CONFIG`); its AGENTS.md, or
  else CLAUDE.md, of every folder up to the home folder go in as instructions. OpenCode 1.19 runs the plugins in
  them all the same, so a run that asks, plans or only reads does not start in a folder that has some, and says so.
- **Permissions** are the session's own rules, which come after OpenCode's and the user's: read only and plan
  keep only the reading tools, full access allows everything, Ask asks Kucedr for every other tool. A subagent has
  a session of its own, which takes over only what these rules deny, and what the user's settings allow after their
  rule for all tools, or give to one agent, comes after Kucedr's. So a run that asks looks at the rules of every agent
  first, and starts OpenCode again with `ask` for each tool that would run unasked; an agent's other rules stay. A refusal
  carries a reason, so OpenCode goes on without the tool. OpenCode's questions go to the chat or are answered
  that nobody can answer. Effort is the model's nearest variant. A correction is one more message, which
  OpenCode takes at its next step; the turn ends at the session's idle, two seconds later when a correction
  was still on its way.
- **Bots' terminals** get the bot's prompt as an instructions file only the user can read, a plugin that reports
  turns, permission waits and questions to the hook server and adds changed notes to a message, effort as the
  agent's variant, Ask as `ask` for edits, commands and the web, and the notes folder outside the project
  allowed. A chat resumes its session only when OpenCode's database has it, since OpenCode refuses to start on
  one it lacks.
- **OpenCode 2** (checked 2026-12-23 with 2.6.7 in a terminal): it has no `--model` and `--agent`, so the model goes
  in with the settings and a plan is kept by the permissions alone; it does not load the app's plugin, so turns,
  waits and the bot's memory notes do not reach the app or it, and a bot cannot open such a terminal itself. The
  SDK speaks to 1.x only, so a bot's chat on it is refused with that reason, and Settings > Coding says so
  (`coding/opencode.ts`).
- **Limits.** OpenCode waits for a usage limit by itself, for hours when a plan is used up. The chat is told, and
  the turn ends when its waits add up to more than five minutes. A subagent has a session of its own: its limits and
  requests count for the turn too, also those of one the agent goes on with.
- Checked outside the app against the installed opencode 1.15.12 and a scripted model: every mode, approvals,
  corrections, stop, questions, provider errors, API-key sign-in and sign-out, an OAuth start cancelled, the
  real terminal launch with the hook server in a PTY, and workers killed during the server's start. Not run in
  the app.

## Bots on coding agents, fixed 2026-12-23

Found by an audit of all bots and checked by reading and typecheck, most of it not with a real agent.

- **Session and folder.** A chat's session is bound to its agent and folder. When the bot gets another agent or
  another folder, the chat starts over there. Clear, Delete and such a change also work when the agent can no
  longer delete its own copy. Claude's sessions are kept until the chat is deleted (`cleanupPeriodDays`; its
  default deletes one that rested for 30 days).
- **Model and effort.** Picking Default goes back to the agent's default model in a chat that had another. Cline
  and Pi refuse a model they no longer have, in place of another one of their own. An effort becomes the nearest
  one the model has (`coding/agents/nearest.ts`), for Cline too, which had ignored it.
- **Plan mode** on Claude and Codex changes nothing and runs only commands that read, whatever the bot may do unasked.
- **Cline** gets the folder it works in, opens pictures, stops after as many failed turns in a row as its Retries
  say (six when not set), and shortens its conversation when the model's context is full
  (`coding/agents/shorten.ts`): what the user wrote and the newest rest stay, of what came before only what the
  agent said. The results of its last calls always stay, cut in the middle when they are too long. Its worktree
  stays when its chat is cleared while it holds changes that are not committed or commits on no branch. A folder that
  git ignores gets none, nor one in which it ignores new files that it would take at the root of the repository, since
  git would not see what is made there.
- **Requests** of a turn go to the chat that handed the work over one at a time, and name the page, search or
  notebook they are for.
- **Pictures with a goal** are refused on Codex, which drops them.

## Known limitations

- Until step 1, harnesses run with their own sandbox only (Codex: `workspace-write`).
- A coding session's turn has no time limit, so a request left unanswered waits until the user
  answers or stops the session. A read-only session's turn is stopped after 30 minutes
  (`CodingSessions`).
- Sessions do not survive a quit that goes ahead, a bot's turn apart; a stored session can be resumed
  with `send`.
- Codex in Ask mode runs commands inside its sandbox without asking, and that sandbox reads the disk
  except the places where Kucedr keeps keys and sign-ins (on Windows only with Codex's `elevated` sandbox); it asks when the model
  wants more access.
