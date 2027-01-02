# Memory

Memory is what the assistant keeps about the user from one chat to the next: short, dated records in one Markdown file on this computer. After a chat turn a model reads what was said and writes down what is worth keeping. A selection of the records is placed in the system prompt of later chats, and the assistant can search, add and delete records with the `memory` tool. The user reviews, edits and deletes everything under **Settings › Memory** (`/settings/memory`, group **Brain** of the Settings sidebar). Both switches are on from the start. Every bot has a memory of its own, and so has every sealed case.

## What you get

- Records learned from chats without the user doing anything.
- A selection of them in every chat and voice conversation; in a chat each record shows the day it was saved.
- The `memory` tool: search all records, remember a fact, forget facts.
- A list of every record in Settings, with the chat it came from, an edit and a delete button, and a hint when two records contradict each other.
- Rules for what is never remembered: passwords, keys, card and bank numbers, health and similar private matters.
- Records about waiting and plans that retire by themselves when their date has passed.
- A separate memory for each bot and for each sealed case.
- A tidy-up, at most once a day, that merges repeated records.
- Export and purge.

## The two switches

| Switch               | Default | On                                                                                                                               | Off                                                                                                                                                                      |
| -------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Automatic Memory** | On      | "Capture important facts and concise summaries from new conversations." A model reads new chat messages and changes the records. | Nothing is learned. What is said meanwhile is set aside and is not read when the switch goes on again. The assistant can still save a fact the user asks it to remember. |
| **Use Memory**       | On      | "Add saved memory to the assistant's context in chats and voice."                                                                | No records in any system prompt or voice conversation. A search with the tool fails with "The user has switched off memory in chats."                                    |

The two are independent: the app can learn without using, and use without learning. A change is saved 0.4 seconds after the last edit on the page.

## The memory model and Memory Type

**Memory Model** ("Choose a model independently from your chat model.") opens `/settings/memory/model`. Nothing is selected by default.

| Selection                    | Which model reads a chat                                                                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| None                         | The model that answered the chat. A chat whose model is not known is skipped.                                                                    |
| A model on this computer     | That model, for every chat                                                                                                                       |
| A model at a remote provider | That model, except for chats answered by a model on this computer or by an unknown model. Those are never sent to it and are set aside for good. |

A provider counts as being on this computer when its address is `localhost` or a loopback address. When a memory model is chosen and **Automatic Memory** is on, **Settings › Privacy** lists its provider under **Memory**: "After a chat turn, recent messages and your saved memory go to this model provider to update what the assistant remembers." Changing the model resets its options. The model's reply is limited only by the model's own output limit.

**Memory Type** offers **Facts**, **Summaries** and **Facts and summaries** (the default). The choice reaches the memory model as one word of its instruction. The app does not filter the model's answer by it, so the setting is a request to the model, not a guarantee.

## When and from what the app learns

1. After each turn of a chat the app writes the chat's visible text to a transcript file. Tool calls, tool results and reasoning are not part of it. Text that came from outside, such as a fetched page or what a bot sent, is replaced by "[text from outside, not kept]".
2. A chat is read 120 seconds after its last turn. A bot's chat is read at once.
3. The first run after the app starts also goes over every chat that still has unread messages.
4. Messages are cut into pieces of 4,000 characters. One request holds up to 24 pieces or 12,000 characters, plus the user's last earlier message for context. A run makes at most 20 requests per model and ends after 5 minutes; the rest waits for the next run.
5. The model sees the current records and the new messages and answers with a list of changes: records to add, each with a section and a text, and ids of records to remove. One answer may add up to 100 records and remove up to 500.

Rules of a run:

- The model is asked to put records under **Profile**, **Preferences**, **Projects**, **Plans**, **Commitments**, **Facts** or **Summaries**, and to write dates as `YYYY-MM-DD`, counted from the day of the conversation.
- The model is told that only something the user wrote can make a record go, never an assistant message or quoted text. A batch without a message of the user is not sent at all.
- A removed record is kept as retired when the same answer adds something and the record is not a summary. Otherwise it is deleted, and it is not learned again.
- An addition is skipped when the same text is already there, when it was deleted before, or when it is private (next section).
- An answer that is not a valid change list is discarded and the messages are read again in a later run.

Learned from: chats with the assistant, chats with bots, and voice conversations. Not learned from: background task runs, subagents and anonymous chats.

## What is never remembered

The same check runs on the messages before they go to the memory model, on what the model returns, on what the tool saves, on edits in Settings, on what goes into a prompt and on search results.

