# Changelog

All notable changes to this project are documented in this file.

## [Unreleased]

### Added

- Channels: write to your assistant from a chat app on your phone. Each chat app is a plugin; Telegram is the first. Only people you link can write, and the assistant has only the tools you select for channels, in Settings › Channels.
- Model costs are estimated from list prices when a provider does not report one, and shown as estimates with the price date in Usage and Run insights. Chat model settings pages list the prices.
- OpenCode as a coding agent, through its SDK and the installed `opencode` program, and as a terminal bot's program.
- The coding agent's icon on each session in a bot's session list.
- A bot's scheduled task whose time passed while the app was closed runs once at the next start, and a task that comes due while the network is down waits until it is back.
- Settings › Coding shows the version of the installed `claude`, `codex` and `opencode` programs.
- The agent and bots unload a skill by themselves when the task it was loaded for is finished, so its instructions no longer go with every later message. `/skill off <name>` and the badge above the composer still unload one by hand.
- Closing the left sidebar leaves a narrow rail of icons, in place of hiding it: the workspace, new chat, voice, workspace files, the bots and the account, settings and plugins buttons, each with a tooltip. More than three bots are shown as one button that lists them on hover. Cmd/Ctrl+B, the toggle or the rail's edge opens it again.
- Icon buttons across the app show their name in a tooltip on hover and focus.
- When a provider has no API key saved or refuses the saved one, the chat asks for the key in a masked field, saves it with the other provider keys and sends the message again. A provider signed in through EU Login gets a sign-in button in its place.
- Settings › Memory lists what each bot of the workspace remembers, with a delete button per item.
- A workspace's avatar can be a circle, a rounded square, a square or a hexagon, or be hidden, in the workspace's settings.
- Settings › Skills offers the Pi and Cline skill folders (`~/.pi/agent/skills`, `~/.cline/skills`) as sources, beside Claude Code and Codex.
- The `mvp-creator` skill plans a first version of any idea, an app, a service, content, a product, an event or a market test, and sets up the bots that build it: it keeps asking, turn after turn, until you confirm what the MVP is, searching the web for competitors, prices, rules and options along the way, writes a brief with the build broken into tasks, and gives each task to a bot, reusing yours where they fit. Once you approve, it creates the bots, hands each its tasks and checks what comes back, without building anything itself. It comes with the brief template, bot roles, team shapes and worked examples.
- The bot creator skill is now called `bot-creator`, and adds a task that waits for a bot made in the same call once that bot exists, where the call used to be refused.

### Fixed

- The main agent knows its identity, character and who you are again without looking them up: your identity, soul and user profiles are back in its instructions on every turn, and in each chat's saved `SYSTEM.md`.
- Deleting a workspace also deletes its browser's cache: the folder is cleared at once and removed at the next start.
- A password copied from Settings › Browser is marked so that clipboard history and cloud clipboards do not keep it.
- A download approved before it has finished gets its SHA-256, and its entry in a case's log.
- Importing sign-ins from Firefox or a Chromium browser no longer mixes container and partitioned cookies into the workspace's jar.
- A capture's record names the proxy its tab was opened with, not the one set in Settings when the capture was taken.
- The browser pane does less work in the background: tab updates are sent together, the autofill script is sent once per page, a changing page title is written to the history once a minute, and saved form values are capped.
- A cloud backup no longer deletes another folder's files: each backed-up folder has its own place in the bucket (its name and an id), so two folders with the same name, on this computer or another, are kept apart and both restore. Folders already backed up keep their old place, where nothing is deleted until you choose Allow deleting for them in Settings › Cloud.
- An edit in a workspace file is kept when saving fails: the save can be tried again without typing, and switching file, renaming or moving waits for it.
- Saving a workspace file keeps its permissions, where it used to reset them.
- Accepting a task's proposal writes only what was reviewed: a proposal that changed since is shown again and nothing is written, every changed file is listed (the list stopped at 200), each file's whole change can be opened, and files that were skipped stay available.
- A run stops at its token ceiling also for the final answer, with a note in place of one more model call.
- A task's webhook answers 202 only when a run starts, and says why with 429, 503 or 409 when it does not.
- Turning encryption on or off also converts each bot's memory and each sealed case's memory and case log, which stayed as they were.
- A file still being attached when you switch chat stays with the chat it was added to, and a late refresh after clearing or compacting a chat no longer replaces another chat's messages.
- Stopping a task that waits for a free agent slot, or while its proposal is being prepared, keeps its queued item and is shown as Stopped; it was recorded as done and the item was lost.
- A backup takes every workspace folder however many there are, and counts a selected folder once; a 33rd folder used to fail the whole run.
- Find in a workspace spreadsheet searches the cells of every sheet, marks the matches and steps through them; it used to answer "No results" for text that was in a cell.
- When the first message of a new chat fails, the error and its Retry button stay on screen; they used to vanish as soon as the chat got its id.
- A bot that was working when the app closed no longer shows as working for good after the restart: its run is kept as failed and the mark is cleared at start.
- Files attached to the prompt of a new chat while its first reply runs are kept when the chat gets its id, and attachment drafts of sent chats no longer pile up.
- Requests to model providers no longer carry the SDKs' `X-Stainless-*` headers, which named the operating system, processor and Node version.
- A chat model can list `stream_options` as unsupported, for providers that refuse the field (Mistral).
- The "Back to home" row in the workspace sidebar header no longer highlights on hover.
- A backup is no longer emptied when a backed-up folder turns up empty: nothing is deleted and the run fails, naming the folder.
- A failed backup reports the storage provider's own error.
- A bot's webhook address stays the same when the app restarts.
- The skill creator (`skill-creator`) builds a skill in the workspace and installs it with one approval, where it used to write in `~/.kucedr/skills` and be refused. It also gives the tool names bots use, and follows the Agent Skills guidance: it gathers the user's own material first, tests a new skill with and without it before installing, and comes with the format rules, writing patterns, examples, script rules and fixes for common errors.
- The bot creator skill matches what bots can do now: it sets up background tasks with their triggers, media and app tools, a bot's own folder and bots on a coding agent or in a terminal, no longer points at a `harnesses` action that does not exist, and offers to try a new bot out before the user relies on it.
- A skill loaded with `/skill` stays loaded when the first reply fails or is regenerated, and a skill the agent loads by itself shows as active in the chat at once. `/skill off <name>` also unloads a skill read from the Claude Code or Codex folder.
- The agent may list the skills to read their descriptions before it loads one; it used to see only their names.
- Skills from the Claude Code and Codex folders switched on in Settings › Skills are offered to those two coding agents as well, which run under Kucedr's own home and did not have them. A skill with the same name in two sources is offered once, the user's own first.
- A skill that another agent links into its folder can have its reference files read in background runs, and is copied, not linked, when it is downloaded or imported.
- The bot editor lists only the skills a bot can load, a bot's chat offers only the bot's own skills after `/`, and making or changing a bot with a skill name that does not exist is refused with the name.

