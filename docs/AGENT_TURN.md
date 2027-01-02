# Agent Turn — Analysis & Changes

> **Status:** analysis done on 2026-11-10. Implementation of the five items in "Order of work" started on 2026-11-11; see "Current state" for what landed, and rounds 2–5 after it. Since 2026-12-22 the run context, the memory and the app's notes are in the system prompt ([PROMPT_CACHE.md](PROMPT_CACHE.md#run-context-and-memory-in-the-system-prompt)), and only a core set of tools is attached at the start.
>
> **Update, 2026-12-31:** the rounds below are as measured and written from 2026-11-10 to 2026-11-18, with the dated notes added since; most file and line references have moved. Today run admission, the run timeout and the run's events are in `agent/chats.ts`, not `agent/agent.ts`; a run takes up to 100 turns, not 32; `skill` is a core tool on every message (`run_skill_request.ts` is gone); and the development app keeps its sessions and traces under `~/.kucedr_debug/`, not `~/.kucedr/`. The living guides are [AGENT.md](AGENT.md) and [TOOLS.md](TOOLS.md), which replaces `TOOL_SELECTION.md` named below.

## Scope

One agent turn is: build the system prompt and tool list, call the model, run the tool calls it returns, persist, repeat. The code path is `agent/agent.ts` → `runner/run_stream.ts` → `runner/run_model_turn.ts` → `runner/run_tool_call.ts`, with the system prompt in `agent/system/`, tool discovery in `runner/run_discovery.ts`, MCP in `agent/tools/mcp/` and `main/mcp/`, skills in `agent/skills/`, and the provider adapters in `models/adapters/llm/`.

## Method

- Read the turn path end to end.
- Mined the local run traces: 341 runs, 2,094 model calls, 50 sessions. Each session folder under `~/.kucedr/sessions/<id>/` holds `run.jsonl` (timed events with token usage, no message content), `SYSTEM.md` (last system prompt sent) and `messages.json`.
- Bundled the context-budget, tool-search and MCP-hint modules with esbuild and ran them against synthetic input and the saved sessions.

## Where the time goes

Last four days before the analysis (110 runs, 855 model calls):

| Measure                                                 | Value                        |
| ------------------------------------------------------- | ---------------------------- |
| Share of run time spent in model calls                  | 86% (7,885 s of 9,215 s)     |
| Input tokens per model call                             | avg 64K, median 81K, p90 93K |
| Output tokens per model call                            | avg 631                      |
| Time to first token                                     | avg 7.5 s, median 3.4 s      |
| Local work between turns (prompt build, persist, hooks) | avg 18 ms, max 64 ms         |
| Run startup before the first model call                 | avg 21 ms                    |
| Tool calls per model turn                               | 1.0 on average               |

Consequences:

- Session persistence, settings reads and startup are not worth optimizing. Startup grows with the MCP catalog (11 ms median with none, 55 ms median and 245 ms p90 with 41–64 tools) but stays small.
- Parallel tool execution would have saved 50 s of 17,516 s (0.3%), because the model almost never emits two calls in one turn.
- Anything that shrinks or caches the input, or removes a model round trip, pays; nothing else does.

## Findings: speed

1. **Prompt caching was defeated every turn.** `system_add_base_prompt.ts` wrote a millisecond timestamp at character 1,866 of a ~40 KB system prompt, and `run_stream.ts` rebuilt that prompt on every turn. Providers that cache by prefix could reuse about 470 tokens of a ~64K request. The directory listing ("refreshed before every model turn") also changed mid-prompt whenever the agent created a file. The Anthropic adapter never set `cache_control`. The adapters dropped the cached-token fields from usage, so the hit rate could not be measured.
2. **Long sessions sat at a context cap that was too low.** Models picked from a provider's live list (OpenRouter, iteraCompute) are not in the catalog, so `findModel` returned nothing and the run fell back to a 128K window and 8,192 output tokens. On `openrouter/~deepseek/deepseek-flash-latest` input never exceeded 99K tokens and 58% of calls were above 80K, while the same model on the native provider reached 318K. The estimator counts 3 bytes per token, so the usable budget was roughly 90K real tokens.
3. **Model round trips.** Each turn costs about 9 s and re-sends the whole context. `tool_search`-only turns were 9% of all turns historically and 3% after `bash`, `search_web` and `fetch_web_page` were preloaded on 2026-11-09; 13% of recent runs still started with one. The most-searched remaining tools were `use_web_browser`, `process`, `run_task_now` and the three `create_*` tools. 14 runs (4%) hit the 32-turn cap doing ordinary work, one `bash` call per turn.
4. **Reasoning effort was dropped for most providers.** It was forwarded only for openai, anthropic, xai, openrouter, cohere and zai. For deepseek the two flags that would send it (`reasoningEffortEnabled`, `thinkingModeEnabled`) are never set, so those runs thought at the provider default on every turn. One trace shows a 69 s turn whose only output was a `tool_search` call.
5. **MCP connections are opened and closed per run.** The first call to a server in a run took a median 1.3 s against 0.17 s for later calls (61 calls, small sample). Connections are kept between runs since 2026-12-08.

## Findings: correctness