- Everything the Knowledge credential check finds: private keys, assigned secrets, tokens of common services, URLs with a password (see [KNOWLEDGE.md](KNOWLEDGE.md)).
- JSON web tokens and bearer tokens, hexadecimal strings of 32 or more characters, labelled keys, tokens and PINs.
- Valid payment card numbers and valid IBANs.
- Text with the words password, passphrase, social security, credit card, bank account, IBAN, diagnosis or diagnosed, medical record, sexual orientation, religious belief or political affiliation.

A request to remember such a thing is refused: "Memory does not store credentials or sensitive private information." The check works on these shapes and words. Something private said in other words is not recognised.

## Where records are kept

Below the data folder, `~/.kucedr` (`~/.kucedr_debug` when the app is started from source):

| File                           | Content                                                                                                                                           |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `memory/MEMORY.md`             | The records                                                                                                                                       |
| `memory/MEMORY.before-tidy.md` | The records as they were before the last tidy-up                                                                                                  |
| `memory/settings.json`         | The switches, the model, the type, and the state of learning: which messages were read, which facts must not come back, when the last tidy-up ran |
| `memory/<chat id>.md`          | The transcript of one chat                                                                                                                        |
| `memory/bots/<bot id>/`        | The same files for one bot, and its `notes/` folder                                                                                               |

With **Encrypt data on this device** on (**Settings › Privacy**), `MEMORY.md`, its copy and the transcripts are encrypted on disk. Transcripts are written after every turn, also while **Automatic Memory** is off.

A record is one bullet line under a section heading. Hidden comments carry its origin and date:

```
## Preferences
- Prefers short answers in plain language. <!-- kucedr:source:<chat id> --> <!-- kucedr:created:2026-12-01T09:14:05.123Z -->
```

A record's id is `memory-` followed by 16 hexadecimal characters derived from its text, so the same sentence always has the same id. A retired record stays in the file with `kucedr:retired:<time>` and `kucedr:reason:` (`expired` or `superseded:<id>`). It is shown under **Retired** in Settings and never to a model.

Records expire by themselves. Checked at start and before each run, a record is retired as **Expired** when:

- it stands under Plans, Commitments, Awaiting or Pending, or contains "awaiting", "waiting for" or "pending", and every date in it lies at least a day in the past, or
- it contains one of those waiting words and was saved more than 30 days ago.

Records under **Remembered** never expire.

## How memory reaches a chat

### Chats answered by a model

When **Use Memory** is on, the system prompt ends with a block of this form:

```
## Memory
Use memory as durable background context about the user, preferences, projects, and prior decisions. Apply it only when relevant. Prefer the current user request and live tool results when they conflict with memory.
Memory as of <YYYY-MM-DD HH:MM> UTC. This is only part of what is saved, and later facts are not here: when you need one, look it up with the memory tool, which can search them. Each record shows the day it was saved: an old one may no longer be true.
<memory>
## Preferences
- Prefers short answers in plain language. (saved 2026-12-01)
</memory>
```

The block holds up to 6,000 characters of records. They are chosen in this order: **Profile**, then **Preferences**, then **Remembered**, then everything else, the newest first within each. They are then shown in the order of the file, under their headings. Retired and private records are left out. Records under **Summaries** are not in this block; the tool's search finds them.

### The held copy

A chat keeps the copy of the block it was first given. The system prompt therefore stays the same from message to message and the provider's prompt cache keeps working (see [PROMPT_CACHE.md](PROMPT_CACHE.md)). A new copy is taken when:

- the chat has none, as with its first message or after a restart of the app;
- another model answers;
- the chat was not used for 30 minutes;
- a record in the copy was deleted, edited or retired;
- the chat was compacted or cleared.

New records alone do not renew the copy. When other chats saved records after the copy was taken and the run has the memory tool, the run context gets a short note, `## Newer memory`, that gives the time of the latest one and points the model to the tool's search.

### Voice, coding agents, tasks

| Where                                      | What it gets                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Voice conversation                         | At the start, up to 6 Profile and Preferences records plus the records that match the last 10 messages, 12 records and 4,000 characters at most, as reference data. Some voice services also get this lookup for each spoken turn; it is dropped when it takes longer than 1.5 seconds. No `memory` tool. See [MEDIA.md](MEDIA.md). |
| Chat answered by a coding agent            | The same selection as a model's chat, plus up to 12 summaries that share words with the user's message, ahead of the chat's first message; later turns get only the lines that are new since the turn before. No `memory` tool. See [CODING.md](CODING.md).                                                                         |
| Background task of the assistant, subagent | No memory and no `memory` tool                                                                                                                                                                                                                                                                                                      |
| Anonymous chat                             | No memory and no `memory` tool                                                                                                                                                                                                                                                                                                      |

## The `memory` tool