## [1.2.3] - 2026-12-07

### Security

- Hardened how the agent's sandboxed commands, skill files and workspace files are handled.
- Hardened the packaged app against code injection by other local programs.

## [1.2.0] - 2026-10-12

Changes since [v1.0.2] (2026-07-26). Version 1.1.0 was never tagged; its changes ship here.

### Added

- Goal and plan modes with persistent goal lifecycle, execution budgets, validated response envelopes, and dedicated composer commands.
- A redesigned agent runtime with run state management, cancellation, background tools, retries, context budgeting, subagents, and user-input requests.
- File editing history with undo and redo support, atomic writes, attachment externalization, and safer session persistence and recovery.
- Fine-grained sandbox and permission controls, including path-scoped grants and mandatory one-time approval for destructive actions.
- A knowledge system with local RAG indexing and similarity search, source provenance, scheduled indexing, and evaluation fixtures.
- Embedding support for OpenAI-compatible, Cohere, Jina, Nomic, and Voyage providers, plus consented Pinecone mirroring of indexed documents before publication to the local SQLite index.
- Realtime voice conversations and dictation with OpenAI and xAI support, PCM capture/playback, and configurable realtime voice settings.
- Background microphone, camera, and screen recording tools with status and stop controls.
- App packages, isolated app windows, manifests, stores, import/delete flows, file watching, and app management settings.
- A Workspace Markdown editor and file viewer, plus bundled document, spreadsheet, presentation, and PDF skills.
- Provider manifests and catalogs for models, bots, channels, storage, search, vector databases, and transactional email.
- A Telegram bot channel with credential-backed configuration, voice handling, and sender policies.
- Task scheduling APIs and agent tools for creating, updating, pausing, resuming, deleting, listing, and immediately running tasks.
- MCP local-server import and registry support, server testing, secret handling, OAuth record isolation, and expanded MCP settings UI.
- New model adapters and catalog entries across text, speech, transcription, image, sound, video, and embedding services.
- Data archive and remote-purge controls, database APIs, workspace APIs, and cloud/storage management screens.
- A Library with folders, file import, previews, downloads, moves, and deletion; a Workspace file view and coding-service project and session APIs.
- Structured identity and user profiles with separate name and title fields, separate user pronouns, and generated `AGENTS.md` context from saved profiles.
- Code for version-history file sync with local snapshots, immutable remote versions, and conflict-aware change tracking. Nothing in the app starts it in this release.
- New settings pages for general preferences, persona, permissions, data, storage, apps, Library, Workspace, Knowledge, realtime voice, provider keys, and tasks.
- Provider manifests and catalogs for Black Forest Labs, Cartesia, Cohere, Deepgram, Ideogram, Jina, and Pika, plus expanded catalogs for Anthropic, Google, OpenAI, Qwen, Z.ai, Mistral, MiniMax, Kling, ElevenLabs, and xAI.
- Speech-to-text adapters for Cartesia, Cohere, Google, MiniMax, Qwen, and Z.ai, with streaming transcription support.
- Text-to-speech adapters for Pika, Qwen, and xAI, multi-speaker dialogue synthesis, and text-to-audio adapters for Google, Kling, MiniMax, and Pika.
- Image adapters for Kling, MiniMax, OpenAI, and Z.ai, and video adapters for Black Forest Labs and Z.ai.
- Google embeddings, ordered batch results, and embedding response validation.
- Realtime voice support for Google and Qwen, including audio resampling, transport handling, and conversation history.
- Sound feedback for messages, assistant activity, and navigation, with a menu toggle and a general settings preference.
- Context usage reporting with per-model context limits and token accounting in the conversation view.
- Health checks for scheduled tasks with status history and a dedicated health settings page.
- Knowledge indexing status, progress, cancellation, sanitization, and validation, plus split Embedding, Indexing, Search, Sources, and Storage settings sections.
- Onboarding steps for chat defaults, context compaction, media tools, voice, and per-service configuration.
- Text selection handling, a navigationbar context menu, and media previews in settings rows.
- Broader unit, integration, and end-to-end coverage for the agent runtime, permissions, sessions, providers, apps, channels, MCP, RAG, realtime voice, storage, settings, media, sounds, health, context usage, and model contracts.