| #   | Problem                                                                                                                                                                                         | Evidence                                                                                                                                                                                               |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | An MCP server name in the message removed every built-in tool for the run, and so did any "<word> mcp" phrase.                                                                                  | Ran the modules: "delete the old mcp config file" produced hint `old`; with a hint, `tool_search("read")`, `("write")` and `("bash")` returned nothing while the prompt still listed them as loadable. |
| 2   | Once over budget, every tool result above ~6 KB was replaced by `[tool result omitted]`, including the one just fetched. If the current turn alone was too big the run threw.                   | Replayed the saved sessions with the 128K fallback: 15 of 50 over budget, 5 with results of the latest turn blanked, 1 threw.                                                                          |
| 3   | A 10-minute wall-clock limit killed the run and reported it as `cancelled`. Time waiting on an `ask` answer counted against it.                                                                 | One run ended at exactly 600 s as `cancelled` after 9 slow turns.                                                                                                                                      |
| 4   | `undo` and `redo` only saw edits from the same run, so "undo that" as a follow-up message could not work.                                                                                       | The sessions contain "There is no file operation to undo."                                                                                                                                             |
| 5   | Any provider error containing "exceed", "context" or "too long" became a context-overflow error and was never retried. That catches rate-limit messages such as "would exceed your rate limit". | By reading; not seen in traces.                                                                                                                                                                        |
| 6   | A hook script with a saved directory but `enabled` off was still spawned on every model turn and tool call, because the default is the string `'false'`, which passed the required check.       | Spawn measured at 36 ms each.                                                                                                                                                                          |
| 7   | Every streamed tool-argument delta carries the full accumulated text over IPC (`agent.ts`, `tool_call_args_delta`), so cost grows with the square of the argument size.                         | By reading; the renderer already receives `jsonDelta`.                                                                                                                                                 |

Already fixed before this work: the `unknown tool` errors (61, all older than the "not loaded" message) and `fetch_web_page` rejecting public hosts as private (26 failures until the 2026-11-09 fix in `private.ts`).

## Findings: tools, skills, MCP

- **Tool gate.** The strict gate with one filter pipeline and an actionable error is correct (see `TOOL_SELECTION.md`).
- **Prompt cost.** `## Tools` is 18 KB, 45% of the system prompt. It lists all eligible tools with descriptions, and the loaded ones are sent again as schemas.
- **Search breadth.** The default `limit` of 5 loads neighbours nobody asked for; the three `create_*` tools always arrive together.
- **Skills.** Skill tools exist only when the message matches English regexes (`run_skill_request.ts`) or starts with `/skill`; Italian phrasing never matches although the app ships an `it` locale. Activation lasts one run. `load_skill` was called once in 341 runs.
- **MCP, good.** Tools come from a persisted catalog and the connection opens lazily on first call.
- **MCP, open.** The 64-tool cap fills alphabetically by server id, so later servers are cut silently (peak seen: 56). A result with no text block reaches the model as JSON-stringified base64, up to 64 KB. Any tool error containing the number 401 triggers re-authorization. The 30 s tool timeout also covers connecting. Each run compiles one Ajv validator per catalogued tool.

## Order of work

1. Make the prompt prefix stable and record cached tokens.
2. Fix the MCP hint: preload the hinted server's tools alongside the built-ins.
3. Fix the context budget: keep the current turn intact, and use the real window for models from a live list.
4. Fix the timeout: report it as a timeout and pause it during any user wait.
5. Small ones: undo history, effort for deepseek, error classification, hook check.

## Current state

Landed on 2026-11-11:

- **Stable prefix.** The clock moved out of `addBasePrompt` into `system/clock.ts` and is appended last by `buildSystemPrompt`. `run_stream.ts` builds the prompt once per tool set and reuses it across turns, so the clock and the directory listing are fixed for the run. The clock is therefore the run's start time, not the turn's.
- **Cached tokens.** `LlmUsage.cachedTokens` is filled by all six adapter paths and written to `model_call_end` in `run.jsonl`. The Anthropic requests send top-level `cache_control`.
- **MCP hint.** A named server's tools are preloaded next to the built-ins; the hint no longer removes or hides anything, and the "<word> mcp" branch is gone. Since 2026-12-22 it preloads nothing and only offers the sign-in of a server that has not listed its tools.
- **Context budget.** Results of the current turn are omitted oldest first and only while that turn does not fit. `resolveContextWindow` reads the window from the provider's live model list when the catalog has none (one lookup per provider per app run).
- **Timeout.** Eleven minutes without any event, one more than a tool call may take, paused while waiting on `ask`, MCP authorization or a permission prompt, and reported as `timeout`.
- **Small ones.** Undo history is kept in memory for the ten main chats used last; effort is sent to deepseek as `reasoning_effort`; provider errors with status 429 or 5xx are no longer classified as context overflow; a hook whose required boolean is off is not spawned.

- **MCP output.** A result with no text block keeps its structure, but its base64 `data` and `blob` fields are replaced by a length note, so an image no longer fills the context.