| Action     | Input                          | Result                                                                                                                                |
| ---------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `search`   | `query`, 3 to 500 characters   | `{ "found": [...] }`: up to 12 live records that share words with the query, each with "(saved YYYY-MM-DD)", at most 4,000 characters |
| `remember` | `fact`, up to 2,000 characters | `{ "remembered": "..." }`. The fact is saved under **Remembered** with the chat as its source.                                        |
| `forget`   | `match`, 3 to 500 characters   | `{ "forgotten": [...] }`. Every record that contains the text as whole words is deleted.                                              |

Search ranks by the number of matching words, then by date. Words shorter than 3 letters and very common words are ignored. A word of 4 or more letters also matches longer words that start with it, and a few groups of related words match each other, such as like, prefer and favourite, or trip, travel and holiday.

The tool is in chats with the assistant and in bot chats. It is not loaded at the start of a run: where tool search is on, the model loads it first (see [TOOLS.md](TOOLS.md)). Searching counts as reading and runs without a question. `remember` and `forget` ask for approval by default (see [PERMISSIONS.md](PERMISSIONS.md)). A bot that answers with a model has the three actions as separate tools, `memory_search`, `memory_remember` and `memory_forget`, whatever tools were picked for it.

## Remembering and forgetting in chat

The base instructions tell the model to change memory only with the tool, only when the user asks, and to say exactly what changed.

- "Remember that …": the model calls `remember`. This works with **Automatic Memory** off.
- "Forget that …": the model calls `forget` with a distinctive part of the fact. The records are deleted, together with retired records they had replaced in the same section, and their ids are noted so that a later run does not learn them again.
- Without a tool call, the next learning run can still act on what the user wrote: it adds what is worth keeping and removes what the user asked to drop.

The same can be done by hand under **Settings › Memory**.

## Memory of bots

Each bot has its own `MEMORY.md` in `memory/bots/<bot id>/`, apart from the assistant's. The switches, the model and the type of **Settings › Memory** apply to it.

- It learns from the bot's chats and tasks in the same way, at once after each turn.
- While **Automatic Memory** is on, after each reply the bot's memory also gets one line about the chat: `Session on <date>: asked "…". The reply ended: …`, with `Changed files: …` when a coding agent answered. The lines of the 3 latest chats are kept. A chat does not see its own line. The line goes when its chat is deleted or when the user had the bot forget something in that turn.
- What a bot of another user sent is not kept.
- The assistant can read a bot's memory through the `bot` tool: up to 60 facts of 500 characters each.
- The bot panel has a **Memory** row with **Open location**, which shows the file in the file manager.
- Moving a bot to another workspace moves its memory. Deleting a bot deletes it.

See [BOTS.md](BOTS.md).

## Workspaces and sealed cases

All workspaces that are not sealed share one memory. A sealed case keeps its own under `sealed/<workspace id>/memory/`, including the memories of its bots, and starts empty. Nothing is copied when a workspace is sealed or unsealed. When a case is unsealed, everything said in its chats is marked as read for the shared memory, so the shared memory does not learn it afterwards. The same happens to a chat that is moved out of a case. Its transcript is removed from the memory it leaves. See [WORKSPACES.md](WORKSPACES.md).

## Anonymous chats, deleted chats

In a chat with **Anonymous mode** on, nothing is learned, no memory is placed in the prompt, and the `memory` and `profile` tools are missing. No transcript is kept.

Deleting or clearing a chat removes its transcript and the note of what was read in it. Records already learned from it stay. In Settings they then show **From an earlier chat** instead of the chat's title. Editing an earlier message writes the transcript again, and the changed text is read as new.

## The tidy-up

After a successful learning run the app tidies the memory when the last tidy-up is more than 24 hours back and at least 10 live records were added since.

- One request per section with more than one record, to the memory model, or with none selected to the model that answered the chat.
- The model merges records that say the same and shortens records over 300 characters.
- A merge is rejected when it names an unknown record, is not shorter than what it replaces, contains something private or brings back a deleted fact. All merges of a section are dropped when together they would remove more than a third of its records.
- Replaced records become retired (**Replaced by: …**). The merged record keeps the newest date.
- **Remembered** is never touched.
- The memory as it was before is kept in `MEMORY.before-tidy.md`. Facts deleted later are removed from that copy too. The app has no button to restore it.
- A tidy-up has 15 minutes. One that fails is tried again a day later.

## Settings › Memory

