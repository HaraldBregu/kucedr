# Agent runtime

The agent runtime is the part of the main process that turns a message into an answer. It queues the run, builds the system prompt, calls the model, runs the tools the model asks for, and stores what happened. Users meet it as the reply that streams into a chat, the **Stop generation** button, the follow-up queue, the retry and budget notices, and the summary line of a long chat. This page is for developers who change the runtime or want to know why a run behaved as it did.

The words used here: a **chat** is a stored conversation, a **run** is the work one message starts, and a **turn** is one model call inside a run together with the tool calls it asked for.

## What you get

- **One loop for every chat on a model.** Main chats, background tasks, subagents and the chats of bots all run through the same loop in `src/main/agent/runner/run_stream.ts`.
- **Several chats at once.** One run per chat, three runs on a model at a time, and the user's own chats ahead of background work.
- **Fixed limits.** Every run on a model has ceilings on turns, tool calls, paid calls and tool output. The user can add budgets for model turns and tokens.
- **Follow-ups.** Messages typed while a run works are handed to the model at its next pause, without stopping the work.
- **Stop, retries and readable failures.** A stopped or failed run still ends with a stored record and a stop reason.
- **Long chats keep working.** The history is cut to fit the model before every call, and a long chat is summarized automatically or on request.
- **A record on disk.** Each chat is a folder with its messages, its settings, its last system prompt and a run log of figures.
- **Replay.** A window that opens a chat in the middle of a run gets the events so far and continues live.

## A run from message to answer

1. **Send.** A window calls the IPC channel `agent:send` with the message and its options (chat id, attachments, effort). The handler picks the engine that owns the chat: the bots' engine when the chat's `info.json` names a bot, otherwise the main agent (`EveryChat.of` in `src/main/chats.ts`). Both engines extend the class `Chats` in `src/main/agent/chats.ts`, so the rules on this page hold for both. What the bots add is in [BOTS.md](BOTS.md).
2. **Admission.** `Chats.dispatch` checks that the folder of the workspace exists (for every workspace but the default one), resolves the chat id, and chooses the model: the option of the call, then the model saved on the chat, then the default of **Settings › Chat** (`/settings/agent`). It registers the run with status `queued`. A run id that is already at work is refused. The pick of a new chat is saved in its `info.json`.
3. **Queue.** The run waits for its turn (see the next section).
4. **Plan.** When the turn comes, the engine's `plan` decides what answers: the model loop or a coding agent, which tools of its own the engine adds, which memory is read and which budget applies. `init` loads the stored messages, takes the chat's lease, and adds the user message. A message with attachments is held in memory until the first model call has accepted it.
5. **Setup.** `stream` waits for the account sign-in when the provider is the Kucedr account, builds the tool list, loads the MCP tools, applies the skills pinned in the chat, and emits `run_started`; then it reads memory and builds the run context.
6. **Turns.** The loop calls the model, runs the tools, and repeats until the model answers without a tool call or a limit ends the run.
7. **End.** `settle` in `src/main/agent/runner/settle.ts` makes sure a started run ends with a `run_finished` event that carries the stop reason, also after an error. After the run, memory capture gets the new messages (not for an anonymous chat), messages still held are saved, the lease is released, and the run leaves the registry.

A main chat sent from a window with no usable provider or model fails at step 4 with "The model provider "…" is not installed or has no API key. Choose another model." or "Agent requires a configured provider and model.".

**Attachments.** At step 4 the files of the message are checked against what the model takes. Images (JPEG, PNG, WebP, GIF) and PDFs are recognised by their first bytes and must match the attachment rules of the model's catalogue entry; text files with a known extension must be valid UTF-8 and go into the message between `--- BEGIN UPLOADED CONTENT ---` and `--- END UPLOADED CONTENT ---`; anything else stops the run with an error. A chat on a coding agent takes text files, images up to 5 MiB and, when the agent reads them, PDFs up to 32 MiB. In a later turn on a model that does not take an earlier attachment, the model gets the placeholder "[Historical attachment unavailable for this model: …]" in its place. The composer side is in [ui/HOME.md](ui/HOME.md).