Checked: `typecheck:node` and eslint pass. Every change except the run loop itself was run as a bundled module with stand-ins for Electron and the settings store: budget, hint, effort, trace, prompt prefix, hook spawning, MCP output, and the live window lookup (the OpenRouter and iteraCompute DeepSeek models both resolve to 1,048,576). Not confirmed: a live model call. The dev app has to be restarted to load the main-process changes; a run made at 09:57 on 2026-11-11 was still on the old build.

Automatic compaction now summarizes older turns for model requests and preserves the original chat history. See [Performance and agent efficiency](roadmap/PERFORMANCE.md).

Not done:

- Cross-run caching of the history. The first turn of each run still misses, because three things in the system prompt can change between runs: the clock (always), the directory listing (when files were added) and the memory block (when the memory module updated it). All three would have to move behind the history, as context attached to the newest message. Done 2026-11-12 ([PROMPT_CACHE.md](PROMPT_CACHE.md), step 2). Since 2026-12-22 they are in the system prompt again, with the date in place of the clock and a copy of the memory held for each chat.
- Correctness item 7. The cumulative `argsText` on `tool_call_args_delta` is part of the event type the SDK package exports, so dropping it is an API change for apps. Done 2026-12-03 for chat runs ([2.10](roadmap/PERFORMANCE.md)); the SDK was removed the day after.
- The 3-bytes-per-token estimator, the order in which the 64-tool MCP cap fills, and a `tool_search` by description that loads up to 5 tools. Since 2026-11-12 a live-list model gets the output maximum its list gives, up to 32,768, instead of 8,192; since 2026-12-28 no limit is sent for it unless the user sets one. The other tools, skills and MCP points above were done later or found harmless in round 3.
- Tests for the timeout, undo history, hook check, deepseek effort and error classification.

Tests: the five that encoded the old behaviour were updated (`system-prompt`, `run-discovery`, `run-stream-prompt`, `llm-nonstream`) and two were added (current-turn trimming in `run-model-context-budget`, the live-list window in `models/context`). Compared with the commit before this work, these changes add no failures to the main suite. 56 of its files still fail for reasons that predate this work or come from other changes.

## Re-measuring

The baseline numbers above come from `run.jsonl`. After the changes, `model_call_end` also records `cachedTokens`, so the cache hit rate is `cachedTokens / inputTokens` per call. Expect it near zero on the first turn of a run and high on later turns.

## Round 2 (2026-11-12)

Goal: faster first response and fewer seconds to finish a task. Analysis only; no code changed.

### Measurements

Traces since 2026-11-06: 131 runs. Only 13 runs were made after the round-1 fixes, so the cache numbers are a small sample.

| Measure                           | Value                                                                  |
| --------------------------------- | ---------------------------------------------------------------------- |
| Model turns per run               | median 4, avg 7, p90 18; 4 runs hit the turn cap                       |
| Model call duration               | median 5.3 s, p90 21 s                                                 |
| Tool calls per model turn         | ~1.0                                                                   |
| Tool time                         | small: `bash` avg 0.3 s; `ask` 719 s total is time waiting on the user |
| Cache hit rate after round 1      | 0.73 on turns 2+, ~0 on turn 1 of each run                             |
| Local work between turns, startup | still ~20 ms and under 100 ms                                          |

Time to first token by provider, same model family:

| Route                                            | TTFT median | Cached tokens reported |
| ------------------------------------------------ | ----------- | ---------------------- |
| `openrouter/~deepseek/deepseek-flash-latest`     | 2.9 s       | 0 (pre-fix runs)       |
| `iteracompute/deepseek/deepseek-v4.1-flash-1017` | 10.7 s      | 0, also after the fix  |

Each turn is one model round trip, so the number of turns is the main reason tasks take long. Local code is still not worth touching.

### Findings, largest expected win first

1. **Turn 1 of every run misses the cache for the whole history.** `system/clock.ts` puts `new Date()` in the system prompt. Memory (`options.memory.read()`) and the directory listing (`addWorkspacePrompt`) are in it too (`runner/run_stream.ts:453-485`). Messages come after the system prompt, so a 60–80K-token history is processed again on every new user message. Fix: move the clock, memory and directory listing out of the system prompt and into an internal context block on the newest user message. This is the "cross-run caching" item already under "Not done".
2. **Each `tool_search` load breaks the cache in the middle of a run.** Loading a tool changes `turnKey`, so `buildSystemPrompt` runs again (`run_stream.ts:452`). That changes the `## Tools` section (18 KB, near the top), takes a new clock reading, lists the directory again and changes the tool schemas. Fixes, cheapest first: preload the most-searched tools (`use_web_browser`, `process`, the `create_*` tools) so the search turn goes away, and take the clock reading once per run.
3. **Tools run one at a time and the prompt never asks for batching.** `runner/run_tool_calls.ts:18` is a sequential `for`, and no prompt text tells the model to send independent tool calls together. The round-1 estimate (parallel execution saves 0.3%) was measured on models that were never asked to batch. Fix: add one prompt line asking for independent calls in a single response, and run read-only calls (`tools/core/readonly.ts`) at the same time. This cuts turns, which is the main cost.
4. **The provider route changes time to first token 3–4× on the same model.** This is configuration, not code: show it to the user or default to the faster route.

