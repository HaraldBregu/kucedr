# Prompt cache

Every model call of a run sends the whole context again: the tools, the system prompt, then the history. A provider can reuse the work it did for the unchanged start of a request, which makes the answer start sooner and the input cheaper. This page says what the app does so that the start stays the same from call to call, what it sends to ask for caching, and how to find out why a call was not served from the cache. The run itself is described in [AGENT.md](AGENT.md).

## What is cached

The cache is the provider's. The app stores no prompts or answers for reuse; it only keeps requests alike and passes on the hints a provider needs.

A provider matches a request from its first byte on. A request has three parts, and a change in one part ends the reuse for that part and for what follows it:

1. the tool list (names, descriptions, schemas, order),
2. the system prompt,
3. the history, message by message.

So the app keeps what changes rarely at the front and what changes often at the end, and adds to the history instead of rewriting it.

## What keeps a request the same

### System prompt

- The system prompt is built once and reused for the next turns. It is rebuilt only when the tools, the tools listed for loading, the profile documents or the MCP servers changed.
- Its parts are in a fixed order, from the most stable to the least: the fixed rules and the profile, the workspace, the list of tools that can be loaded, the run context, the MCP servers, memory, and last the notes of the run. The order is in [AGENT.md](AGENT.md).
- The list of tools that can be loaded names every eligible tool outside the starting set, in a fixed order and without a mark for loaded or not loaded, so loading a tool does not change it.

### Run context and memory in the system prompt

The run context, the MCP servers and memory are part of the system prompt. They are not saved in the chat and not sent as messages.

- The run context is taken once at the start of a run: the root folder with its top-level names, the date, the knowledge card, the built-in tools that wait to be loaded, a line about newer memory, and the engine's note about running commands, tasks and bots.
- The date has no time of day. The model reads the clock with a tool when the time matters.
- Within a run the run context does not change. Between two runs it changes only when one of its inputs did, for example a new top-level file, the next day, or a built-in tool loaded in the run before, which then leaves the list of tools that wait to be loaded.
- Notes that arise during a run, such as the warning near a limit or the demand for a final answer, are added after everything else.
- Chats stored by earlier versions hold run contexts as internal user messages. They are left out when the chat is read.

### The held copy of memory

Memory is rewritten in the background, after replies and by other chats. If every rewrite reached the system prompt, each chat would lose its cache each time. So a chat keeps the copy of memory it was given (`src/main/agent/runner/run_held_memory.ts`).

- The copy is the memory text for the prompt, with its facts capped at 6,000 characters, without the line this chat left in memory about itself. It is not ranked against the message, so it does not differ from message to message.
- The system prompt says when the copy was taken: "Memory as of YYYY-MM-DD HH:MM UTC".
- Only main chats with memory in chats switched on get it; an anonymous chat gets none. See [MEMORY.md](MEMORY.md).

A chat takes a new copy when one of these holds:

| Condition                                                  | Why                                                                                             |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| The chat has no copy yet                                   | Copies are kept in the app's memory only, so every chat takes one after a restart               |
| The last model call of the chat is 30 minutes or more back | By then most providers have dropped the chat from their cache, so a new copy costs nothing more |
| The provider or the model of the chat changed              | Another model has another cache                                                                 |
| A line of the copy is no longer in memory                  | It was forgotten, edited or replaced, and the chat must not go on using it                      |
| A compaction of the chat succeeded                         | The history changed anyway                                                                      |
| The chat was cleared                                       | It starts over                                                                                  |

When other chats saved facts after the copy was taken, the run context gets a section `## Newer memory` with the time of the last one, and the model can look them up with the `memory` tool. The section is added only when the run has that tool.

### History

- Messages are only added. A stored message is sent the same way in every later call.
- Reports the app saved in a chat as `system` messages stay at their place and are sent as internal user messages. They are not moved into the system prompt.
- The text of a loaded skill is not saved. It is sent as an internal message at a fixed place: before the first reply of the unbroken run of replies that carry the skill, or after the history while no reply carries it yet. Unloading or editing a skill changes the request from that place on, not from the first message. See [SKILLS.md](SKILLS.md).
- Follow-ups are added as user messages at the end.

### Tools

