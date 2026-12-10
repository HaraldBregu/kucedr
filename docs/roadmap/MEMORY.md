# 18. Memory and knowledge

Part of the [Roadmap](README.md). Status: 18.1, 18.2, 18.4 and 18.6 built; 18.3 dropped (one memory for all workspaces, except a sealed case); 18.5 in part. Memory updated once a chat goes idle, as changes and with the chat's own model, is [Performance](PERFORMANCE.md) 2.19 (built 2026-12-03, not run in the app). 18.7–18.9 built 2026-12-09 (not run in the app); 18.10 added 2026-12-09.

## What exists today

- Memory is built automatically from chats (`src/main/memory`). The Settings page is configuration
  only, "not a memory-file editor" ([Settings](../ui/SETTINGS.md)), so the user cannot see or
  correct what the agent remembers from inside the app.
- Forgetting happens later in the background; the model has no tool to remember or forget on
  request ([FEATURES.md](../FEATURES.md)) _(not verified in code)_.
- Knowledge is a local store with an optional remote mirror and a consent step
  ([KNOWLEDGE_VECTOR.md](../KNOWLEDGE_VECTOR.md)). Its refresh runs only while the app is open.

## Features

| # | Feature | What the user gets | Builds on | Size |
| --- | --- | --- | --- | --- |
| 18.1 | See and edit memory | A page listing what the agent remembers, where each item came from, with edit and delete. **Built 2026-11-25**: Settings › Memory lists each `MEMORY.md` record with its section, source chat (a `kucedr:source` marker stamped by the generator and `remember`) and date; edit and delete go through the module's lock. Checked in the app with memory seeded by a mock model; races with the generator checked against the service | The memory files | M |
| 18.2 | Remember and forget in chat | "Remember this" and "forget that" take effect at once and say what changed. **Built 2026-11-25**: `remember` and `forget` tools in main chats (explicit request only, permission configurable) return the saved or deleted facts. Checked in the app with a mock model calling both | The memory module | S–M |
| 18.3 | Memory per workspace | Work and personal memory kept apart. Built 2026-11-26 with [workspaces](WORKSPACES.md) 10.2, then dropped 2026-11-27: one memory serves every workspace ([Workspaces](WORKSPACES.md)); only a sealed case (10.10, 2026-12-02) keeps its own memory, knowledge and Library | [Multiple workspaces](WORKSPACES.md), 10.2 and 10.10 | M |
| 18.4 | Knowledge sources at a glance | Each source shows when it was last indexed, how much it holds, and any error | Built 2026-11-26: each configured source folder shows its indexed file and passage counts, last index time, and indexing error or skipped-file count. Counts come from the active vector index and errors from the latest indexing run | S |
| 18.5 | Refresh while closed | Knowledge stays current when the window is closed | Run while closed ([Automation](AUTOMATION.md), 16.7). Already there (2026-11-28 code check): scheduled indexing in the main process (`rag_schedule.ts`, default daily at 03:00, Settings → Knowledge), which keeps running with the window hidden. Left: after the app has quit (16.7), workspaces other than the default, and reindexing when files change | L |
| 18.6 | Agent uses knowledge well | The agent knows what the knowledge base holds, finds exact names and codes, searches in milliseconds and reindexes only what changed ([KNOWLEDGE_RETRIEVAL.md](../KNOWLEDGE_RETRIEVAL.md)). **Built 2026-11-24** (steps 1–5) | `query_knowledge`, the vector store | L |
| 18.7 | Forget everywhere | A forgotten fact is gone from every place it was copied to, so no later turn can recall it | Built 2026-12-09, not run in the app: each turn rewrites the memory section of the chat's stored run contexts to the records still in memory (forgotten, edited and retired ones drop out), so nothing replays; the cost is that the cached prompt prefix is rebuilt from the first changed turn, once, and only after a forget, edit or retirement. A record the memory model removes without a replacement is deleted and suppressed; leftover temporary files in the memory folder are swept at start. Not covered: compaction summaries, and continuation lines of a multi-line summary | M |
| 18.8 | Memory with a budget in chat | A new chat gets the memories that matter, within a fixed size | Built 2026-12-09, not run in the app: the chat carries at most 20 records and 3,000 characters, records saved by `remember` first, then newest first; voice recall breaks equal matches by newest | M |
| 18.9 | Old and conflicting memories retired | A newer statement visibly replaces the older one, a dated plan expires, and a contradiction is flagged instead of both being kept | Built 2026-12-09, not run in the app: a record the memory model replaces is kept as retired with the reason, a dated plan or an item awaiting for over 30 days expires, retired records are listed in Settings > Memory and are never sent to a model, and records stating two values for the same thing are flagged. Contradiction detection is a pattern match ("is", "lives in", "works at"), not a model check | M |
| 18.10 | Memory checked with a real model | The ten scripted conversations and twenty recall probes run against a live model | Added 2026-12-09. The suites in `tests/unit/main/agent/memory` script the model's answer, and all twenty recall probes pass (the last three known misses fixed 2026-12-10, not run in the app: voice recall matches whole words, or a prefix of four or more letters, so 'cat' no longer hits 'category'; a small built-in list of related words (likes/prefers, lives/home, works/job, budget/spend, app/product, trip/travel, study/learn) widens the query; up to six profile and preference records are always recalled instead of four). Needs a key or a local model. Harness built 2026-12-09, not run live: ten conversations in `tests/unit/main/agent/memory/live.json` (qualifiers kept, changed preference replaced, near-duplicates merged, quoted 'forget' ignored) run through `generate.ts` and the `LlmModel` adapter; checks are deterministic and a table with the token count is printed. Run `KUCEDR_LIVE_MEMORY_KEY=… KUCEDR_LIVE_MEMORY_PROVIDER=<catalogue id> KUCEDR_LIVE_MEMORY_MODEL=<model> node scripts/memory-live.mjs` (`--dry` prints the plan; optional `KUCEDR_LIVE_MEMORY_BASE_URL`); the Jest file `live.test.ts` is skipped without those variables. The twenty recall probes are not covered | S |

## Open decisions

- **Deleting a chat** should also remove what was remembered from it ([Privacy](PRIVACY.md), 1.1).
- **Local embedding** for knowledge is in [Local models and offline use](LOCAL.md), 15.3.
