# 2. Performance and agent efficiency

Part of the [Roadmap](README.md). Status: 2.1–2.4 and 2.6–2.8 built; the long-chat result of 2.5 reopened 2026-12-02 (see 2.7); 2.9–2.22 added 2026-12-02. Spend tracking reports provider-returned costs when model manifests identify the response field; it does not estimate prices when unavailable.

Agent-turn speed has five measured rounds in [AGENT_TURN.md](../AGENT_TURN.md). The model call
dominates, so the features that matter reduce turns and prompt size, then make the app feel instant
around the model. The baseline for streaming, startup and bundle size (2.7) is below.

On 2026-12-01 the product mission (in the product docs, kept outside this repo) named agent
performance one of three points that come first, with privacy and cryptography: fewer model calls
per task, an earlier first token, fewer tokens and more cache hits per task, and long chats that
stay smooth, each measured per task. Its items are 2.9–2.22, added 2026-12-02 with evidence from a
code audit of `dev` at `5ac9e275c5`. [Open items](OPEN.md#the-three-pillars-added-2026-12-02) gives
their order, and [Targets](#targets) says when each is done.

| # | Feature | What the user gets | Builds on | Size |
| --- | --- | --- | --- | --- |
| 2.1 | Automatic compaction | Main chats can summarize older turns as they approach the model’s context limit. An expandable marker shows the summary, and the original messages remain readable and searchable | Built. With a known context window, the app attempts compaction at 80% of the available input budget using the configured compaction model or the chat model. Existing context trimming handles an unavailable summary | M |
| 2.2 | Run insights | Per reply: time to first token, turns, tokens, cache hits and cost, with a timeline of model and tool steps | Built: open Run insights from a reply’s actions. Reads the local session trace on demand. Shows reported cost when available for the whole run. Older replies use their timestamp when it identifies one run | M |
| 2.3 | Run budgets | Set optional turn and token limits in Settings → Chat. The run warns at 80% usage and pauses before a call would exceed the allowance | Built. Stop ends the run. Continue authorizes one main chat model call. Compaction and delegated model calls are outside these limits | S |
| 2.4 | Lighter first message | A smaller opening prompt when saved conversation summaries are unrelated to the request | Built. Main chat keeps durable memory and recalls summaries matching the current request, including follow-ups. In a 15-summary fixture, an unrelated opening request included 93 bytes of memory from a 5,736-byte file. Live provider latency remains unmeasured ([measurement](../AGENT_TURN.md#on-demand-memory-summaries-2026-11-25)) | S–M |
| 2.5 | Smooth streaming | Replies stream without stutter in long chats | Measured 2026-11-26 in a new chat: a 600-chunk reply streams at 60 fps, with no frame over 50 ms and no long task. Reopened 2026-12-02: the check sends its 20 one-line turns to another chat and then types into the chat on screen (`scripts/perf.mjs:48-51,95-105`), so a long chat was most likely never measured. 2.7 measures it; 2.10 is the fix | M |
| 2.6 | Instant start and sidebar | Window appears before background services start; the chat list updates on change | Built 2026-11-26. The sidebar reloads on session-folder changes instead of polling. Workspace and Shiki code load on demand. The production performance check measured a 3,687 KB largest renderer entry chunk, down from 4,037 KB in the 2026-11-25 fresh run. The current run measured 537 ms to first window and 649 ms to first render; startup remains sensitive to host load. | M |
| 2.7 | Performance check | A repeatable measurement of start time, streaming smoothness and bundle size, run before each release | Built 2026-11-25: `npm run perf` (`scripts/perf.mjs`) after `npm run build`; listed in the release preflight ([Development](../DEVELOPMENT.md#release-preflight-for-every-product)). Not in CI. Amended 2026-12-02, left: open a seeded 100-turn chat with tool results before streaming into it, and record the time to open it and the memory the main process and the window use | S |
| 2.8 | Spend tracking | Built 2026-11-26. Settings → Usage shows reported cost totals by month, provider, and chat from local run traces. It reads response costs through the model manifest's `costUsdPath`; token totals remain visible when no cost is reported. Current manifests declare provider-returned cost fields for OpenRouter. No price estimate is shown when a model does not report a cost. | Shares run usage with 2.2 | M |
| 2.9 | Every model call traced | Run insights, Settings → Usage and run budgets also count memory rewrites, compaction and subagent calls, each marked with its purpose | Added 2026-12-02. Today these calls write no trace: compaction drops its own events (`src/main/agent/compaction/summarize.ts:48-69`), subagent sessions have no folder, so `appendRun` returns early (`src/main/agent/tools/core/subagents.ts:70-73`, `src/main/agent/session/session_append_run.ts:12`), and memory calls go through `LlmModel.generate` with no trace (`src/main/memory/index.ts:71-95`). Builds on 2.2 and 2.8 | S |
| 2.10 | Long chats stream smoothly | The work done for each streamed piece no longer grows with the chat: message rows and their Markdown are cached, links and the outline are worked out per message, deltas are applied once per animation frame, only the new part of a tool argument is sent, and events stop piling up while a chat is opened. A virtualised list comes after | Added 2026-12-02. Today every delta re-renders every message and re-parses every Markdown block, because `AssistantMessage` builds a new components object on each render (`src/renderer/src/pages/home/components/AssistantMessage.tsx:217-258`); this also remounts images and players in older replies. Every delta rescans every link in the chat (`src/renderer/src/pages/home/Page.tsx:603`), and the outline measures every turn (`pages/home/Outline.tsx:12-45`). Each tool-argument delta carries the whole argument so far, and the main process keeps every event until the run ends (`src/main/agent/agent.ts:455-458,820-836`): in a script of 2026-12-02 a 32 KB argument kept about 129 MB, and keeping the whole argument only on the latest stored delta of each tool call cut that to 0.8 MB with no change to the event type the SDK exports. The link scan also stringifies every tool input and output on each delta; caching links per message works, because the reducer keeps unchanged messages by identity. Estimated 33 ms per delta at 20 replies and 167 ms at 100 (Node, 2026-12-01). 2.7 shows the effect | S, then M |
| 2.11 | Research benchmark | Six investigation tasks on five providers, one of them local: turns, tokens, cache hits, time, cost and pass rate per task, published as totals; traces stay on the owner's machine | Added 2026-12-02. Tasks: a company profile, three documents compared, a report filled from five pages, an adverse-media screen with subagents, three follow-ups sent after 1, 4 and 10 minutes, and a capture. Each run three times; report the median, the worst run and whether all three passed. Public material only. Needs 2.9, and 15.6 for the local row | M |
| 2.12 | One effort per chat | The reasoning effort is the user's choice, or one default per chat (proposed: medium until 2.11 shows a better one), shown in the composer and the same in every language, with no upward ratchet | Added 2026-12-02. Today the window picks it from English keywords, a code fence or a prompt over 500 characters, and within a chat it only goes up unless the user saved an effort for the model (`src/renderer/src/pages/home/hooks/useHomeAgent.ts:32-77,254-271`). Time to the first answer token on Claude Sonnet 5.5: 3.6 s at low effort and 11.0 s at high (Artificial Analysis, read 2026-12-01) | S |
| 2.13 | Failures show within 30 s | One retry rule (three attempts with jitter and `Retry-After`), SDK retries off, a first-token timeout, and a "retrying" note in the chat | Added 2026-12-02. Today the run retries twice (`src/main/agent/runner/run_model_turn.ts:49,269-279`), and each SDK client, made new for every call with no `maxRetries` or `timeout`, adds two retries and a 10-minute timeout (`src/main/models/adapters/llm/llm_model.ts:777-792`): up to 9 attempts per call. The Anthropic SDK waits out any `Retry-After` without the abort signal, so Stop cannot end that wait; errors that arrive inside an open stream (overloaded, rate limit) are not retried, and "Rate limit exceeded" is read as a context overflow; a stalled call ends only after 10 minutes without an event (`src/main/agent/agent.ts:388-396`). Overlaps [Reliability](RELIABILITY.md), 5.4 | S |
| 2.14 | Compaction at any window size | Compaction at a fixed size whatever the model's window (proposed: 200K estimated tokens), a summariser sized for it, no new attempt after a failure, and long tool output cut keeping its end | Added 2026-12-02. Today compaction starts at 80% of the input budget (`src/main/agent/runner/run_model_turn.ts:73-86`), about 790K–800K estimated tokens on 1M-window models; the summariser takes at most 16 chunks of 96,000 characters (`src/main/agent/compaction/summarize.ts:11-13,32-39`) and holds the turn for up to 5 minutes with nothing shown; a failure is swallowed and tried again on the next run. Tool output keeps only its head (`src/main/agent/runner/run_limit_output.ts:3-16`), which can leave invalid JSON. Needs 2.9 | S–M |
| 2.15 | Read-only tools run together | Searches and page fetches the model asks for in one turn run at the same time | Added 2026-12-02. Today calls run one after another (`src/main/agent/runner/run_tool_calls.ts:18-40`); only `subagent` runs tasks in parallel, under one limit of 3 for the whole app (`src/main/agent/tools/core/subagents.ts:192-216`). 32 of 106 tool turns asked for two to six calls (2026-11-18); at the 2026-11-14 median, three searches would take about 1.1 s instead of 3.3 s | S–M |
| 2.16 | Cache-stable tools and skills | `subagent` loaded from the start, loaded skill text placed after the history, and tools loaded without breaking the cache where a provider allows it, declared in manifests | Added 2026-12-02. Today `subagent` is not preloaded (`src/main/agent/runner/run_stream.ts:342,356-389`), so the first delegation costs a turn; skill text goes before the history (`run_stream.ts:583-591,633`, `run_model_context_budget.ts:60,67`); each `tool_search` load changes the tool list, which is part of the cached prefix | M |
| 2.17 | Chat list and opening without full loads | Titles stored with the chat, attachments not read just to list or open one, and the folder watcher ignoring files that are not messages | Added 2026-12-02. Today the list loads and hydrates every untitled chat to cut a 60-character title (`src/main/agent/session/session_list_sessions.ts:15-41`) and decrypts each `info.json` up to five times; it is rebuilt after every write in the sessions folder (`session_watch.ts:8-12`) and on every change in message count in the sidebar; Settings → Usage fully loads every untitled task, health and voice session. 23–137 ms per refresh on synthetic chats (2026-12-01) | S |
| 2.18 | Cache settings that keep less | A per-chat cache key derived on the machine instead of the chat's id (for example a truncated HMAC-SHA256 of the provider and chat ids under a random secret kept on the machine), `in_memory` cache retention on gpt-5.4, and Anthropic's 1-hour cache as an option, off by default | Added 2026-12-02. Today the chat's random id goes to OpenAI (GPT-5.4 and 5.5), OpenRouter and xAI as the cache key, the same value to every provider a chat switches to (`src/main/models/adapters/llm/llm_model.ts:241-242,698`, `headers.ts:3-8`); v1.2.0 sent none. No manifest sets `prompt_cache_retention`. See the open decision in the [README](README.md#open-decisions-for-the-three-pillars) | S |
| 2.19 | Memory rewrite off the chat path | Memory is written when a chat goes idle, as changes rather than the whole file, with the chat's own model or a small or local one | Added 2026-12-02. Today every main run, message edit and voice session queues a rewrite of up to 4,096 output tokens and up to 20 calls (`src/main/memory/service.ts:358-392`), with the chat model copied when memory first ran (`src/main/memory/index.ts:38-45`), so a chat on a local model can have its memory rewritten by a hosted one; it also runs at launch and on wake, and voice runs one after every user turn and every reply. The model must return the whole of MEMORY.md, so past about 55–70 records the 4,096-token output is cut and the same batch is retried after every reply, at launch and on wake. Found the same afternoon: the copy comes from the global chat profile, so a workspace or sealed case set to a local model is rewritten by the hosted one too (`src/main/agent/agent_store.ts:122-127,157-159`); turns that ran on a local model must be marked processed, or the next hosted turn in that chat sends them (`src/main/memory/service.ts:358-364`); and each successful rewrite replaces the file whole, so a record the model drops or rewords is lost with no notice (`src/main/memory/service.ts:401-411`). Needs 2.9 | M |
| 2.20 | A smaller fixed prompt | A new chat's first call at 9K tokens or less: media, computer and case tools load on demand, the browser and shell schemas shrink, and rules stated twice appear once | Added 2026-12-02. Measured 2026-12-02 with a stub build without search, knowledge, MCP or a profile: a system prompt of 19,447 bytes, with `## Tools` listing 48 tools including the 27 attached ones, and 24,509 bytes of tool schemas, of which `use_computer` (2,294) and the three case tools (1,801) are new (`src/main/agent/runner/run_stream.ts:356-389`): about 12.5–14.5K tokens. The case tools and `use_computer` go with every request, even outside a sealed case or with computer use off, where they cannot run; outside a sealed case the model can still pick `scan_link` or `screen_entity`, which ask for approval and then fail. 2.11 checks quality | M |
| 2.21 | Honest output limits | Each model gets its real output limit from its manifest; a reply cut at the limit is marked and can continue | Added 2026-12-02. Today every Anthropic, OpenAI, xAI and Inception model, and IteraCompute's Qwen and OpenRouter Auto, gets 8,192 tokens (`src/main/agent/runner/run_model_output_limit.ts:3,26-34`), even where 128,000 is declared; a reply cut there ends the run as if complete (`run_stream.ts:692-721`), and run budgets can lower the cap without saying so. Reasoning can use up the whole cap and leave an empty turn, which is retried twice with the same cap; non-streaming Claude calls from tasks and health checks fail when the cap is above 21,333 tokens | S |
| 2.22 | Fewer waits before the first call | MCP connections kept between runs, and a provider's model list read from its cache instead of awaited on the first turn | Added 2026-12-02. Today MCP connections live for one run (`src/main/agent/tools/mcp/loader.ts:19,55-75`): the first MCP call of a run took 1.3 s against 0.17 s for later ones (2026-11-10). The first turn after launch with a model outside the catalogue waits up to 10 s for its `modelsUrl` (`src/main/models/live.ts:20-25`), although the list is already cached on disk. Shared clients connect without the run's AbortSignal (`loader.ts:58` passes it today), are keyed by server id and catalogue identity, and close when that identity changes, the server is deleted or its plugin is disabled | S–M |

Fixes the audit found in the same code, such as tool-argument events that grow with the square of
the argument and health checks that resend every earlier check, are in
[Fixes from the code audit](FIXES.md#performance).

## Targets

Each target is checked by the research benchmark (2.11) or the performance check (2.7). Baselines
are from the dates given; none is measured per task yet.

| Target | Baseline | Items |
| --- | --- | --- |
| Every model call the app makes is in `run.jsonl` with its purpose, and the count matches the provider's usage page | Memory, compaction and subagent calls missing (by reading, 2026-12-02) | 2.9 |
| Turns spent without need (a lone `tool_search`, a retry, a nudge, a failed compaction) are at most 10% of a task's model calls | `tool_search`-only turns 3% (2026-11-10); the rest not counted | 2.9, 2.16 |
| The app takes under 50 ms (p95) from Send until the request leaves | 21 ms on average at run start (2026-11-10) | 2.22 |
| On follow-ups, the median time to first token falls by 30%, with no fall in the pass rate | 1.09–3.93 s by model over all calls (2026-11-18) | 2.12 |
| A stalled provider is reported within 30 s, after at most 3 attempts | Up to 9 attempts and 10 minutes (by reading) | 2.13 |
| At least 70% of a follow-up's first call comes from the cache on Anthropic, OpenAI, DeepSeek and xAI | 79–86% on three routes; no clean figure for Anthropic or OpenAI direct (2026-11-15) | 2.16, 2.18 |
| A new chat's first call carries at most 9K input tokens | Median 10.6K (2026-11-18); 12.5–14.5K estimated (2026-12-02) | 2.20 |
| No call carries more than 200K input tokens, and no compaction fails | Compaction starts near 800K on 1M-window models (by reading) | 2.14 |
| A 600-chunk reply streamed into a 100-turn chat with tool results holds 60 fps, with no frame over 50 ms | Not measured (2.5 reopened) | 2.7, 2.10 |
| A chat-list refresh takes under 10 ms of main-process time with 200 chats | 87–137 ms on synthetic chats (2026-12-01) | 2.17 |
| A benchmark task finishes on a local model with no prompt cut short | Every call cut to 4,098 tokens (2026-11-27) | 15.6 |
| The benchmark gives the cost per task for every hosted route | Reported by OpenRouter only | 2.8, 2.11 |
| Start-up stays at or under 650 ms to first render | 649 ms (2026-11-26) | 2.6, 2.7 |

## Performance check (2.7)

`npm run perf` measures a built app. Baseline, 2026-11-25, on the development Mac (Apple
silicon), from a clean production build of `dev` on that date:

| Measure | Value |
| --- | --- |
| Main bundle | 1,562 KB |
| Preload bundle | 107 KB |
| Renderer bundle | 19,603 KB; largest chunk 4,114 KB |
| Launch to first window (median of 3) | 578 ms |
| Launch to first render (median of 3) | 705 ms |
| 600-chunk reply, new chat | 3.8 s at 60 fps; 0 frames over 50 ms; longest frame 18 ms; 0 long tasks |

Four runs of the script gave medians of 551–636 ms to the first window and 655–783 ms to the
first render, with the same streaming numbers each time. Launch times
include Playwright's own start-up, so compare them only with other runs of the script. Both
jank probes were checked by blocking the page for 300 ms during a stream: the frame probe
reported a 282 ms frame and the long-task probe one 300 ms task.

Latest run, 2026-11-26, after lazy-loading Shiki and adding the long-chat scenario:

| Measure | Value |
| --- | --- |
| Main bundle | 1,604 KB |
| Preload bundle | 109 KB |
| Renderer bundle; largest entry chunk | 19,650 KB; 3,687 KB |
| Launch to first window | 537 ms |
| Launch to first render | 649 ms |
| 600-chunk reply after 20 turns were seeded in another chat | 3.84 s at 60 fps; 0 frames over 50 ms; longest frame 18 ms; 0 long tasks |

Streaming is smooth in a new chat. The 20-turn run most likely streamed into an empty chat as
well, since the seeded turns go to another session and the composer sends to the chat on screen,
so smoothness in a long chat is not measured yet (2.7, amended 2026-12-02). The sidebar's 1.5 s
re-read is gone (2.6), and the largest renderer entry chunk is 350 KB smaller than the 2026-11-25
fresh-run measurement. The total renderer bundle remains similar because code loaded on demand
still contributes to the emitted-file total.