| Part                             | Content                                                                                                                                                                                                                                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Top panel                        | **Automatic Memory**, **Use Memory**, **Memory Model**, **Memory Type**                                                                                                                                                                                                                          |
| **What the assistant remembers** | Every live record with its section, date and source: a link **From “title”** that opens the chat, or **From an earlier chat**. Edit and delete buttons. "May conflict with: …" when another record of the section states something else about the same subject. Empty: "Nothing remembered yet." |
| **Retired**                      | "Older or expired items. They are not shown to the model. Deleting an item also deletes the older ones it replaced in the same section." Each with **Expired**, **Replaced by: …** or **Replaced by a newer statement**. Delete only.                                                            |
| **What <bot> remembers**         | One section per bot that has records, retired ones included and marked. Delete only. "A deleted item is gone from the bot's next run."                                                                                                                                                           |
| **Data management**              | **Persistent memory** ("Saved facts and summaries.") with **Export** and **Purge**                                                                                                                                                                                                               |

Editing opens **Edit memory** ("The assistant uses the new text from the next message on."). An edit that produces the text of another record merges the two. **Export** writes `kucedr-memory-export.md`, readable also when the data is encrypted on disk. **Purge** empties the memory of the workspace the window shows, after a system dialog. It also sets every current message aside, so the purged facts are not learned again from the same chats. Bots' memories are not purged with it; delete their records in their sections. **Export all local data** in **Settings › Privacy** includes the memory and each bot's memory and notes (see [PRIVACY.md](PRIVACY.md)).

The page has no editor for the whole file and no field to add a record. To add one, ask the assistant to remember it.

## Limits

| What                               | Limit                                                       |
| ---------------------------------- | ----------------------------------------------------------- |
| Records in a model's system prompt | 6,000 characters                                            |
| Held copy                          | Renewed after 30 minutes without use                        |
| Wait before a chat is read         | 120 seconds; none for bots                                  |
| One learning request               | 24 pieces or 12,000 characters; a piece is 4,000 characters |
| Requests per run                   | 20 per model                                                |
| Run time                           | 5 minutes; tidy-up 15 minutes                               |
| Changes per answer                 | 100 additions, 500 removals                                 |
| Record text                        | 2,000 characters; section name 60                           |
| Search results                     | 12 records, 4,000 characters                                |
| Tidy-up                            | Once in 24 hours, after 10 new records                      |
| Bot session lines                  | 3 chats                                                     |

Not there:

- No vector search over memory: search matches words.
- Summaries are saved and searchable but are not placed in a model's system prompt.
- **Memory Type** is not enforced by the app.
- The page shows no status of learning: a failed run, the number of waiting messages and the time of the last run are not displayed.
- Learning needs a working model. With no memory model selected and a chat whose model is unknown, nothing is learned from that chat.

Open proposals are in [roadmap/MEMORY.md](roadmap/MEMORY.md).

## Implementation reference

| Path                                                                 | Content                                                                              |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `src/main/memory/service.ts`                                         | The service: capture, learning runs, search, remember, forget, clear, tidy-up timing |
| `src/main/memory/index.ts`, `for.ts`                                 | Building the service for a workspace or a bot; the model call                        |
| `src/main/memory/defaults.ts`, `configuration.ts`, `settings.ts`     | Settings and their defaults                                                          |
| `src/main/memory/snapshot.ts`, `snapshot_source.ts`, `outside.ts`    | Transcripts                                                                          |
| `src/main/memory/generate.ts`, `apply.ts`                            | The learning request and applying its answer                                         |
| `src/main/memory/parse.ts`, `stamp.ts`, `retire.ts`, `expire.ts`     | Record format, dates, retiring, expiry                                               |
| `src/main/memory/private.ts`                                         | What is never remembered                                                             |
| `src/main/memory/prompt.ts`, `recall.ts`                             | Selection for a prompt; search and the voice lookup                                  |
| `src/main/memory/tidy.ts`, `conflicts.ts`                            | Tidy-up; the conflict hint                                                           |
| `src/main/memory/leave.ts`, `erase.ts`, `local.ts`                   | Leaving a case, erasing a chat's traces, the local-provider rule                     |
| `src/main/agent/runner/run_held_memory.ts`, `run_newer_memory.ts`    | The held copy and the note about newer records                                       |
| `src/main/agent/system/system_add_memory_prompt.ts`                  | The block in the system prompt                                                       |
| `src/main/agent/runner/coding.ts`                                    | Memory for a coding agent                                                            |
| `src/main/agent/realtime_voice/manager.ts`                           | Memory in voice conversations                                                        |
| `src/main/agent/tools/memory/memory.ts`, `src/shared/splits/core.ts` | The `memory` tool and the bots' three tools                                          |
| `src/main/bots/memory.ts`, `log.ts`                                  | A bot's memory folder and its session lines                                          |
| `src/main/ipc/memory.ts`, `src/shared/memory_types.ts`               | IPC and shared types                                                                 |
| `src/renderer/src/pages/settings/pages/memory/`                      | The Settings page                                                                    |