Not worth doing: session persistence, settings and memory reads, startup, MCP startup.

### Order of work

3 (batching: one prompt line and concurrent read-only tools) → 2 (preloading and a single clock reading per run) → 1 (moving the per-run context next to the newest message).

### Landed (2026-11-12)

- **Batching.** The `## Tools` section asks for independent tool calls in one response. Running read-only tools at the same time was not done: tool time is under 1 s on average, so the saving comes from having fewer turns, not from concurrency. Built 2026-12-03 ([2.15](roadmap/PERFORMANCE.md)).
- **Preloading.** `use_web_browser`, `process`, `create_image`, `create_video` and `create_sound` are now in the required set in `run_stream.ts`. Since 2026-12-22 only `process` of these is.
- **Run context.** `buildRunContext` (`system/system_build_run_context.ts`) builds the filesystem listing, the clock and memory once per run. `attachRunContext` (`runner/run_attach_context.ts`) adds it as the first text block of the run's user message in the request only, so it is never saved to the history. `buildSystemPrompt` now takes a `runContext` flag. `run_stream` passes `false`, so the system prompt and the earlier history stay identical from run to run. Realtime voice keeps the default and is unchanged. **Correction (same day):** the previous user message then renders without its block on the next run. Providers that only reuse a prefix that ended an earlier request (Anthropic, OpenAI GPT-5.6+, DeepSeek) therefore still miss on turn 1. Only fixed-interval caching benefits. The fix, saving the block into the stored message, is in `PROMPT_CACHE.md` (finding A, plan step 2). `buildWorkspaceContext` no longer takes memory.

Checked: `typecheck:node` and eslint pass. A bundled check confirmed that two prompt builds are byte-identical, that the clock and filesystem listing are absent from the run prompt and still present for voice, and that the context is attached to the right message without changing the saved message. Not run: the unit suite. `run-stream-prompt`, `system-prompt` and `system-filesystem` probably still expect the old layout. Not confirmed: a live model call. Restart the dev app before measuring.

### Re-measuring

Measure turns per run, the turn-1 cache hit rate and the median run time from `run.jsonl` (`model_call_end` has `durationMs`, `firstTokenLatencyMs` and `usage.cachedTokens`; `run_finished` has `numTurns`), then compare them with the tables above.

## Round 3 (2026-11-12)

Goal: speed and efficiency of the agent code itself. Analysis only; no code changed.

### Method and limits

- **No new traces.** The last real run is from 2026-11-11 21:08, and the newest `run.jsonl` (2026-11-12 12:42) is empty. Nothing from round 2 is measured on the current build.
- **What was used instead:**
  - The saved histories: 61 sessions, 8.5 MB of `messages.json`, 1,566 tool results.
  - The saved system prompts.
  - Benchmarks against a read-only copy of the session data.
  - Reading the turn path, the adapters, persistence and the tool layer.
- **Work in progress elsewhere.** While this analysis ran, another session was editing `run_stream.ts`: `run_attach_context.ts` deleted, `addRunContext` saving the run context into the history, which is `PROMPT_CACHE.md` step 2, plus MCP preload changes. The line numbers below are from before those edits.

### Findings, largest first

**1. DeepSeek reasoning is saved as one block per streamed token (measured).**

- **Where:** `llm_model.ts:688-694` yields a `reasoning_item` for every `reasoning_content` delta. `run_model_turn.ts:155-160` pushes each one as its own `provider_item` block.
- **Size:**
  - `provider_item` blocks are 93.6% of all saved history bytes: 8.0 of 8.5 MB, about 130K blocks of ~60 bytes, each wrapping ~5 bytes of text.
  - The largest file (1.94 MB) holds 76 KB of reasoning text in 1.78 MB of blocks. Merging adjacent blocks makes it 5.2× smaller.
- **Effect on the wire:** none. `llm_shared.ts:407-415` joins the text before sending.
- **Effect on every per-turn cost that scales with the history:** persist (finding 2), the per-turn stringify and hash (finding 4) and the IPC snapshot (finding 5).
- **Effect on the token estimate:** it is inflated up to 9×.
  - Session `49ca98a0`: estimated ~263K tokens for the history, ~29K with the blocks merged; the provider billed 40–42K for the whole call.
  - Native DeepSeek has a 1M window, so this does not trim there today.
  - On the 128K fallback it would trim early, and it cannot reclaim anything. `run_model_context_budget.ts:96-101` omits only provider items above 2,048 tokens, so the 60-byte blocks always survive while tool results and earlier turns are dropped. The context meter shows the inflated number until real usage arrives.
- **Mistral:** same pattern (`llm_model.ts:699-709`, by reading). Its chunks are sent back as an array (`llm_shared.ts:400-404`), so there the request grows too.
- **Fix:** in `run_model_turn.ts`, append a string item to the previous `provider_item` when the provider is the same. Merge old sessions on load in app code; do not run a script over `~/.kucedr`.
- **Checked:** sending DeepSeek reasoning back is correct and must stay. DeepSeek's thinking-mode docs require the `reasoning_content` of all earlier turns whenever the request carries `tools`, or the API returns 400.

