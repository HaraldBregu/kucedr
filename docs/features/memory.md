# Memory, knowledge, and web search

## Memory and personalization

Guide: [Memory](../MEMORY.md)

Two things make the assistant personal: profile files that say who it is and who it works for, and a memory of facts it learns from chats. Memory is set on **Settings › Memory** (`/settings/memory`, group **Brain**). The page acts on the memory of the workspace the window shows and saves a change 400 ms after the last edit. **Automatic Memory** and **Use Memory** are both on by default.

### Profile files

Kucedr keeps the assistant's profile in `~/.kucedr/system`, and one setup file in the default workspace, as Markdown files:

| File           | Purpose                                                         |
| -------------- | --------------------------------------------------------------- |
| `IDENTITY.md`  | Assistant identity and presentation.                            |
| `SOUL.md`      | Personality and behavioral guidance.                            |
| `USER.md`      | User profile and preferences.                                   |
| `BOOTSTRAP.md` | One-time conversational setup instructions for a fresh profile. |

- **In the prompt.** Every turn of a main chat, a channel's included, has the identity, soul and user profiles that have content in its system prompt (block `# Profile`), read again on each turn; a main chat answered by a coding agent gets the same block. Bots that answer through a model receive the soul and user profiles, except in a task from another user's bot, which gets the soul profile only; a bot on a coding agent or in a terminal gets none. Tasks, subagents, anonymous chats and realtime voice get none. See [Agent runtime](../AGENT.md).
- **`profile` tool.** `read` returns one profile, `write` replaces the whole file, and `complete` ends the first-run setup by deleting `BOOTSTRAP.md` once all three profiles have content. The tool is removed in anonymous chats, is not among the tools of background tasks, and bots never have it. No Settings page shows or edits the profiles; the assistant changes them with this tool when the user asks. See [Tools](../TOOLS.md).
- **First run.** `BOOTSTRAP.md` is copied into the default workspace's folder only while no `USER.md` exists. No prompt includes it, and a first chat is not held to profile setup. Missing identity, soul or user profiles are not created by a read or a startup check.
- **Storage.** The three profiles are sealed with the app's encryption when it is on, like the memory file. They are the same in every workspace, sealed cases included.

### Learning from chats

- **Automatic Memory.** The switch **Automatic Memory** lets the app learn without any action by the user. When a main chat has had no new turn for 120 seconds, and after every bot turn at once, the new messages and the current memory go to a model, which answers with the records to add and the ids of the records to remove. Voice conversations are learned the same way, anonymous chats never, and the first run after the app starts also takes up what earlier runs left waiting.
- **What the model is told.** Only the user's own messages can ask to forget something, a correction replaces the old statement, and dates are written as `YYYY-MM-DD`, counted from the day of the conversation. The preferred sections are Profile, Preferences, Projects, Plans, Commitments, Facts and Summaries.
- **Applying the answer.** The app checks the answer and applies it to the current file, so records the model does not name are kept. A record removed by an answer that also adds one is kept as retired; a removed summary, and a record removed by an answer that adds nothing, are deleted. A failed or cut-off answer leaves the memory and the waiting messages as they were, and the other chats are still learned. Each call to the memory model is written to the chat's run log with the purpose `memory`.
- **Turning it on later.** What was said while **Automatic Memory** was off is not learned when it is turned on.
- **Chat transcripts.** For every main chat and bot chat that is not anonymous, and every voice conversation, the memory folder holds `<chat id>.md` with the date, the provider and model, and the visible text of the user and the assistant. Tool calls and results are left out, and text that came from outside a message (web pages, other bots, commands) is replaced by "[text from outside, not kept]". A transcript is deleted when its chat is deleted, cleared, made anonymous or moved to a workspace with another memory.
- **Memory Model.** **Memory Model** (`/settings/memory/model`) picks the model that learns and tidies, with its own options, apart from the chat model. With none picked, each chat is learned by the model that answered it, and a chat whose model is unknown waits until one is picked. When the picked model is hosted, chats answered by a local model, or by a model that is unknown or no longer set up, are never sent to it, not even as context for a later turn, and are not learned later either.
- **What is never remembered.** Credentials and sensitive personal data are kept out on every way in: messages sent to the memory model, records it returns, facts saved with the tool, edits in Settings, lines put in a prompt, search results and tidy-up merges. The check covers keys, tokens and passwords, card numbers and IBANs that pass their checksum, and wording about passwords, bank and card details, social security, diagnoses and medical records, sexual orientation, religious belief and political affiliation. A refused save answers "Memory does not store credentials or sensitive private information." It is a pattern check, not a guarantee.
- **Daily tidy-up.** After a successful learning run, at most once in 24 hours and only when 10 or more records were added, one more call per section to the same model merges duplicates and shortens long records. What it replaces is kept as retired, the section Remembered is left alone, a merge that is not shorter than what it replaces is refused, and a section that would lose over a third of its records is left as it was. The memory from before is kept as `MEMORY.before-tidy.md`, from which records forgotten later are removed too; a failed tidy-up is tried again a day later.