### Changed

- Reorganized the main process, preload bridges, shared API types, model adapters, agent tools, and settings routes into domain-focused modules.
- Consolidated model selection and provider credentials into shared stores and a manifest-driven provider catalog loaded at runtime.
- Renamed scheduled jobs from cron/schedules to tasks and recorder tools to explicit microphone, camera, and screen actions.
- Reworked onboarding and provider settings to configure models, bots, vector databases, and storage inline.
- Redesigned Settings navigation around General, Assistant, Brain, and Extensions groups.
- Kept the default agent workspace under `~/.kucedr/workspace`, stored sessions in a sibling `sessions` directory, and standardized the persisted system prompt as `SYSTEM.md`.
- Routed model operations through the unified `window.models` preload API and channel/provider operations through the app API.
- Changed generated media to save into the agent workspace by default and kept backup/restore separate from the version history sync code.
- Simplified channel configuration around provider credentials and a single default channel.
- Improved prompt editing, attachment handling, tool activity, permission prompts, message rendering, navigationbar behavior, audio/video players, and startup layout.
- Updated English and Italian translations for the new and reorganized settings, providers, channels, storage, knowledge, and agent features.
- Restructured the channels settings into a channel list and a single channel detail view.
- Pruned the LLM catalogs to models with tool-calling support, trimming Cohere, Mistral, Reka, and retired Z.ai entries.
- Replaced the light and dark logo images with a theme-aware masked logo and added it to the empty conversation state.
- Moved generated-media saving into a shared main-process module and resolved media directories centrally.
- Updated README, CONTRIBUTING, SECURITY, provider, package, and Supabase documentation.
- Updated dependencies, including the Model Context Protocol SDK, `marked`, `node-cron`, PostCSS, and ts-jest.

### Fixed

- Preserved main-window dimensions correctly when switching compact and regular layouts.
- Prevented startup-page horizontal overflow and corrected multiple settings navigation and vector database routes.
- Hardened plan output validation and reset goal composer state after submission.
- Corrected attachment persistence, interrupted conversation history, session recovery, and cancellation behavior.
- Fixed model context/input/output limits, retry timing, tool signal lifetime, and background tool execution.
- Corrected provider capability lookups, fallback model selection, realtime transcription errors, and embedding result labels.
- Fixed MCP OAuth persistence, secret filtering, import paths, form validation, and server record handling.
- Corrected channel credential lookup, security scoping, and Telegram behavior.
- Fixed recorder data URL parsing, device capture wiring, voice recording controls, and media playback edge cases.
- Corrected Pinecone upserts, RAG indexing behavior, storage endpoints, and synchronization paths.

### Removed

- Legacy project routes and APIs, obsolete tools and prompt context, and superseded navigation and storage synchronization options.
- Legacy widgets in favor of apps.
- Per-model IPC/preload modules and per-kind model stores superseded by the unified models API and shared store.
- Legacy channels IPC/preload surfaces superseded by app-level channel and bot APIs.
- Legacy cron modules and tool names superseded by tasks.
- Obsolete policy settings and policy modules superseded by permissions and sandbox controls.
- Temporary Electron and Playwright driver scripts used during development.
- The apps submenu from the application menu, and the apps and tasks submenus from the tray menu.
- The combined setup models and setup search onboarding steps superseded by the per-service steps.

[1.2.0]: https://github.com/HaraldBregu/kucedr/compare/v1.0.2...v1.2.0
[v1.0.2]: https://github.com/HaraldBregu/kucedr/releases/tag/v1.0.2