**2. Every persist rewrites the whole session synchronously, twice per tool turn (measured).**

- **Where:** `session_persist.ts:17-21` and `session_write_messages.ts:5-9`. Each call:
  - stringifies every message with tab indentation;
  - runs `readFileSync` and `JSON.parse` on the current file only to validate it as a backup;
  - writes twice atomically.
- **When:** it runs from both `addAssistantMessage` and `addToolResults`.
- **Cost:** about 10 ms per call on the 1.9 MB file, so about 20 ms of main-thread blocking per tool turn. This is most of the ~20 ms "local work between turns" from round 1, and it grows with the session, so it is O(n²) over a chat.
- **Fix:** finding 1 cuts it about 5×. Then drop the indent and make the backup by rename or copy instead of a re-parse.

**3. Attachments are re-processed on every persist (by reading).**

- **Where:** `session_externalize_attachments.ts:19-34`. For every in-memory base64 attachment, it decodes it, computes sha256 and reads the stored blob back to compare.
- **Cost:** about 4× the attachment bytes of sync work, twice per turn (estimated; not measured).
- **Fix:** remember the blob id per block, and skip the read-back when the file exists.

**4. The whole context is serialized twice per model call (measured).**

- **Where:** `prefixHashes` (`run_prefix_hashes.ts`) stringifies and hashes every message, base64 included: 3.4 ms on the 1.9 MB session. `fitModelContext` → `contextBytes` stringifies everything again with a replacer.
- **Fix:** messages are append-only, so cache each message's hash and byte count in a `WeakMap` keyed by the message.

**5. Every event of a run is kept and re-sent (by reading; one cost measured).**

- **Where:** `agent.ts:405` keeps all events in `record.responseEvents`, including every text delta and every cumulative `argsText`. `getSessionSnapshot` (`agent.ts:421`) copies the list over IPC. The renderer reads `argsText` (`tool-parts.ts:75-84`), not `jsonDelta`.
- **Cost:** a 20 KB argument in 4-character deltas takes 5.8 ms to structured-clone across IPC (measured).
- **Fix:** do not keep delta events; rebuild text and arguments from the final events.

**6. One IPC message and one React update per token (speculative).**

- **Where:** `event_bus.ts:44-49` sends each event on its own. Each delta copies the messages array and the content string (`reducer.ts:51-55`, `:280-295`).
- **Fix:** batch per animation frame. Measure renderer frame time first.

**7. The `## Tools` section repeats what the schemas already carry (measured on the saved prompt).**

- **Size:** 18.5 KB of a 41 KB system prompt.
  - The 20 loaded tools take 6.3 KB, and their descriptions are sent again in the tool schemas.
  - The not-loaded tools take most of the rest, with full descriptions: about 4.6 KB for the recorders and 2.6 KB for the task tools.
- **Fix:**
  - Loaded tools: id and name only.
  - Not-loaded tools: id, name and one short line; `tool_search` returns the full description when it loads one.
  - This saves an estimated 3–4K tokens per call.
- **When it pays:** on cache misses, which are turn 1, every call on iteraCompute (no cache field reported) and every turn after a `tool_search` load.
- **Do it together with `PROMPT_CACHE.md` step 3**, which takes the loaded markers out of this section.

**8. Hooks sit on the critical path (measured spawn, the rest by reading).**

- **Where:** `run_model_turn.ts:92` and `run_tool_call.ts:377` await `runPluginHooks`.
- **Cost:** each call runs `pluginScripts()`, a sync directory scan plus a zod parse per script folder (about 0.5 ms, estimated). An enabled hook spawns Electron-as-node, about 30 ms warm, before the model call or tool starts.
- **Fix:** cache `pluginScripts()` per type and clear it on plugin refresh. Fire PRE hooks without awaiting, unless a hook can block.

**9. Run startup re-reads settings files hundreds of times (measured).**

- **Where:** `filterEligibleTools` runs about 6 times at startup (`run_stream.ts:227-343`), with `getToolConfiguration` per tool. `electron-store` re-reads the file on each access.
- **Cost:** about 660 reads, about 7 ms per run.
- **MCP:** it is O(tools × servers). `getMcpToolPermission` calls `getMcpServers()` twice per tool (decrypt plus folder rescan), and `getMcpToolCatalog` calls it once per server.
- **Fix:** read the profile and the server list once per run and pass them in.

**10. Knowledge search reopens the database and scans every chunk (by reading).**

- **Where:** `knowledge/rag/vector.ts:6` opens a new `DatabaseSync` per query (DDL and prepared statements). `sqlite.ts:189` loads every chunk's text and vector and scores them in JS on the main thread.
- **Cost:** small today (528 KB database); it grows linearly with the index.
- **Fix:** keep one database open, score on id and vector only, and fetch text for the top K.

**11. Tool output limits are a ceiling risk, not a current cost (measured).**

- **Limits:**
  - The default limit is 200 KB per result (`tools/tool.ts:18`).
  - `read` has no default line cap.
  - `bash` buffers 200,000 characters per stream.
  - The `use_web_browser` element list is uncapped (`use_web_browser.ts:139-153`).