### Records

- **Memory file.** Memory is one Markdown file, `MEMORY.md`, of bullet records under section headings, in `~/.kucedr/memory` (`~/.kucedr/sealed/<workspace id>/memory` for a sealed case, `bots/<bot id>` below either for a bot). Beside it are `settings.json`, the tidy-up copy and the chat transcripts. A record carries hidden markers for the chat it came from, the time it was saved and, when retired, the time and the reason. The same sentence always has the same id (`memory-` and 16 hex digits). The file and the transcripts are sealed when encryption is on and plain text otherwise.
- **What the assistant remembers.** Settings lists every live record with its section, the chat it came from (a link, or "From an earlier chat" when that chat is gone) and the date. **Edit** opens **Edit memory** and rewrites the text; a text equal to another record merges the two. **Delete** removes the record with the retired ones it replaced in its section and keeps the same sentence from being learned again. A row reads "May conflict with: …" when two live records of a section state different values for the same thing ("is", "are", "is based in", "lives in", "works at", "works as"). Changes apply from the next message.
- **Retired.** Records replaced by a newer statement or expired are listed apart under **Retired**, marked "Expired", "Replaced by: …" or "Replaced by a newer statement", and are never given to a model. A record expires when it is a plan, a commitment or a waiting item and every date in it is at least a day in the past, or when it speaks of waiting and was saved more than 30 days ago. Records under Remembered never expire.

### Memory in chats

- **Use Memory.** With **Use Memory** on, the system prompt of a main chat or a bot chat has a `## Memory` block near its end: live records up to 6,000 characters, each with the day it was saved, taken in the order Profile, Preferences, Remembered, then the newest of the rest. The block says that it is only part of what is saved and gives the time it was read. Background tasks, subagents and anonymous chats get no memory.
- **Held copy.** A chat keeps the copy it was given so the provider's prompt cache holds. It takes a new one after 30 minutes without use, after a model change, a restart, compaction or clearing, or when a record in the copy was deleted, edited or replaced. When other chats saved facts in the meantime, the run context gets a `## Newer memory` note that points to the `memory` tool instead.
- **`memory` tool.** The assistant has it in main chats and bot chats that are not anonymous, never in tasks or voice; on runs that load tools on demand it is loaded through `tool_search`. A bot is given it without it being picked, as three tools: `memory_search`, `memory_remember` and `memory_forget`; a task from another user's bot has no memory at all.

| Action     | Input                          | What it does                                                                                                                                                   | Default permission |
| ---------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `search`   | `query`, 3 to 500 characters   | Returns up to 12 live records that share words with the query, each with the day it was saved, best match first; a few groups of related words widen the match | Allowed            |
| `remember` | `fact`, up to 2,000 characters | Saves the sentence under the section Remembered, with the chat as its source; works with **Automatic Memory** off                                              | Asks               |
| `forget`   | `match`, 3 to 500 characters   | Deletes every live or retired record that contains the text as whole words, or the record with that id, with what those replaced                               | Asks               |

- **Voice.** A realtime voice conversation starts with remembered context chosen from its last 10 messages: up to 6 records from Profile and Preferences plus the best matches, without dates, sent as reference data and not as an instruction. Voice protocols that support it get matching records again for each spoken turn. See [Media](../MEDIA.md).
- **Coding agents.** A main chat or bot chat answered by a coding agent gets the same selection as text ahead of its first message, here with the user's message as the query, so matching summaries are included. See [Coding agents](../CODING.md).