## Several chats at once

Each engine has its own queue (`AgentRunScheduler` in `src/main/agent/agent_scheduler.ts`), so the main agent and the bots never take each other's turns. The locks on files and on chats are shared, because both write the same ones.

| What                                                         | Limit                                |
| ------------------------------------------------------------ | ------------------------------------ |
| Runs in one chat                                             | 1 at a time; a second one waits      |
| Runs on a model at once, main agent                          | 3                                    |
| Runs on a coding agent at once, main agent                   | 3, a separate set                    |
| Extra place for a chat while a background task holds a place | 1                                    |
| Runs at once in the bots' engine                             | 8 on a model and 8 on a coding agent |
| Model calls at once per provider, per engine                 | 9                                    |
| Subagents at once, per engine                                | 9                                    |

- **Priority.** A chat run has priority `high`, a background task `low`. The highest priority starts first, the oldest first among equals. After three starts of a higher priority in a row, a waiting lower one goes next, so background work is never starved.
- **The extra place.** A `high` run gets one more place while a `low` run holds one. In the coding set, a task on a coding agent is not counted against a chat at all.
- **Waiting for the user takes no place.** A run that shows an approval or a question gives its place up until it is answered.
- **Chat operations.** Rename, pin, move, categorize, archive, edit, rate, clear and delete go through the same per-chat queue. They wait only for the run in that chat and take no place. Manual compaction also queues per chat, and takes a place because it calls a model.
- **Subagents** do not pass the queue. They run inside the turn of their parent and are bounded by the two limiters above.
- **Queue delays** are written to the run log as `run_queue_metrics` (wait for a place) and `provider_queue_metrics` (wait for a provider).

While a run waits for a place its record has status `queued`; `agent:list-sessions` reports this as `runStatus`. It also reports what a chat waits on the user for in `needs`. The home sidebar shows the same working mark for a chat whose run is queued, at work or waiting for the user; `needs` is shown in the chat lists of bots.

## The turn loop

Each turn does this, in order:

1. Read the profile documents again and rebuild the system prompt, but only when the tools, the listed tools, the profile or the MCP servers changed since the last turn.
2. Prepare the history for the model: a stored summary replaces what it covers, reports the app saved in the chat go in as internal messages, attachments are fitted to the model, and the text of loaded skills is put at its fixed place.
3. Call the model once (`src/main/agent/runner/run_model_turn.ts`): fit the context, compact when it is nearly full, run the `PRE_MODEL_TURN` hooks, check the run budget, wait for a provider place, stream the reply, run the `POST_MODEL_TURN` hooks.
4. When the reply has no tool call, store it. If follow-ups wait, add them and go on; otherwise emit `run_finished`.
5. When the reply has tool calls, store it, check the limits, run the calls, store the results, add waiting follow-ups, and start the next turn.

A chat streams by default. Background tasks ask for the whole answer at once (`streaming: false`), and the model adapter then collects the reply before it passes it on.

**A missing final answer.** An empty reply adds the note "The previous model response was empty. Answer the user now." and one more turn. On a turn that must be the final answer, tool calls are skipped with "Final answer required; this action was not executed."; the model gets one more try, sent without tools, and then the run fails with "Agent did not produce a non-empty final answer without tool calls.". A reply cut at the output limit is stored as cut off. A reply that reaches the output limit before any text or tool call fails with "The model reached its output limit before writing an answer. Lower the effort or choose a model with a larger output limit.".

### Events

The loop is written as async generators that yield runtime events. `runtimeEventToAgentEvents` maps them to the events a window receives on `agent:response`. Each carries `agentId`, `runId` and a sequence number `seq` that counts up within the run.