- **Real sizes in the saved histories:** median 426 B, p90 4.2 KB, p99 18 KB. Only 4 of 1,566 results exceeded 30 KB (3 browser, 1 bash).
- **The real defect:** `limitToolOutput` (`run_limit_output.ts:12`) keeps the head of the serialized JSON. A large bash stdout therefore cuts off `stderr`, `timedOut` and the truncation flags, and the model gets invalid JSON.
- **Fix:** truncate each stream inside the tool and keep its tail. Cap the browser element list at about 200, with a count of the rest.

**12. Small token waste (by reading).**

- `bash` declares `host`, `security` and `node`, which are always rejected or ignored, at about 250 B per call (`bash.ts:79-89`).
- `search_web`, `fetch_web_page` and `query_knowledge` pretty-print their JSON, which adds roughly 10–20% to those results.

### Checked and fine

- Ajv per MCP tool: 0.23 ms each against 0.15 ms shared, over 64 tools.
- `zod.toJSONSchema`: 0.045 ms per tool.
- The sandbox is set up once.
- Subagents reuse the parent's tools and lazy MCP connections, and their summaries are capped at 12K characters.
- `run.jsonl` writes are buffered and skip deltas.
- The adapters accumulate linearly and parse tool arguments once.
- `limiter.ts` is O(1).
- No `spawnSync` or `execSync` on the tool path.
- `process` output is paged.

### Order of work

1. **Restart the dev app and collect traces.** Round 2 and the run-context work now in progress are unmeasured; turns per run and the turn-1 cache hit rate decide what comes next.
2. **Merge streamed provider items (finding 1).** It is a few lines, it is the largest local win, and it makes the token estimate honest.
3. **Persist (findings 2 and 3):** no indent, backup by rename, remember attachment blob ids.
4. **Slim the `## Tools` section (finding 7),** together with `PROMPT_CACHE.md` step 3.
5. **The rest, as needed:**
   - per-message hash cache (4);
   - no retained delta events (5);
   - hook cache and non-blocking PRE hooks (8);
   - settings read once per run (9);
   - tail-keeping bash truncation and the browser element cap (11).
   - IPC batching (6) only after a renderer measurement.

Model round trips are still about 86% of run time (round 1), so items 2, 3 and 5 make the app lighter but will not make tasks finish much sooner. Item 4 and the cache work in `PROMPT_CACHE.md` are what reduce time to first token.

## Round 4 (2026-11-15)

Goal: measure the agent again after the prompt-cache work of 2026-11-14 (`PROMPT_CACHE.md`, "Every provider"). Analysis only; no code changed.

### Measurements

From `run.jsonl`: 60 calls since 2026-11-12 13:00, and 6 since the cache changes. The sample is small.

**The cache hits on every configured route.** Turn 1 of the second run in a chat:

| Route                                    | Cached / input  | Hit |
| ---------------------------------------- | --------------- | --- |
| Claude Opus 4.8 via OpenRouter           | 18,849 / 22,019 | 86% |
| Grok 4.5                                 | 13,056 / 15,374 | 85% |
| Gemini 2.5 Pro via OpenRouter (implicit) | 11,920 / 15,167 | 79% |

Turns 2 and later reach 92% on Inception mercury-3 and 93% on gpt-5.6-luna. The tools and system hashes are the same on all three routes (`d3bb8be534` / `1d9b6efd21`).

**Runs are short:** median 1 turn, p90 1–3. Time to first token is about 70% of model time, and local work is about 20 ms (rounds 1–3).

**What is left is inference:**

| Model           | TTFT                   | Note                          |
| --------------- | ---------------------- | ----------------------------- |
| Gemini 2.5 Pro  | 14.3 s, on a cache hit | Thinking, 1,335 output tokens |
| Claude Opus 4.8 | 1.0 s                  | 244 tokens in 5.2 s           |
| Grok 4.5        | 2.2–3.5 s              |                               |
| Mercury         | ~1.1 s                 |                               |

**A new chat's first call carries about 12.5K tokens of fixed prefix:**

- the system prompt, 21 KB or ~5.3K tokens (41 KB in round 3). `## Tools` is 12.6 KB of it.
- the run context, 8.9 KB or ~2.2K tokens: the filesystem listing, the clock, and the memory sections Preferences, Plans, Projects, Facts and Summaries;
- 22 tool schemas, ~5K tokens.

Only Anthropic (direct, and Claude through OpenRouter) and OpenAI 5.6+ can reuse it across chats, through the system breakpoint. Grok, Gemini, Inception and DeepSeek recompute it for every new chat: the first call cached 384 tokens on Grok and 9 on Inception.

**Voice sessions** create an empty session folder each time voice opens (8 between 22:16 and 22:23 on 2026-11-14). This is clutter, not a speed cost.

### Findings, largest win first

1. **The model and its reasoning decide the wait.** Gemini 2.5 Pro thinks before every reply, about 14 s. Fast routes answer in about 1 s. This is configuration, not code. Show the measured TTFT per route in the model picker, from `firstTokenLatencyMs` in `run.jsonl`, and default conversational turns to low effort.
2. **Cold start of a new chat.** On routes without cross-chat reuse, every new chat processes ~12.5K tokens. Shrink the fixed prefix:
   - list only the tools that are not attached in `## Tools` (`system_add_tools_prompt.ts`), because attached tools already carry their description in the schema;
   - review the size of the run context's memory sections and file listing.

   Expected: 20–30% fewer cold tokens, about 0.2–0.5 s per new chat on fast models.