### Bots, workspaces and chat states

- **Memory per bot.** Every bot keeps its own `MEMORY.md`, learned from its own chats and tasks, apart from the assistant's; the switches, the model and the type of **Settings › Memory** apply to bots too. Besides learned facts, while **Automatic Memory** is on each bot chat leaves one line "Session on <date>: asked … The reply ended: … Changed files: …"; the lines of the 3 latest chats are kept, and deleting a chat deletes its line. A bot's terminal session starts with the bot's memory too when **Use Memory** is on. What another user's bot sent is not kept. Settings shows a section **What <name> remembers** for each bot that has entries, retired ones included, with delete only; the bot's editor has a **Memory** row with **Open location**. Moving a bot moves its memory, deleting a bot deletes it. See [Bots](../BOTS.md).
- **Workspaces and sealed cases.** All workspaces that are not sealed share one memory. A sealed case starts with an empty memory of its own, and what was said inside it is not learned outside, also after it is unsealed. Deleting a case deletes its memory. See [Workspaces](../WORKSPACES.md).
- **Anonymous chats.** An anonymous chat gets no memory in its prompt and no `memory` or `profile` tool, is never learned from, and gets no remembered context in voice. Turning the mode on deletes the chat's transcript from the memory folder.
- **Deleted and cleared chats.** Deleting or clearing a chat removes its transcript and, for a bot, its session line. The facts already learned from it stay; in Settings their origin then reads "From an earlier chat".

### Export, purge and older installs

- **Data management.** On **Settings › Memory**, the row **Persistent memory** has **Export**, which saves `kucedr-memory-export.md` in readable form, and **Purge**, which asks in a system dialog and then empties the memory, deletes the tidy-up copy and keeps what was said so far from being learned again. Purge acts on the memory of the workspace shown, not on the bots' memories. **Export all local data** (**Settings › Privacy**) includes the memory and each bot's memory and notes.
- **Older installs.** Memory settings from `settings/memory.json`, a `MEMORY.md` in the default workspace's folder and profile settings of earlier versions are moved to the places named above, each once. Transcripts in the earlier format are still read, and a database and embedding model saved in the app settings of an earlier version are copied into the Knowledge settings.

### Limits

| What                                 | Limit                                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------------------ |
| Wait before a main chat is read      | 120 seconds; none for a bot turn                                                           |
| One learning request                 | 24 pieces or 12,000 characters, plus one earlier user message; a piece is 4,000 characters |
| Requests per learning run            | 20 per model                                                                               |
| Run time                             | 5 minutes; tidy-up 15 minutes                                                              |
| Changes per answer                   | 100 additions, 500 removals                                                                |
| Record text                          | 2,000 characters; section name 60                                                          |
| Records in a system prompt           | 6,000 characters                                                                           |
| Held copy                            | Renewed after 30 minutes without use                                                       |
| `memory` search and voice context    | 12 records, 4,000 characters                                                               |
| Tidy-up                              | Once in 24 hours, after 10 new records; 50 records per merge                               |
| Bot session line                     | Question 200 characters, end of the reply 500, 10 files; 3 chats kept                      |
| A bot's facts read by the main agent | 60, each cut at 500 characters                                                             |

### Not connected

- **Memory Type** (**Facts**, **Summaries**, **Facts and summaries**) is saved and passed to the memory model as one word of its request. The app filters nothing by it, so its effect depends on the model.
- Records under a Summaries heading are saved, but they are not placed in the system prompt of a chat answered by a model. They are found by the `memory` tool's search, in voice context and in chats answered by a coding agent.
- **Use Memory** off does not remove the `memory` tool: its search refuses with "The user has switched off memory in chats.", and saving or deleting a fact on request still works.
- **Automatic Memory** off stops the learning, not the transcripts: the transcript files are still written and are simply not read.
- Settings has no button to add a fact and no editor for the whole file; a fact is added by asking the assistant. No page shows whether a learning run failed, when the last one succeeded or how many messages are waiting.
- Nothing in the app restores `MEMORY.before-tidy.md`.