| Event                                                                            | Meaning                                                                                             |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `run_started`                                                                    | The run began; carries the chat id and the loaded skills                                            |
| `run_state`                                                                      | `thinking`, `awaiting_input` or `error` (with the error text)                                       |
| `model_selected`                                                                 | Model and effort of the call that just started                                                      |
| `context_usage`                                                                  | Estimated input tokens against the model's context window                                           |
| `text_delta`                                                                     | A piece of the reply                                                                                |
| `tool_call_start`, `tool_call_args_delta`, `tool_call_input`, `tool_call_result` | A tool call from its first token to its result                                                      |
| `tool_permission_request`, `tool_permission_result`                              | An approval card and its end                                                                        |
| `user_input_request`, `user_input_result`                                        | A question card and its answer                                                                      |
| `capability_resolution_start`, `capability_resolution_result`                    | A `tool_search` call and the tools it loaded                                                        |
| `subagent_progress`                                                              | Where the subagents of a call are                                                                   |
| `follow_up`                                                                      | A queued follow-up was taken into the run                                                           |
| `history_compacted`                                                              | The earlier part was summarized; carries the summary                                                |
| `model_retry`                                                                    | A failed model call is tried again (`attempt` of `attempts`)                                        |
| `run_budget_warning`                                                             | 80 % of a run budget is used                                                                        |
| `model_usage`                                                                    | Token use of one model call                                                                         |
| `run_finished`                                                                   | The end, with `stopReason`, `outputChars`, `usage`, and `unsaved` when the messages were not stored |

Events go to the window that sent the run. `agent:send` also resolves with the final text for its caller.

## Tool calls of one turn

When the model asks for several tools in one reply, `runToolCalls` takes them in the order asked. Calls next to each other whose tools are marked read-only run at the same time, and their events are interleaved. Everything else runs one after another. `ask`, `subagent`, `skill` and `tool_search` always run alone, even when read-only.

- Calls that touch the same file or folder wait for each other through a keyed lock, also across chats and across the two engines.
- The batch stops on Stop and on an MCP authorization that is needed. After a workspace switch the remaining calls of the turn are skipped with "Not run: it came after the workspace switch. Call it again where it belongs if it is still needed.".
- Every call passes the same pipeline in `src/main/agent/runner/run_tool_call.ts`: existence, valid input, permission, budget, `PRE_TOOL_USE` hooks, lock, the tool's own time limit, run, output limit, `POST_TOOL_USE` hooks. The tools and their limits are in [TOOLS.md](TOOLS.md), approvals and folder rules in [PERMISSIONS.md](PERMISSIONS.md).

A run can wait for the user in four ways. While it waits it holds no place in the queue and its time limit is switched off.

| Waiting for                    | Expires after |
| ------------------------------ | ------------- |
| Approval of a tool call        | 120 seconds   |
| A question from the `ask` tool | 10 minutes    |
| The run budget question        | 10 minutes    |
| Authorization of an MCP server | 7 days        |

## Limits of a run

### Fixed limits

These apply to every run on a model and cannot be changed in the app.

| Limit                                            | Value                                                                   | At the limit                                                                                   |
| ------------------------------------------------ | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Turns (model calls of the loop)                  | 100                                                                     | Remaining calls are skipped with "Turn limit reached; …", then one final turn without tool use |
| Tool calls                                       | 100                                                                     | Remaining calls are skipped with "Execution budget exhausted; …", then one final turn          |
| Paid tool calls (video, sound, model operations) | 3                                                                       | Same as tool calls                                                                             |
| Tool output in total                             | 2,000,000 bytes                                                         | Same as tool calls                                                                             |
| One tool result                                  | The tool's own cap, 200,000 bytes by default and 64 KiB for an MCP tool | Head and tail are kept around "[tool output truncated]"                                        |
| Time without activity                            | 11 minutes                                                              | The run ends with "Run timed out."                                                             |

- **Warning before the end.** Once per run, when 10 or fewer tool calls or 5 or fewer turns are left, the model is told: "This run is close to its end: … Stop gathering and finish now: write what must be saved, then answer.".
- **The time limit** restarts on every event and on every sign of life from a model stream or a subagent. It starts over, instead of firing, when the computer slept. A run on a coding agent has none.
- **Images** from the `media` tool do not count as paid calls unless the run's budget says so.
- **Subagents** share the parent's budget: what is left, minus a tenth kept for the parent, is split evenly between the tasks of a call.
- **Background tasks** can add a token ceiling per run and a monthly cost ceiling ([TASKS.md](TASKS.md)).