- A run starts with the same small set of tools in the same order: the core tools, the engine's own tools, and the tools of MCP servers set to load at once. Nothing is chosen from the words of the message.
- A tool loaded with `tool_search` is added at the end. Later runs of the chat restore the loaded tools from the stored `tool_search` results, in the order they were loaded, so the list a run starts with is the list the last one ended with.
- **Deferred tools.** On a model whose manifest has `cache.deferTools: true` and the `messages` protocol, every call sends every eligible tool. Tools outside the starting set carry `defer_loading: true`, and the result of a `tool_search` carries a `tool_reference` block for each tool it loaded. The tool list is then the same before and after a load. A loaded tool whose `tool_search` result is no longer in the sent history is sent as a normal tool. Deferred schemas are left out of the token estimate until a result in the history refers to them.
- On every other model a load changes the tool list once; the tool then stays for the chat.

Tool loading is described in [TOOLS.md](TOOLS.md).

## What changes a request

| What happens                                                             | Part that changes                                                                                                                                                                                           |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Another provider or model is picked                                      | Everything; the chat also takes a new copy of memory                                                                                                                                                        |
| A tool is loaded on a model without deferred tools                       | The tool list, once                                                                                                                                                                                         |
| An MCP server is switched on or off, or its tools change                 | The system prompt, and the tool list when its tools load at once                                                                                                                                            |
| A profile document is edited                                             | The system prompt, from the profile on                                                                                                                                                                      |
| A new run finds other top-level files, another date, other bots or tasks | The system prompt, from the run context on                                                                                                                                                                  |
| A tool was loaded in the run before                                      | The system prompt of the next run: from the run context on for a built-in tool, which leaves `## Tools to load`; from the MCP servers section on for an MCP tool, whose server line counts the loaded tools |
| The chat takes a new copy of memory                                      | The system prompt, from the memory section on                                                                                                                                                               |
| A note of the run is added                                               | The end of the system prompt                                                                                                                                                                                |
| A skill is loaded, unloaded or edited                                    | The history, from the skill's place on                                                                                                                                                                      |
| A message is edited and sent again                                       | The history, from that message on                                                                                                                                                                           |
| The context is cut to fit, or older messages are replaced by a summary   | The history, from the first changed message on                                                                                                                                                              |
| The model gets its one more try for a final answer                       | The tool list, and the system prompt from `## Tools` on: that call is sent without tools and without the list of tools that can be loaded                                                                   |

## The cache key

Some providers route the requests of one conversation to the same cache when each request carries the same key. The app derives that key; it never sends the chat id.

- The key is an HMAC-SHA-256 over the provider id and the chat id, cut to its first 32 hexadecimal characters (`src/main/models/adapters/llm/key.ts`).
- The secret of the HMAC is 32 random bytes that the app creates once and keeps in `settings/cache_key` in its data folder.
- The provider id is part of the input, so two providers get different keys for the same chat, and a provider cannot derive the chat id from its key.
- The key is sent only when the manifest of the model names a place for it: `sessionKey` or `sessionHeader`. A request option of the same name, set by the manifest or the user, is kept and not overwritten.
- Only model calls of a run carry it. The summary calls of compaction have none.

## Cache fields of a model manifest

Nothing in `src` names a provider for caching. What a model is sent comes from the optional `cache` block in its metadata (`ModelCache` in `src/shared/model_types.ts`), which a provider plugin sets in its manifest.

| Field           | Type          | Effect                                                                                       |
| --------------- | ------------- | -------------------------------------------------------------------------------------------- |
| `sessionKey`    | string        | Name of the request body field that gets the cache key                                       |
| `sessionHeader` | string        | Name of the HTTP header that gets the cache key (`chat-completions` only)                    |
| `breakpoints`   | `["system"]`  | Marks the end of the system prompt as a point the provider caches up to                      |
| `deferTools`    | boolean       | Sends every eligible tool with `defer_loading` (`messages` only)                             |
| `readTokens`    | list of paths | Where the usage object reports tokens read from the cache; the first path with a number wins |
| `writeTokens`   | list of paths | The same for tokens written to the cache                                                     |