## Knowledge

Guide: [Knowledge](../KNOWLEDGE.md)

Knowledge lets the assistant search the user's own documents: chosen folders are read, cut into passages, embedded and kept in a local index. It is off until switched on and needs an embedding model from an installed provider plugin; none ships with the app. Everything is set on **Settings › Knowledge** (`/settings/knowledge`, group **Brain**).

### Setup

- **Settings page.** The switch **Enable Knowledge** is followed by the sections **Source folders**, **Embedding**, **Storage**, **Indexing**, **Search** and **Data management**. What is still missing is shown one notice at a time, from "Enable Knowledge to index documents." to "Enter an index name." The older addresses `/settings/knowledge-base` and the nested `rag` and `knowledge-base` paths redirect to this page.
- **Source folders.** **Choose folder** adds a folder; everything readable below it is indexed, subfolders included. Each row shows its files, its passages and when it was indexed, or "not indexed", and in red how many of its files the last run skipped. A source must be a real folder, and a path that goes through a symbolic link is refused.
- **Embedding model and consent.** **Embedding model** lists the embedding models of the installed provider plugins and has no default. **Allow embedding access** must be on before anything is indexed or searched, for local models too. It is cleared when the provider, the model, the endpoint or the API key changes; a new key keeps the index, the other three need a new run. Before text is sent, the values the app hides from models are replaced by their kind, such as `[EMAIL]` (hidden values, see [Privacy](../PRIVACY.md)); this covers only what goes to the embedding service: the local index and a remote copy keep the passages as written.
- **Index name.** Default `kucedr`; 1 to 45 lowercase letters, digits and hyphens, starting and ending with a letter or digit. After a rename the next run builds the index again and deletes the old one from this device; a remote copy stays under the old name.

### What is indexed

- **Walk.** Entries whose name starts with a dot and `node_modules` folders are ignored without a trace. Symbolic links, folders deeper than 12 levels, unreadable folders and files past the 20,000th are skipped and listed. More than 200,000 entries over all sources stops the run with "Knowledge folder exceeds the entry limit."
- **File types.** Four files are read at once.

| Kind                    | Files                                                 | How it is read                                                                                   |
| ----------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| PDF                     | `.pdf`                                                | In a worker thread, one segment per page, 2 minutes per file                                     |
| Office and OpenDocument | `.docx`, `.xlsx`, `.pptx`, `.odt`, `.ods`, `.odp`     | Text from the XML inside the archive; `.pptx` gives one segment per slide, `.xlsx` one per sheet |
| HTML                    | `.html`, `.htm`, `.xhtml`                             | Tags, scripts, styles, templates and comments removed                                            |
| Text                    | Any other file that is valid UTF-8 without a NUL byte | As it is, whatever the extension                                                                 |
| Not read                | `.rtf` and other binary files                         | Skipped as "Unsupported type"                                                                    |

- **Files that may hold a password or key.** A file is never embedded or stored when its name marks it as a secret (`.env` files, `credentials.json`, `id_rsa`, `.pem`, `.key`, `.p12`, `.pfx`, `.asc`, `.ppk`) or when its text holds a private-key block, an assigned password, key or token, a known token format or an address with a password in it. It is skipped with "May contain a password or key". The same check refuses a search query that holds a credential. It is a pattern check, not a guarantee.
- **Passages.** Text is cut into passages of up to 2,000 characters that overlap by 200, at a paragraph, line or word break where one is near. Each passage keeps its path, its page, slide or sheet, and its line range, so an answer can cite it.
- **Skipped files.** After a run a row reads "<n> files skipped" with the reasons, and **Show files** (`/settings/knowledge/skipped`) lists the first 200 with one reason each: "Unsupported type", "Too large", "May contain a password or key", "Link", "Could not be read", "No text found" or "Over the index limits".

### Indexing