3. **Confirm cross-chat hits live.** Open two new chats on gpt-5.6 and on Claude. The second chat's first call should read about the size of the system prompt plus tools.
4. **DeepSeek saves one `provider_item` per streamed token** (round 3, finding 1, still open). This inflates the token estimate up to 9×. On 128K-fallback routes the inflated estimate trims history early, and the rewritten history then misses the cache. Fix: merge adjacent same-provider items in `runner/run_model_turn.ts:155`.
5. **Not worth doing for speed:** round 3 findings 2, 4, 5, 8 and 9 (persist, hashing, event retention, hooks, settings reads), and parallel tools (`PARALLEL_TOOLS.md`). Each costs milliseconds.

### Order of work

3 (no code) → 2 → 4. Finding 1 is a product decision.

### Landed (2026-11-15)

**Finding 2, a smaller fixed prefix**

- **`## Tools`:** each line is now `` `id` — summary ``. The `(Name)` and the per-category description lines are gone, and `toolCategoryRegistry` keeps labels only. That is −1.7 KB (~420 tokens) on every call.
  - The section still lists every eligible tool in a fixed order, so it does not change when `tool_search` loads a tool. Listing only the tools that are not attached would have changed the system prompt mid-run, so it was not done.
- **Run context:** every `##` section except the clock is now deduped against the last full copy. Before, only the file listing was. Memory and its sub-sections are covered whatever their names. Removed 2026-12-22, with the expansion under Trimming: run contexts are no longer saved.
  - In the saved chats, memory was identical in 28 of 28 consecutive runs, so each follow-up run carries about 7.5 KB (~1.9K tokens) less.
- **Trimming:** `fitModelContext` expands an "Unchanged" marker back to the full text, via `session/session_expand_run_context.ts`, when trimming drops the message that holds the full copy. Memory therefore cannot be lost near the limit.
  - Expansion runs inside every size check, so the estimate includes it. Requests that are not trimmed are untouched.

**Finding 4, merged reasoning items.** Adjacent string `provider_item`s of the same provider are merged (`session/session_merge_provider_items.ts`):

- at the end of each model turn;
- when a session loads (`sanitizeMessages`), which also shrinks old DeepSeek chats.

The wire is unchanged, because the reasoning text is joined with `''` either way. Items that are not strings are not merged.

**Mistral removed (2026-11-15):**

- the `@mistralai/mistralai` package, with its only exclusive dependency `@opentelemetry/semantic-conventions`;
- the `speech-complete` TTS and `transcription-stream` STT adapters;
- the `contentChunks` round-trip and the `mergeUserAfterTool` fold;
- the `'mistral'` provider tag in the LLM types;
- the Mistral cases in the unit tests.

No shipped manifest used any of these.

**Checked:**

- `typecheck:node` passes and eslint is clean.
- A bundled check passed on:
  - merge cases: DeepSeek strings, Mistral objects, mixed providers, load-time sanitize;
  - three runs of `addRunContext`: run 2 dedupes the file listing and all memory sections but keeps the clock; run 3 sends only the changed Facts;
  - `fitModelContext` with and without trimming: the first kept context is expanded, and the later one keeps its marker;
  - the new Tools format.

**Not run:** the unit suite. Tests that assert the `(Name)` format, the category descriptions or memory-in-full will need updating.

### Re-measuring

Re-run the per-call analysis over `run.jsonl` with a newer start date. It pairs each call with the previous call of its session and compares the `prefix` hashes to name the cause of a miss. Compare:

- the turn-1 hit rate per provider;
- the input tokens of a new chat's first call (target ≤ 9K after finding 2);
- the TTFT medians.

## Round 5 (2026-11-18)

Goal: measure the agent again after the round-4 landing, then fix what the data supports.

### Measurements

From `run.jsonl` since 2026-11-15 20:00: 31 runs, 133 model calls, 11 sessions.

**Tools now take longer than the model:** 704 s of tool time against 607 s of model time, out of 1,316 s of run wall time. This is the first time since round 1.

- `ask` took 285 s. That is the user thinking, not a cost.
- `process` took 270 s and `bash` took 62 s. Almost all of it came from one run (finding 1).

**Runs:** median 6.3 s, p90 79 s. Turns: median 2, p90 7, max 33. There were no retries, and every run ended in `run_finished`.

| Model           | Calls | TTFT median | Avg input | Cache hit | Turn-1 hit |
| --------------- | ----- | ----------- | --------- | --------- | ---------- |
| deepseek-flash  | 58    | 2.65 s      | 27.9K     | 92%       | 41%        |
| openrouter/auto | 54    | 3.56 s      | 26.2K     | 70%       | 43%        |
| mercury-2       | 16    | 1.09 s      | 12.3K     | 35%       | 13%        |
| gemini-2.5-pro  | 5     | 3.93 s      | 12.7K     | 56%       | 0%         |