### Run budgets

Under **Settings › Chat**, the section **Run budgets** has the fields **Model turns per run** and **Tokens per run** (placeholder **Unlimited**, button **Save limits**). Both are empty by default and take positive whole numbers. They are stored as `runBudget` in the chat profile.

- The budget counts every model call of the run, including calls for compaction and for subagents. Memory updates after the reply are not counted.
- At 80 % of a limit the chat shows "Approaching the turn limit (… of … turns)." or "Approaching the token limit (… of … tokens).", once per unit.
- At a limit the run pauses before its next main model call and shows the card **Run paused at budget limit** with **Stop run** and **Continue for one model call**. No answer within 10 minutes, or any answer other than continue, ends the run with stop reason `budget_exhausted`.
- The budget exists only for a chat run that a window sent and that a model answers. Background tasks, chats that come from a chat app, background work of bots and chats on a coding agent have none.

### Fitting the context

Before every model call the request is measured as JSON bytes divided by 3, plus 32 tokens, and cut to fit when it is over the input limit of the model (`src/main/agent/runner/run_model_context_budget.ts`).

- The input limit is the context window minus the room kept for the answer and a margin of 1,024 tokens, or a declared input maximum minus 1,024; it stays between 256 and 1,000,000 tokens. An unknown context window counts as 128,000 tokens.
- In a chat that can be compacted (see [Compaction](#compaction)) the input is held to at most 200,000 tokens, also on a model with a larger window, unless the latest turn alone needs more.
- Cut first: arguments and results of older tool calls, replaced by markers such as "[tool result omitted: N bytes]". Then whole earlier turns, oldest first, with "[Earlier conversation omitted to fit the model context budget.]" in their place. The system prompt can be shortened down to its first 1,536 characters.
- Never cut: the latest user turn, the text of loaded skills, and the notes of the run.
- When even that does not fit, the run fails with a message that names the needed and the available tokens, or only says that the budget was exceeded when the context window is unknown.
- The app sends an output cap only when the model declares one or the user set one. When nothing is declared it keeps 8,192 tokens of room for the answer without sending a cap; the `messages` protocol needs a cap and is sent 8,192 in that case.

## Follow-up messages

A follow-up is a message typed while a run works. It is queued on the run record in the main process and handed to the model at the next safe point of the same run. The chips, the composer and what happens to undelivered text are described in [ui/HOME.md](ui/HOME.md); the rules of the main process are these.

- **Channels.** `agent:follow-up` adds `{ id, text }` to the queue of a run, `agent:cancel-follow-up` removes one that still waits. Both return whether they took effect.
- **Who can queue.** Only runs of category `main` take follow-ups; tasks, subagents and voice sessions have none. A follow-up is refused when the run is not registered any more, when it is being stopped, when another window sent it, and when a window writes into a chat of a chat app that no window sent. A refused follow-up goes back into the composer.
- **When it is delivered.** After the tool results of a turn, or with the final answer. It is never put into a running model call or a running tool. With the final answer, the run goes on with one more turn instead of finishing.
- **How it is delivered.** All waiting follow-ups go in together, in order, each as its own user message stored with `followUp: true`, so the **Follow-up** label is still there after a reload. Each emits a `follow_up` event. The MCP tools are loaded again afterwards.
- **When none is taken.** While the run wraps up: at the turn limit, with the tool budget used up, on a turn that must be the final answer, and right after a recording was started in the background. Those follow-ups stay with the window, which sends them as a new run or returns them to the composer.
- **No new budget.** A follow-up shares the limits of the run it joins.
- **Stop empties the queue.**
- **Text only.** A follow-up carries no attachments. A reply quote that is active in the composer is part of its text.
- **On a coding agent** the waiting follow-ups are joined with blank lines and sent as the agent's next turn when its current one ends.

## Stop, retries and failures

**Stop.** `agent:cancel` is accepted from the window that sent the run, or from any window when no window sent it. It aborts the run with "Run cancelled.", empties the follow-up queue, and closes pending approvals and questions of that run. A tool that is stopped reports "Cancelled; an in-flight effect may still be settling.". Runs are also stopped when the window that sent them is closed and when the app quits ("Application shutting down."). Clearing or deleting a chat stops its runs first. Editing or rating a message ends the turn that still writes into that chat ("Conversation changed or removed.").

**Retries.** A failed model call is tried again up to two more times, three attempts in all. The chat shows "Retrying (2 of 3)…".

- Retried: connection errors other than connection timeouts, HTTP 408, 409, 429 and 5xx, and the error codes for rate limits, overload and server errors.
- Not retried: after Stop, with the budget used up, and once text or a tool call of the reply was already streamed.
- The wait is the provider's `retry-after`, at most 30 seconds, or about 1 second and then about 4 seconds with a quarter of jitter either way.
- A context overflow reported by the provider starts a compaction and repeats the call, when the chat can be compacted.
- An error that says the history is "bound to a different conversation" drops the provider's stored state and thinking from the history and repeats the turn.

**Stop reasons.** Every `run_finished` carries one.

| Stop reason        | When                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------- |
| `end_turn`         | The model answered without a tool call                                                      |
| `max_tokens`       | The last reply was cut at the output limit                                                  |
| `max_iterations`   | The turn limit ended the run                                                                |
| `budget_exhausted` | A tool, output, token or cost limit ended the run, or the user chose **Stop run**           |
| `timeout`          | 11 minutes passed without activity                                                          |
| `cancelled`        | Stop, a closed window, quitting, a changed chat, or an authorization that was not completed |
| `moved`            | The assistant switched the workspace; the run ends there                                    |
| `error`            | Any other failure                                                                           |

**Failures.** A thrown error becomes a `run_state` event with state `error` and the message, followed by `run_finished`. A model call refused by the budget becomes the reply "Execution budget exhausted; the model was not called again.". When a failed run still holds messages that were never stored, `run_finished` carries `unsaved: true` so the window can offer the message again.

## Compaction

Two things share the word. Both summarize the older part of a chat with the same code (`src/main/agent/compaction/summarize.ts`), but they differ in what they leave on disk.

|              | Automatic                                                                                                                                                                                             | Manual                                                                                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Starts       | Inside a run, when the model's context window is known and the estimated input reaches 80 % of the input limit or 200,000 tokens, whichever is lower, or when the provider reports a context overflow | The chat menu item **Compact conversation**, after a confirmation                                                                                                            |
| Keeps        | The last 8 user turns, or half of them (rounded up) in a shorter chat                                                                                                                                 | The last 8 user turns                                                                                                                                                        |
| On disk      | Every message stays in `messages.json`. The summary is stored on the first kept user message, and only the model sees the summary in place of the older part                                          | `messages.json` is rewritten as one summary message plus the kept turns. The older messages are removed. The previous file stays as `messages.json.bak` until the next write |
| In the chat  | A foldable line **Earlier messages automatically summarized**                                                                                                                                         | A **Conversation summary** message                                                                                                                                           |
| Does nothing | When the chat has no more user turns than it would keep, or the summary is not shorter than what it replaces                                                                                          | With 8 user turns or fewer                                                                                                                                                   |
| On failure   | The run goes on with the trimmed context. The chat is not compacted automatically again until a manual compaction succeeds, the chat is cleared or deleted, or the app restarts                       | The chat shows "Could not compact the conversation."                                                                                                                         |

- Both work only for chats of category `main` on a model. Background tasks, subagents and voice sessions are not compacted. A chat on a coding agent is refused ("A chat that a coding agent answers in cannot be compacted."), and its menu has no such item.
- The automatic one is tried once per run.
- **Compaction model.** **Settings › Chat** has the row **Compaction model** (`/settings/agent/compaction`, **Disabled** by default). When set, that model writes the summaries of both kinds; otherwise the chat's own model does. A chat on a local model keeps its own when the compaction model is hosted. Once a model is picked, the row offers no way back to **Disabled**.
- The transcript is summarized in parts of at most 540,000 bytes, smaller for a small context window, into one running summary. The calls do not stream, have 5 minutes in all, and are written to the run log with purpose `compaction`.
- A successful compaction of either kind makes the chat take a new copy of memory (see [PROMPT_CACHE.md](PROMPT_CACHE.md)).

## The system prompt

The app builds the system prompt of a main agent's run on a model from fixed parts in a fixed order. A bot's chat starts with the bot's own prompt in place of parts 1 to 3 ([BOTS.md](BOTS.md)). The last version a model call accepted is saved as `SYSTEM.md` in the chat's folder.

| #   | Part                                                                                                                                                                                                                                   | Present                                                          |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| 1   | Opening line, then `# Profile` with `### IDENTITY`, `### SOUL` and `### USER`, then `## Rules`, `## Tool use`, `## Files and folders`, `## Honesty and untrusted content`, `## Voice`                                                  | Always; the profile only in main chats, not in an anonymous chat |
| 2   | `## Workspace` with the workspace folder                                                                                                                                                                                               | Main chats; not background tasks or anonymous chats              |
| 3   | `## Tools`: the tools that can be loaded, each with the first sentence of its description, MCP tools grouped per server                                                                                                                | When tool search is on and tools wait                            |
| 4   | `## This chat is in a sealed case`                                                                                                                                                                                                     | In a sealed case                                                 |
| 5   | `# Run context`: `## Agent filesystem` (root folder and up to 200 top-level names), `## Current date`, the knowledge card, `## Tools to load`, `## Newer memory`, and the engine's note (running commands and tasks, the list of bots) | Always; the single sections when they apply                      |
| 6   | `## MCP servers` and `## MCP server notes` (each note cut at 4,096 characters)                                                                                                                                                         | When a server is on                                              |
| 7   | `## Memory`                                                                                                                                                                                                                            | Main chats with memory in chats switched on; never anonymous     |
| 8   | The engine's ending, such as the note of a chat app                                                                                                                                                                                    | Chats from a chat app                                            |
| 9   | Notes of the run: limit warnings, a skill that could not load, the demand for a final answer                                                                                                                                           | When they arise                                                  |

- The profile documents are read on every turn, so an edit during a run takes effect on the next turn.
- The run context is taken once, at the start of the run. Its date has no time of day; the model is told to read the clock with a tool when the time matters.
- Reports the app saved in a chat as `system` messages stay where they came in. They are sent as internal user messages, not moved into the system prompt.
- Loaded skills are not part of the system prompt either. Their text is an internal message in the history ([SKILLS.md](SKILLS.md)).
- What memory holds and how it is chosen is in [MEMORY.md](MEMORY.md).

## Tool loading in short

A run starts with a small set of tools: `read`, `write`, `edit`, `patch`, `bash`, `process`, `search_web`, `fetch_web_page`, `subagent`, `skill`, `ask`, the engine's own tools, the tools of MCP servers set to load at once, and `tool_search`. Every other tool is only named in the system prompt. The model loads one by calling `tool_search`; it is callable from the next turn and stays loaded in that chat, because later runs restore the loaded tools from the stored `tool_search` results. One call returns 5 tools by default and 8 at most, and a run loads at most 16 by search; exact ids always load. Everything else about tools is in [TOOLS.md](TOOLS.md).

## The prompt cache in short

Providers reuse work for the unchanged start of a request. The runtime keeps that start the same from call to call: the system prompt is rebuilt only when its inputs change, the date has no time, a chat keeps the copy of memory it started with for up to 30 minutes between calls, and loaded tools come back in the same order. The model adapter adds the cache hints a provider plugin declares. Each model call writes short hashes of its tools, system prompt and messages to the run log, so the cause of a miss can be found. See [PROMPT_CACHE.md](PROMPT_CACHE.md).

## Chat files on disk

Every chat is a folder `sessions/<chat id>/` in the app's data folder: `~/.kucedr` for the installed app and `~/.kucedr_debug` for the app started from source. All workspaces share this one `sessions` folder; `info.json` names the workspace of a chat.

| File                        | Holds                                                                                                                                                                                     |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `info.json`                 | Type, workspace, and what applies of: anonymous, bot, model or coding agent, worktree, title, automatic title (first 60 characters of the first user message), pinned, archived, category |
| `messages.json`             | The messages, with tool calls and their results                                                                                                                                           |
| `messages.json.bak`         | The file as it was before the last write                                                                                                                                                  |
| `run.jsonl`                 | The run log                                                                                                                                                                               |
| `SYSTEM.md`                 | The last system prompt a model call accepted                                                                                                                                              |
| `attachments/<sha256>.blob` | Attached files, stored once by content hash                                                                                                                                               |

- Writes go to a temporary file that is then renamed into place.
- With encryption on, these files are encrypted on disk, `run.jsonl` line by line ([PRIVACY.md](PRIVACY.md)).
- An attachment that is missing or damaged when the chat loads becomes "[missing attachment payload omitted]" or "[corrupt attachment payload omitted]".
- A lease per chat stops a turn from writing into a chat that was edited or deleted in the meantime.
- The categories of a workspace are in `sessions/categories.json`, or `categories@<workspace>.json` for a workspace other than the default one.

### The run log

`run.jsonl` gets one line per event, `{ timestamp, event }`. It keeps figures and ids, not content: no message text, no tool arguments and no tool output. An error message is kept, cut to 500 characters.

- **Kept:** the model and provider of a run, counts of tools, skill ids, tool names with duration and permission outcome, per model call the purpose, stop reason, duration, time to the first token, retry count, token use, cached and cache-write tokens, cost and the prefix hashes, queue delays, the stop reason of the run, and a summary of MCP discovery.
- **Dropped:** text deltas, tool argument deltas and provider items.
- Lines are buffered and written 16 at a time, and at once on `run_finished`, `run_error` and the end of each model call.
- The **Performance** panel of a reply and the spend figures are computed from this file. When a provider reports no usage, tokens are estimated and marked "Estimated, usage not reported".

The folder `src/main/runs` is something else: it keeps records of the shell commands the `bash` tool started.

## Snapshots and replay

A window that opens a chat asks for `agent:session-snapshot`. The answer has three parts:

- the stored messages,
- the messages a running turn still holds in memory,
- `activeRun` when a run of that chat has not finished: its `runId`, the message that started it, its status (`queued`, `running` or `cancelling`) and every event it emitted so far. Consecutive `text_delta` events are merged in this kept list, so a long reply is a few events and not thousands.

The window cuts the history at the first user message of the running run, counted back by the `follow_up` events, replays the kept events through the same reducer as live events, and then applies only live events with a higher `seq`. Live events that arrive while the snapshot loads are held and applied afterwards. The chat therefore looks the same whether the user stayed, left and came back, or reloaded the window. Leaving a chat or a page does not stop its run.

## A chat answered by a coding agent

A main chat can be answered by an installed coding agent in place of a model; the model list of the prompt has the kinds **Model** and **Harness**. The engine then replaces the loop: `plan` returns `codedRun` (`src/main/agent/coded.ts`) as the source of events.

- Such a run has no time limit and takes a place of the coding set of the queue.
- None of the limits, budgets, context fitting, compaction or tool search of this page apply; the coding agent keeps its own conversation and brings its own tools for files, commands and the web.
- The app offers it a few tools of its own (plugins, bots, the board, workspaces, channels) as an MCP server named `kucedr`. A call of one runs through the same tool pipeline as for a model.
- Memory goes into the agent's instructions, follow-ups become its next turn, and the run ends through `settle` like any other, so the stop reasons and the run log are the same.
- A sealed case and an anonymous chat always stay on a model. A chat from a chat app runs on a coding agent only when its channel names one. A background task can name one as well ([TASKS.md](TASKS.md)), except in a sealed case.

Sign-in, the single agents and their switches are in [CODING.md](CODING.md).

## Plugin hooks

A plugin can ship scripts that the app runs around model turns and tool calls: `PRE_MODEL_TURN`, `POST_MODEL_TURN`, `PRE_TOOL_USE` and `POST_TOOL_USE`. Each gets the event as JSON on standard input, has 10 seconds, and cannot block or change the call; a failure is only logged. The app waits for the `PRE_` hooks before it goes on and does not wait for the `POST_` hooks. Hooks do not run in a sealed case or an anonymous chat. In a chat on a coding agent the model-turn hooks never fire, and the tool hooks fire only for the app's own tools that the agent calls. See [PLUGIN_SCRIPT_HOOKS.md](PLUGIN_SCRIPT_HOOKS.md).

## Implementation reference

| Path                                                                                                         | What is there                                                                                       |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `src/main/chats.ts`                                                                                          | `EveryChat`: picks the engine of a chat                                                             |
| `src/main/agent/chats.ts`                                                                                    | `Chats`: admission, queue, events, snapshot, stop, follow-ups, chat operations, the 11-minute limit |
| `src/main/agent/agent.ts`                                                                                    | `Agent`: the plan of a main run, the background task runner, the coding agent of a chat             |
| `src/main/agent/agent_scheduler.ts`, `limiter.ts`, `mutex.ts`                                                | The queue, the provider and subagent limiters, the keyed lock                                       |
| `src/main/agent/state/`                                                                                      | The run registry: `queued`, `running`, `cancelling`                                                 |
| `src/main/agent/runner/run_stream.ts`                                                                        | Setup of a run and the turn loop                                                                    |
| `src/main/agent/runner/run_model_turn.ts`                                                                    | One model call: context, compaction trigger, retries, budget                                        |
| `src/main/agent/runner/run_tool_calls.ts`, `run_tool_call.ts`, `together.ts`                                 | Grouping of tool calls and the pipeline of one call                                                 |
| `src/main/agent/runner/run_follow_ups.ts`, `settle.ts`, `run_agent_events.ts`, `run_stop_reason.ts`          | Follow-up delivery, the end of a run, event mapping, stop reasons                                   |
| `src/main/agent/runner/run_model_context_budget.ts`, `run_model_input_limit.ts`, `run_model_output_limit.ts` | Fitting the context, input and output limits                                                        |
| `src/main/agent/runner/run_tool_limits.ts`, `src/main/agent/execution/budget.ts`, `chat_budget.ts`           | Fixed limits, the execution budget, the user's run budgets                                          |
| `src/main/agent/runner/run_discovery.ts`, `run_discovered.ts`, `run_request_tools.ts`                        | `tool_search`, restored tools, deferred tools                                                       |
| `src/main/agent/runner/run_held_memory.ts`, `run_newer_memory.ts`, `run_prefix_hashes.ts`                    | The held copy of memory and the prefix hashes                                                       |
| `src/main/agent/compaction/`                                                                                 | Automatic and manual compaction, the summary call                                                   |
| `src/main/agent/system/`                                                                                     | The parts of the system prompt and the run context                                                  |
| `src/main/agent/session/`                                                                                    | Chat files, the lease, the run log, insights and spend                                              |
| `src/main/agent/coded.ts`, `src/main/agent/runner/coding.ts`, `serve.ts`                                     | A chat on a coding agent and the tools offered to it                                                |
| `src/main/plugins/scripts/plugin_script_hooks.ts`                                                            | The hook runner                                                                                     |
| `src/main/ipc/agent.ts`, `src/preload/agent.ts`                                                              | The IPC handlers and the window's API                                                               |
| `src/renderer/src/pages/home/hooks/useHomeAgent.ts`                                                          | The window's side: sending, follow-ups, snapshot and replay                                         |