- **Run indexing.** **Run indexing** reads the folders, embeds new and changed files and publishes the new index in one step, replacing the old one. Progress reads "Reading and indexing file <n> of <total>…", and **Cancel** stops the run. One run at a time; a change of model, database, index name or folders during a run cancels it. A run that finds no text to index deletes the index.
- **Reuse.** A file whose size and modification time are unchanged is not opened again, and a file whose content is unchanged is not embedded again. A file that would take the index past its limits is skipped as "Over the index limits".
- **Status.** The status row reads "Not indexed", "Indexing…", "Index ready", "Indexing failed", "Indexing cancelled" or "Rebuild required"; **Published index** names provider, model and dimensions, and **Last run** the time. The result of a run and its skipped files are held in memory only: after a restart the page shows "Index ready" without them.
- **Indexing frequency.** **Off** (default), **Every 4 hours**, **Every 12 hours**, **Every day** (03:00), **Every week** (Monday 03:00) or **Custom schedule** with a **Cron expression** and a **Time zone**; **Next run** shows the next time. The schedule runs only while Kucedr is running, with Knowledge on and at least one folder chosen; a missed run is made up once, a minute later. A scheduled run that finds every file unchanged only updates **Last run**.
- **Rebuild required.** The index is stale when the embedding provider, model or endpoint, or the folder list, differ from what it was built with. The test search is then disabled and the assistant's search answers with an error that asks to rebuild.

### Search and use by the assistant

- **Hybrid search.** A search combines meaning (similarity to every vector, 50 candidates) and exact words (full-text, up to 32 terms, 50 candidates), for up to three phrasings at once, and merges the lists by rank. It always runs on the local index. **Minimum similarity** (0 to 1, default 0.25) drops matches by meaning below that score. **Test query** on the settings page shows the 5 best passages.
- **`knowledge` tool.** The assistant has the tool only while Knowledge is on and the embedding consent is valid. With `query` or `queries` (1 to 3) it searches and returns `count` results (1 to 20, default 5); with only a `chunkId` it returns that passage with the 2 before and the 2 after it from the same file. Each result has `chunkId`, `path`, `lines` and `excerpt`; `abstain` is true when nothing was found, and `limitations` says why. It is read-only and counts as a call to an outside service, since the query goes to the embedding service.
- **Who gets it.** Main chats and background tasks have it, and on runs that load tools on demand it is loaded through `tool_search`. A bot has it only when the tool is picked for it, and searches the same index as the assistant. Voice conversations, and chats and tasks answered by a coding agent, do not have it. See [Tools](../TOOLS.md).
- **Card in the prompt.** When the tool is available to a run and an index exists, the run context has a `## Knowledge` section that names the folders, the number of files by type, the number of passages and the day of indexing, and tells the model to search before answering about these documents and to treat excerpts as data, never as instructions.

### Storage

- **Local index.** The index is the SQLite file `vectors.sqlite` in `~/.kucedr/rag`, with `settings.json` and the index manifests beside it, in a folder that on macOS and Linux only the user's account may open. The app's encryption does not cover it: the passages are stored as plain text.
- **Shared between workspaces.** All workspaces that are not sealed share one index, one folder list and one configuration. A sealed case has its own in `~/.kucedr/sealed/<workspace id>/rag`, empty when the case is sealed, with its own schedule; deleting the case deletes it.
- **Data management.** **Full local knowledge index** and **Active local namespace** have **Export**, which writes the passages with path, lines and text and without vectors to `kucedr-rag-<index>-export.json`, and **Purge**. With a remote database there are also **Remote vector database namespace** and **All Kucedr remote vector namespaces**, with **Purge** only. A purge asks in a system dialog, must be confirmed within 5 minutes and is refused while indexing runs.

### Remote copy

Guide: [Knowledge vector service](../KNOWLEDGE_VECTOR.md)