**Cache misses** (below 50% hit), compared with the previous call in the same session:

- 13 had an identical prefix and came 0–40 s after the previous call, so the provider did not serve its cache: 7 on openrouter/auto and 6 on mercury.
- 5 came from a mode switch. Leaving short or matrix changes the system prompt.
- 1 came from a model switch.

**A new chat's first call** has a median of 10.6K input tokens over 10 new chats, 10.1K–12.8K. The round-4 target of ≤ 9K is not met.

**Parallel tool calls:** 74 tool turns had one call, and 32 had two to six.

### Findings, largest win first

1. **The bash and process wait limits forced extra turns.** One run in `ef1d88c7` took 33 turns, most of them waiting on a URL-check loop:
   - The model ran `sleep 45` to `sleep 280`, with `timeout` set to 120–320 s.
   - `bash` backgrounded each command after `yieldMs`, which defaulted to 10 s whether or not a timeout was set.
   - The model then called `process poll` with `timeout` set to 60,000–300,000 ms. That value was silently capped at 30 s.
   - So a wait the model asked for in one call took three: `bash`, `poll`, and a `bash` to check. Each extra call re-sent about 27K input tokens.

   Fixed, see Landed.

2. **`openrouter/auto` misses the cache on identical prefixes.** 7 calls missed within 0–5 s of the previous call in the same run, among them the largest inputs, 55–61K tokens. The trace does not record which backend served a call, so the cause is inferred: the router sends consecutive calls to different backends. This is configuration, not code: pin a concrete default model, or mark `auto` as uncached in the picker.
3. **A mode switch resets the cache** (5 misses, about 102K uncached tokens, 3% of all input). None of the misses came from `ask` and `approvalWindowId` (round 2). No change is proposed:
   - the cost is one uncached call per switch.
4. **The cold prefix is still above target**, and no cheap cut reaches it:
   - The system prompt is 20.4 KB: `## Tools` 5.8 KB, the acceptance contract 3.3 KB, `# Scripts` 3.2 KB, the agent runtime context 2.1 KB, and five smaller sections.
   - The run context is 8.9 KB. Memory `## Summaries` is 5.7 KB of it (15 entries, one of 1.6 KB). The file listing is 0.9 KB and already lists the root only.

   The largest movable piece is the summaries, about 1.4K tokens. Capping their count or length changes what the agent remembers, so it is a product decision.

5. **Mercury drops the cache on the provider side** (6 of 16 calls). There is nothing to fix in code; see `PROMPT_CACHE.md`.
6. **Web research already batches.** The line asking for independent calls in one response has been in `## Tools` since 2026-11-12, and it works. Of the turns that only searched or fetched, 13 of 15 on openrouter/auto and 14 of 17 on deepseek-flash made two or more calls. The long research runs (14 and 19 turns) are many rounds of batched calls, plus browser steps that must run in order. No change.
7. **Not worth doing for speed:** local overhead is still milliseconds (rounds 1–4).

### Order of work

Finding 1 is done. Findings 2 and 4 are product decisions, finding 5 is on the provider side, and findings 3 and 6 need no change.

### Landed (2026-11-18)

**Finding 1, longer waits** (`tools/core/bash.ts`, `tools/core/process.ts`):

- `bash` with a `timeout` and no `yieldMs` now waits for the command instead of backgrounding it after 10 s. It backgrounds only after 540 s, the largest `yieldMs`. Without a `timeout` it still backgrounds after 10 s.
- `process poll` now waits up to 540 s instead of 30 s.
- Both use one limit, `MAX_WAIT_MS`, which stays under the 10-minute tool-call timeout.

A command started with a `timeout` and without `background` now holds the turn until it ends or the timeout kills it. The user can still stop the run.

**Checked:**

- `typecheck:node` passes and eslint is clean on both files.
- A bundled check with real processes passed:
  - `sleep 12` with `timeout: 20` returned the finished result after 12 s. In the traces, such calls returned backgrounded at 10.0 s.
  - `sleep 12` with no timeout still backgrounded at 10 s.
  - `poll` with `timeout: 120000` on a `sleep 40` returned its output after 40 s. In the traces, such polls returned empty at 30.0 s.
  - `sleep 30` with `timeout: 12` was killed at 12 s and reported `timedOut`.

**Not run:** the unit suite. No existing test sets a bash `timeout` or polls for more than 30 s.

### On-demand memory summaries (2026-11-25)

Main chat now includes durable memory and selects saved conversation summaries by the words in the current request. The selection runs locally for each new request, including follow-ups. In a synthetic fixture with 15 summaries, an unrelated opening request included 93 bytes of memory from a 5,736-byte file. The 10.6K-token first call above was measured before this change. Replaced 2026-12-22: summaries are no longer sent, and the `memory` tool finds them with its `search` action.

### Re-measuring

Re-run the per-call analysis with `since` set after 2026-11-18, and compare:

- turns per run, p90;
- `process` tool time, and whether `bash` calls with a timeout still return at 10.0 s;
- the turn-1 hit rate per model;
- the input tokens of a new chat's first call (target ≤ 9K).