- Paths are dotted and start at the response object that holds the usage, for example `usage.prompt_tokens_details.cached_tokens`.
- `requestDefaults` is a metadata field of its own, beside `cache`. Its entries are merged under the options of a call, so a plugin can set a fixed cache option of its provider there.
- A model found by discovery takes the metadata of its provider's discovery manifest, merged with the first matching entry of `families`. The merge is shallow: a family that sets `cache` replaces the whole block and must repeat the fields it wants to keep. See [DYNAMIC_PROVIDERS.md](DYNAMIC_PROVIDERS.md).
- Without a `cache` block a model is sent no key and no breakpoint. Hits are still read from the standard fields of its protocol.

## What each protocol is sent

The request is built per protocol in `src/main/models/adapters/llm/llm_model.ts`. Calls that do not stream are built the same way.

| Protocol           | Always                                                                                          | With `breakpoints: ["system"]`                                                                                                                                                                        | Usage read                                                                                              |
| ------------------ | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `messages`         | A top-level `cache_control: { "type": "ephemeral" }`; a request option of that name replaces it | The system prompt as one text block with `cache_control`, instead of a string                                                                                                                         | `cache_read_input_tokens` as read, `cache_creation_input_tokens` as written; both count as input tokens |
| `responses`        | `store: false`; nothing for the cache                                                           | The system prompt as the first `developer` message, its text carrying `prompt_cache_breakpoint: { "mode": "explicit" }`, instead of `instructions`; not when the request has a `previous_response_id` | `input_tokens_details.cached_tokens` as read, `input_tokens_details.cache_write_tokens` as written      |
| `chat-completions` | Nothing for the cache                                                                           | The `system` message with its content as one text block with `cache_control`                                                                                                                          | `prompt_tokens_details.cached_tokens`, else `prompt_cache_hit_tokens`, as read                          |

- `sessionKey` works on all three protocols, `sessionHeader` on `chat-completions`, `deferTools` on `messages`.
- `readTokens` and `writeTokens` are applied last on all three and replace the standard fields when a path matches.
- Protocols and how a model gets one are in [PROVIDERS.md](PROVIDERS.md).

### What the provider plugins declare

Provider plugins come from the catalogue, not from this repository. The plugins registry behind the catalogue has these cache fields in its source:

| Plugin           | Models                    | Fields                                                                                                                       |
| ---------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Anthropic        | All language models       | `breakpoints: ["system"]`, and `deferTools: true` in its newest source                                                       |
| OpenAI           | gpt-5.4 and gpt-5.5 lines | `sessionKey: "prompt_cache_key"`                                                                                             |
| OpenAI           | gpt-5.6 and gpt-6 lines   | `breakpoints: ["system"]`                                                                                                    |
| OpenRouter       | All language models       | `sessionKey: "session_id"` and a `writeTokens` path; models whose id starts with `anthropic/` also `breakpoints: ["system"]` |
| xAI              | All language models       | `sessionHeader: "x-grok-conv-id"`                                                                                            |
| Inception        | The Mercury chat models   | A `readTokens` path                                                                                                          |
| CheaperInference | All language models       | `sessionHeader: "x-ci-prompt-cache-session"` and a `writeTokens` path; Claude models also `breakpoints: ["system"]`          |

Which version of a plugin the catalogue offers is decided by what is registered there, so an installed plugin can lack a field of this list. The other provider plugins declare nothing, so their models are sent no key and no breakpoint.

## Reading hits and finding the cause of a miss

**In the app.** The figures are shown only when the provider reports them.

- The usage line under a chat shows **Cache hit** with the share of the chat's input tokens that came from the cache.
- The tooltip of the context figure shows "Cached N% of input last turn, M% this chat".
- The **Performance** panel of a reply has the row **Cached input tokens**.
- Cost uses the model's price for cached input and for cache writes; each falls back to the normal input price when the manifest has none.

**In the run log.** Each model call writes two events to `run.jsonl` in the chat's folder:

- `model_call_start` carries `prefix: { tools, system, messages }`. `tools` and `system` are one short hash each and `messages` is a list with one hash per message. A hash is the first 10 hexadecimal characters of a SHA-256 over the JSON with sorted keys. The tool hash covers id, description, schema and the deferred mark of every tool, in order. The system hash covers the system prompt as sent, notes included.
- `model_call_end` carries `usage.cachedTokens` and `usage.cacheWriteTokens` when the provider reported them.