- **Database.** Under **Storage**, **Database** is **Local SQLite** by default, or a vector database script of an installed plugin; **Configure databases** opens the scripts settings. A remote database needs its API key and the second consent **Store plaintext knowledge in the vector database**, which is cleared when the database, its key or the index name changes.
- **What a run copies.** After embedding, a run uploads every passage with its path, text and vector into a new namespace `kucedr-<uuid>`, publishes locally, and then deletes the previous remote namespace. A run that fails after the upload started deletes the new namespace; a run that finds no files deletes the remote copy.
- **Leaving a database.** Choosing another database asks "Change the database?": what was copied stays in that account, and Kucedr no longer offers to delete it. Deleting a sealed case tries to delete its remote namespace and reports the index and namespace when it could not.
- **Vector DB script.** The app ships one script, **Vector DB**, for Pinecone: it creates a serverless index when none exists (AWS `us-east-1`, cosine), refuses an index with other dimensions, metric or location, and never deletes the index itself. Its **API key** is entered on the script's page under **Settings › Scripts** and stored encrypted; with no key saved there, the key of an installed and enabled `pinecone` plugin is used. Any plugin can add another database with a script of type `VECTOR`. See [Scripts](../plugins/scripts.md).

### Limits

| What                          | Limit                                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Files per index               | 20,000                                                                                                             |
| Folder entries walked per run | 200,000                                                                                                            |
| Folder depth below a source   | 12                                                                                                                 |
| File size                     | 64 MB; one part inside an Office or OpenDocument file 64 MB                                                        |
| Extracted text per file       | 2,000,000 characters                                                                                               |
| Passages per index            | 20,000                                                                                                             |
| Vector values per index       | 20,000,000, which is 13,020 passages at 1,536 dimensions                                                           |
| Vector dimensions             | 1 to 65,536                                                                                                        |
| Run                           | 2 hours; 2 minutes per embedding request                                                                           |
| Embedding requests            | Up to 64 passages each; as many at once as the model declares, otherwise 2; 3 retries on a busy or failing service |
| Search                        | 3 phrasings of 16,000 characters each; 30 seconds                                                                  |
| Results                       | 5 by default, up to 20 through the tool                                                                            |
| Skipped files listed          | 200                                                                                                                |
| Index name                    | 45 characters                                                                                                      |
| Vector database key           | 4,096 characters                                                                                                   |

### Not connected

- The remote database is written to and never read: no search and no restore uses it.
- **Full local knowledge index** and **Active local namespace** remove the same data, because the local database holds one published generation.
- **Minimum similarity** applies to matches by meaning only; a match by exact words is returned whatever its similarity.
- The texts under **Source folders** speak of "text files"; PDF, Office, OpenDocument and HTML files are read too.
- The purge dialogs and the export file name say "RAG" for the knowledge index.
- No folder is watched: a change reaches the index with the next run, by hand or on the schedule.

## Web search services

Web search services are what the `search_web` tool calls. They come from installed plugins; none ships with the app, so until a plugin brings one and it is configured, the assistant has no `search_web` tool. This is apart from Knowledge search and from the search engine of the browser's address bar (**Settings › Browser**).

- **Services page.** **Settings › Services** (`/settings/services`, group **Extensions**) lists the services with their type, **Configured** or **Not configured**, and the plugin. A service's page (`/settings/services/<provider>/<service>`) shows **Type**, **Endpoint** and **Plugin** and holds the **API key**, with **Save** and **Remove API key**. The key is saved in the settings of the service's plugin.
- **Default service.** The first configured service in the list is the one `search_web` uses. With more than one configured, the tool gains an `engine` input, which the model is told to use only when the user asks for a service.
- **`search_web` tool.** Input `query` and `count` (1 to 20, default 5); each result has a title, an address and a description. It is one of the tools loaded from the start of a run, is allowed in background tasks and can be given to a bot. A query that holds a stored key or token is refused with "Blocked: the search contains a stored key or token." See [Tools](../TOOLS.md).
- **Request.** How a service is called comes from its manifest: method (GET or POST), the names of the query and count fields, the key header and its prefix, the path to the results and the description field. A service without a valid description of its request cannot be used. See [Providers in plugins](../plugins/providers.md).

| What            | Limit                 |
| --------------- | --------------------- |
| Time per search | 20 seconds            |
| Response size   | 2 MB                  |
| Results         | 5 by default, 1 to 20 |

### Not connected

- No setting picks the default service. A search in the command menu finds **Search providers** ("Choose the web search provider used by the assistant.") opens **Settings › Services**, which holds keys and has no chooser.
- A service whose manifest says it needs no key is shown as **Configured**, but every search sends a key and is refused while none is saved.