To explain a miss, compare the `prefix` of the call with that of the call before it in the same chat:

1. `tools` differs: the tool list changed.
2. `system` differs: the system prompt changed. `SYSTEM.md` in the chat's folder holds the last one sent.
3. An early entry of `messages` differs: the history was rewritten from that message on.
4. Nothing differs up to the end of the earlier call and the call still read nothing: the provider did not have the entry any more, or did not find it.

## Measurements

Dated records from the run logs of the owner's installation. All were taken before 2026-12-22, when the run context and memory became part of the system prompt. Nothing later is recorded.

- **2026-09-23 to 2026-11-11**, 2,112 model calls: only 13 carried cache data, because the field was added to the log on 2026-11-11. On `openrouter/auto`, turns 2 and later of a run reused 72.5 % of their input, and turn 1 of every run missed (0 of 75,456 tokens over 6 calls).
- **2026-11-12 to 2026-11-14**, 37 runs, 60 model calls, 11 chats:

| Model                 | Calls | Hit, turn 1                | Hit, turn 2+ | Median time to first token |
| --------------------- | ----- | -------------------------- | ------------ | -------------------------- |
| inception/mercury-3   | 38    | 47.5 %                     | 91.5 %       | 1.1 s                      |
| inception/mercury-2.5 | 7     | 55.7 %                     | 47.7 %       | 1.7 s                      |
| openai/gpt-5.6-luna   | 6     | 0 % (after a model switch) | 92.9 %       | 2.0 s                      |
| inception/mercury-2   | 5     | 22.9 %                     | 0 %          | 1.3 s                      |

- In the same sample, calls over 8,000 tokens took 1.0 s to the first token on a hit and 1.5 s on a miss. Of 261,000 uncached tokens, 41 % came from 5 calls the provider missed with an identical prefix, 31 % from 3 model switches, 17 % from 2 runs whose tool set had changed, and 11 % from one gap of 23 minutes.
- **2026-11-15**, OpenRouter, run by the owner: the first call of a chat reported `cachedTokens: 0, cacheWriteTokens: 18849`, the next `cachedTokens: 18849, cacheWriteTokens: 3168`.

## Implementation reference

| Path                                                                      | What is there                                                         |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `src/shared/model_types.ts`                                               | `ModelCache` and the metadata fields of a model                       |
| `src/main/models/adapters/llm/llm_model.ts`                               | The three protocols: request, cache fields, usage                     |
| `src/main/models/adapters/llm/key.ts`, `headers.ts`                       | The cache key and the header that carries it                          |
| `src/main/models/adapters/llm/breakpoint.ts`, `instructions.ts`           | The system breakpoint as `cache_control` and as a `developer` message |
| `src/main/models/adapters/llm/references.ts`                              | `tool_reference` blocks of a `tool_search` result                     |
| `src/main/models/adapters/llm/tokens.ts`                                  | Usage paths from the manifest                                         |
| `src/main/models/adapters/llm/metadata.ts`                                | Metadata of a model, with discovery and `families`                    |
| `src/main/models/adapters/llm/price.ts`                                   | Cost of cached and written tokens                                     |
| `src/main/agent/runner/run_stream.ts`                                     | When the system prompt is rebuilt; the starting tools                 |
| `src/main/agent/system/`                                                  | The parts of the system prompt, the run context, the memory section   |
| `src/main/agent/runner/run_held_memory.ts`, `run_newer_memory.ts`         | The held copy of memory and the line about newer memory               |
| `src/main/agent/runner/run_discovered.ts`, `run_request_tools.ts`         | Restored tools and deferred tools                                     |
| `src/main/agent/runner/run_skill_context.ts`, `run_system_message.ts`     | Where skill text and saved reports go in the history                  |
| `src/main/agent/runner/run_prefix_hashes.ts`                              | The prefix hashes                                                     |
| `src/main/agent/session/session_trace_entry.ts`, `session_record_turn.ts` | What the run log keeps; the sums per chat                             |
| `src/main/agent/session/session_from_stored.ts`                           | Reading chats that hold older run contexts                            |
| `src/renderer/src/pages/home/Usage.tsx`                                   | The usage line of a chat                                              |
