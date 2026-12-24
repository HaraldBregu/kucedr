# Kucedr Feature Reference

Kucedr is a cross-platform Electron desktop assistant that turns chat requests into model responses, tool calls, local file and process work, web research, generated media, background checks, and messaging-channel replies.

This document describes the feature set present in the current source tree, grouped from most to least central to the product, and orders items within each group the same way. It distinguishes working behavior from surfaces that are only partially wired so that a visible setting or catalog entry is not mistaken for an end-to-end capability.

## Feature status

| Status       | Meaning                                                                                                                                 |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Available    | The current renderer and main process are connected to an implementation. Provider credentials or OS permissions may still be required. |
| Partial      | A useful portion is implemented, but an important control or execution path is missing.                                                 |
| Placeholder  | A visible control or surface exists, but its intended workflow is not connected.                                                        |
| Catalog only | The provider or model is selectable or described, but no working execution adapter is present.                                          |

## Contents

- [Product overview](#product-overview)
- [1. Core conversation experience](#1-core-conversation-experience)
- [2. Agent runtime and automation](#2-agent-runtime-and-automation)
- [3. Providers and model catalogs](#3-providers-and-model-catalogs)
- [4. Media generation](#4-media-generation)
- [6. Desktop, settings, and extensibility surfaces](#6-desktop-settings-and-extensibility-surfaces)
- [7. Privacy, storage, and security](#7-privacy-storage-and-security)
- [8. Platform and packaging](#8-platform-and-packaging)
- [Source map](#source-map)

## Product overview

Kucedr provides:

- Persistent, streaming conversations with multiple local chat sessions.
- An agent loop that can use files, patches, commands, long-running processes, the web, a browser, skills, MCP tools, media generation, automation tools, and one-level subagents, with relevant memory supplied automatically to chat and voice.
- Image and PDF attachments for multimodal requests, and live or recorded speech-to-text input with text-to-speech playback.
- Independent provider and model selection for chat, transcription, speech, image, video, audio, and scheduled work.
- Local skills, remote HTTP MCP servers, local stdio MCP servers, and standalone app windows.
- Persistent schedules and provider-backed cloud backup for local folders.
- A built-in Workspace for browsing agent files and editing Markdown, plus a Library for imported local files.
- Local configuration, conversation history, memory, generated-media storage, and operational logs.
- Windows, macOS, and Linux packaging; partial English and Italian localization; light, dark, and system themes.

## 1. Core conversation experience

The chat surface is the primary way users interact with Kucedr, so its setup, input, and rendering behavior are documented first.

See [Home UI](ui/HOME.md) for the layout, session, composer, message, tool, and voice behavior
contract.

### First-run setup

The first launch opens a start window with **Welcome** and five stages: **Account**, **Plugins**,
**Model**, **Chat**, and **Permissions**. Account sign-in is optional; users
can continue in local-only mode. After sign-in or local-only continuation, Kucedr checks for a
stored Assistant provider and model. A complete configuration opens Home, while an incomplete one
continues through setup. A restored signed-in user runs this check automatically and skips Account.

Plugins needs one enabled plugin with chat models, Model a saved API key of a chat provider or a
local one that needs no key, such as Ollama, and Chat the Assistant model. Coding agents are optional
there and start only when **Check** is pressed. Permissions lists what the operating system lets the
user decide, all of it optional. Speech, search, media, and task models are chosen later in Settings.

See [Start Page Flow](ui/START.md) for routing, authentication branches, navigation behavior,
validation, persistence, and completion rules. The same provider keys and service selections can
be changed later in Settings.

Provider API keys are sealed with the OS keychain in Kucedr's local application data and stay in the main process; Settings shows only whether a key is saved. Requests and credentials are still sent to the configured provider as required for authentication and inference.

### Chat input

- The multiline TipTap prompt editor supports Markdown-oriented editing and keyboard submission.
- `Enter` sends when appropriate; modified Enter and structural contexts such as lists or code blocks retain their editor behavior.
- `Cmd/Ctrl+/` focuses the prompt editor.
- The send button becomes a stop button while a response is running. Stopping aborts the active run and rejects pending tool-approval requests.
- Starting a new request for the same agent also cancels that agent's previous active request.
- Empty conversations show a time-of-day greeting and six guided prompts: Plan my day, Rain sound, Create an image, Video, Brainstorm project ideas, and Draft a thank-you. Selecting one fills the composer without sending it.
- The composer says **Ask anything** in an empty chat and **Send follow-up** in an existing one. Dictation keeps the input geometry fixed and changes its footer controls.

### Attachments

- Multiple files can be attached to one request. The tray shows filenames, types, sizes, removal actions, image previews, and recorded-audio playback.
- Queued files persist as session drafts. Sending captures them for the agent request and clears the tray.
- Submitted attachments render with the user message and are restored from conversation history.
- Files are checked against the selected model's attachment rules when added and before sending: a type the model cannot read, or a file over the manifest's count or size limits, is refused with a message. Files with no size limit in the manifest, including text files, are limited to 5 MB.

### Slash commands

`/task_list`, `/create_task`, and `/delete_task` are expanded into agent instructions before the
message is sent. Home does not currently mount a general slash-command menu or searchable skill
picker.

### Voice input and playback

- With a streaming speech-to-text model, Kucedr captures mono PCM audio and appends partial and final transcript events live.
- With a batch-only model, Kucedr records audio locally, submits it when recording stops, and appends the returned transcript.
- Dictation includes microphone permission checks, elapsed time, a waveform, confirm, cancel, and
  error states. The current dictation panel does not expose mute.
- Assistant responses can be read aloud through the configured text-to-speech provider.
- With a supported OpenAI or xAI realtime model configured, the empty-composer voice action starts
  a full-duplex session with microphone capture, assistant audio playback, transcript messages,
  interruption, tool activity, permissions, and generated media in the normal conversation.

### Response rendering

- Assistant output streams into the current response.
- GitHub-flavored Markdown, headings, lists, tables, blockquotes, line breaks, inline code, and syntax-highlighted code blocks are rendered.
- External links open outside the application.
- Copy, read-aloud, and reply/focus actions are available on assistant messages.
- Tool calls collapse into a single activity section per response, closed by default, whose header shows the live status (Thinking…, Reading file…, Searching on web…); expanding it shows each call's state, input, output, duration, and tool-call identifier.
- Generated images, video, and audio appear inline. Local media can be played without leaving the conversation.
- Image context menus can open, reveal, copy the image, copy its path, or save a copy. Video and audio menus can open, reveal, copy the path, or save a copy.
- User messages include their submitted attachments, including after transcript restoration.

### Sessions and conversation history

- The Home sidebar starts a new UUID-backed conversation or switches to an existing one. Its context menu supports rename, confirmed clear, confirmed compact, open location, and confirmed deletion.
- Sessions are listed newest first and titled from the first user message, shortened to 60 characters.
- Switching sessions restores its stored transcript; the Home view loads at most the last 50 stored messages before expanding tool results.
- Stored transcripts remain complete. Model calls always retain the current run and add older complete turns within a 50-message, 120,000-serialized-character history budget.
- Settings includes a Chat History screen with session title, creation date, and confirmation-backed deletion.
- Session storage is separated into `main` and `task` categories.
- Each stored session can contain `messages.json`, append-only `run.jsonl`, and the latest system prompt in `SYSTEM.md`.

There is a clear-messages API in the runtime, but the current Chat History screen exposes per-session deletion rather than a separate clear button.

## 2. Agent runtime and automation

This group covers what makes Kucedr an agent rather than a chat window: the tool-calling loop, its permission model, and the automation surfaces (skills, MCP, schedules) built on top of it.

### Agent runtime

Kucedr uses an iterative tool-calling loop:

1. Build a system prompt from the base assistant contract, tool descriptions, workspace metadata, the live filesystem inventory, and any skill loaded during the run. Editable profile and memory files are prepended separately as user-controlled context, while the always-available skill activation tool carries a bounded project-and-user catalog marked as untrusted routing metadata.
2. Stream a model turn and collect text, reasoning continuity where supported, and tool calls.
3. Run requested tools, stream their activity into the conversation, and append results to the transcript.
4. Continue until the model returns no tool calls, the request is cancelled, an error occurs, or the 20-turn session limit is reached.

Each model turn currently allows up to 8,192 output tokens and is retried once after a provider failure.

Home sends each prompt at the reasoning effort the user saved for the model in the composer's model menu or in the reasoning effort select of Settings → Assistant, or at `medium` when none is saved; the prompt's text does not change it. The main-process IPC normalizer carries effort, context mode, and tool allow/deny lists into the run. The model adapter receives effort, context mode changes the supplied context, and tool lists filter available tools.

### Built-in tools

| Area       | Tools and behavior                                                                                                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Files      | Read a complete UTF-8 file, create or overwrite a text file, replace one exact unique match, and apply structured multi-file patches.                                                                               |
| Commands   | Run a shell command with working directory, environment, timeout, yield/background behavior, and optional PTY. Host elevation, gateway execution, and remote-node execution are not implemented in this runtime.    |
| Processes  | List, poll, page through logs, write text, submit text, paste, send special keys, kill, clear, or remove retained long-running process sessions.                                                                    |
| Web search | Query the selected Brave or Tavily engine for 1–20 results using its API key from Settings. `BRAVE_API_KEY` and `TAVILY_API_KEY` remain available as environment fallbacks.                                         |
| Web fetch  | Fetch public HTTP(S) pages or JSON, follow up to three redirects, convert HTML to plain text, and truncate long output. Private, loopback, and link-local targets are blocked.                                      |
| Browser    | Drive the browser pane beside the chat: manage tabs; navigate; take DOM/text snapshots, screenshots, PDFs, or page archives; read console output; and click, type, press, hover, drag, select, fill, scroll, wait, or evaluate. |
| Media      | Generate an image, video, music track, or sound effect with the configured service and save agent-created output in `~/.kucedr/library` by default.                                                                 |
| Skills     | Load an enabled skill's `SKILL.md` instructions and return its directory path to the current run.                                                                                                                   |
| MCP        | Load enabled server tools dynamically as `mcp__<server>__<tool>`.                                                                                                                                                   |
| Schedules  | Create, update, pause, resume, delete, inspect, list, or trigger persistent schedule records. See [Scheduled tasks](#scheduled-tasks) for the execution limit.                                                      |
| Bootstrap  | Complete the one-time conversational bootstrap after profile files have been written.                                                                                                                               |
| Subagents  | Run one independent subagent with a fresh conversation and the same tool set except further subagent spawning.                                                                                                      |

Agent runs have one explicit runtime type:

- `default` resolves every tool call against the live global permission policy. Approval is interactive only when the run has both an originating window and an event callback; otherwise `ask` denies immediately.
- `background` is available only to trusted main-process callers. It resolves the same stored policy without interactive approval, so an **Ask** decision is denied. An omitted tool allowlist exposes the full catalog, a non-empty allowlist narrows it, and an explicit empty allowlist exposes no tools.

Both types still enforce capability filtering, input validation, cancellation, timeouts, resource locks, execution budgets, sandboxing, OS permissions, and authorization implemented inside a tool. Subagents inherit the parent run type and exact filtered tool IDs, but cannot spawn nested subagents.

### Permissions and execution control

The Permissions screen provides persistent controls for sensitive tools:

- The policy has three buckets: `read`, `write`, and `exec`.
- Each bucket contains only `allow` and `deny` rule arrays. There is no persisted `ask` property.
- All entries are absolute or home-relative path globs. Exec allow entries identify directories where sandboxed commands may write files.
- The default policy trusts only the agent workspace, recursively, for reads, writes, and sandboxed commands. Unmatched sensitive operations resolve to an interactive **Ask** decision.
- Library is not a trusted location. Media, recorder, and browser screenshot or PDF tools still save there when no directory is given, because that is their own output folder; a block rule on Library stops them. Other tools need a location rule to change files in Library.
- Other tools use their capability policy; sensor access and external effects retain separate approval requirements.
- An interactive permission card offers **Deny**, **Allow once**, and **Trust this location** when the grant can be persisted.
- Trusting a location stores a recursive containing-folder glob for the requesting capability.
- Resetting restores the default workspace path glob in all three buckets and removes every other location.

Permissions use this top-level structure:

```json
{
	"read": {
		"allow": ["/workspace/**", "/tmp/**"],
		"deny": ["/workspace/.env", "/workspace/secrets/**"]
	},
	"write": {
		"allow": ["/workspace/src/**", "/workspace/tests/**"],
		"deny": ["/workspace/.git/**", "/workspace/config/prod/**"]
	},
	"exec": {
		"allow": ["/workspace/**", "/shared/build-cache/**"],
		"deny": ["/workspace/private/**"]
	}
}
```

Rule resolution is deny-first:

- Any matching deny rule denies the operation, even when an allow rule also matches.
- The workspace is the only location trusted by default; explicit block rules remain effective.
- If no deny matches, a matching allow rule allows the operation.
- If neither matches, the operation, a read included, requests approval when interactive and is denied in background calls and bot tasks, which have no approval window. Reading a skill folder or an MCP server folder (`~/.kucedr/mcp/servers` and a plugin's `mcp` folder) needs no rule, and neither does a tool writing its own output folder (Library for media, recordings and captures); a skill folder is read without asking even when it lies inside another workspace's folder, which is otherwise closed. A skill or MCP folder reached through a link that sits where commands may write (the workspace, a trusted folder) does not count, as for allow rules: a command could have put the link there. Writing there is decided like any other write: into `~/.kucedr/skills` it asks each time, also for a file the agent created in the same chat, and into `~/.kucedr/mcp/servers`, an installed plugin's folder or another workspace's folder it is refused. A channel chat has no approval window either, and there the operation is allowed instead ([Channels](CHANNELS.md)).
- A trusted location stops counting when a link in its path sits where commands can write (a trusted command folder or the sandbox's temporary folder), so a link a command made cannot redirect it; links outside those places, such as `/tmp` on macOS, are followed as before. A bot's folder is kept as its real path and is refused at every run when it is reached through such a link. Because a bot keeps the folder it is given, approving a bot's folder is never a one-time allowance: its card offers Trust this location or Deny.
- Shell syntax does not change the permission decision. Commands using pipes, substitutions, or redirections run without a prompt when every declared location is trusted.
- `bash.workdir` and every `bash.readRoots` and `bash.additionalRoots` entry are canonicalized before authorization. Relative roots resolve from the command working directory.

Important boundaries:

- Normal `bash` calls run inside the operating-system command sandbox. Writes are confined to trusted exec paths and the runtime temporary directory (`TMPDIR`); explicit read, write, and exec denies remain effective. On macOS and Linux reads in the home folder and on mounted drives are confined to the workspace, trusted read and exec paths, the call's approved roots, skill folders, the toolchain folders of the home folder (shell startup files, git settings, version managers such as `~/.nvm` or `~/.pyenv`, package caches such as `~/.cache` or `~/.npm`, `~/.cargo`, `~/.gradle`, and the toolchain parts of `~/.config` and `~/.local`), the program folders on the user's PATH (with the toolchain folder above a `bin` entry, never the home folder or a personal folder such as Documents), Kucedr's data folder except its protected stores and chat transcripts, and on macOS `~/Library/Caches`, `Developer`, `Python`, `pnpm`, `Java`, `Android` and `org.swift.swiftpm`; system and program folders stay readable. Other apps' folders and sign-ins in the home folder (for example `~/.claude`, `~/.supabase`, `~/.config/opencode`) stay closed until the user opens them. A link in those folders or in the sandbox's temporary folder is followed only within open places, and a temporary folder a command removed or replaced is restored before the next command. On Linux an open folder that holds a writable one is opened around it, so the writable folder stays writable.
- A command that needs to create, modify, or delete files in an outside directory must declare it in `additionalRoots`, including its working directory if that directory needs write access. Kucedr asks before spawning the command; a one-time approval extends only that sandboxed invocation. A folder named there that does not exist yet is created by the command itself; the app makes only its missing parent folders (on Linux the folder too).
- A sandboxed command cannot create or change a settings folder or file inside the workspace or below a trusted or approved folder: `.git/hooks`, `.git/config`, `.claude`, `.codex`, `.pi`, `.opencode`, `opencode.json`, `opencode.jsonc`, `.cline`, `.clinerules`, `.vscode`, `.idea`, `.mcp.json`, `.gitconfig`, `.gitmodules`, `.ripgreprc` and the shell start files (`sandbox/configs.ts`; on macOS at any depth, on Linux and Windows the ones that already exist directly in the folder). The write and edit tools ask before changing one, and `elevated: true` runs the command on the host. So `git init`, `git clone` and `git remote add` in the workspace need `elevated: true`. On macOS the sandbox runtime also closes its own list (`.vscode`, `.idea`, `.git/hooks`, `.git/config`, `.claude/commands`, `.claude/agents`, `.mcp.json`, `.gitconfig`, `.gitmodules`, `.ripgreprc` and the shell start files) below the app's working directory. For an app started from Finder that is the disk root, so there these names are closed everywhere; under `npm run dev` it is the checkout.
- A command that intentionally needs host execution must use `elevated: true`. Host execution always requires interactive approval and cannot be persisted as a trusted location.
- Windows does not support per-invocation filesystem overrides. An outside location must be trusted persistently before a Windows sandboxed command can write to it.
- On Windows a sandboxed command runs as the account `srt-sandbox`, which the setup creates. In the user's home folder that account can open only the workspace, trusted locations, skill folders, MCP server folders and folders whose own rights let every user of the PC in, so a program installed for the user alone does not run there. When the home folder itself lets every user in, commands can open the places closed by default too, such as saved sign-ins. Elsewhere it can read and change what any user of the PC can, such as a folder on a second drive. In both cases a place that a rule blocks and the folder of another workspace are closed to it, except a folder or file inside that lets every user in by rights of its own: block that one too. A block counts for what exists when the command starts. A folder in the home folder that lets every user in stays closed to commands when its rule goes, until that folder itself is trusted; opening a folder around it is not enough.
- On Windows Kucedr can open or close a place only when the user may change its rights and the drive keeps rights, which exFAT does not. A trusted folder that Windows does not let it open, such as one in `C:\Program Files`, stays as open to commands as it is to any user of the PC. When a place that must be closed cannot be, no command runs, and the assistant gets the name of the place unless closing it took more than a minute. A settings folder or file directly in a trusted folder or the workspace, such as `.git/config`, is one of those places, so no command runs while a git project on an exFAT drive is trusted or is the workspace.
- On Windows, closing a place inside an opened folder or outside the home folder also writes an entry through the whole folder around it. With 100,000 files there that takes about 11 seconds for each closed place, at the first command after a start of the app, a change of the permissions, a switch of the workspace, or when another program replaced a trusted or blocked place or a settings file. The app stands still meanwhile, and commands fail when it takes more than a minute.
- On macOS and Linux, permission edits apply to newly wrapped commands without stopping already-running sandbox sessions. Windows sandbox policy changes require reinitialization and may stop active sandboxed commands; so does a trusted or blocked place, or a settings file such as `.git/config`, that another program replaced, as git does when it saves one.
- A command that reads or lists an outside directory, or reads a single outside file, must declare it in `readRoots`; an outside working directory counts as one. On Windows the shell's `type`, `copy`, `findstr` and `dir` look into the folder first, so a single trusted file is not enough for them; other programs can read it. Kucedr asks before spawning the command, and a read approval grants no write access. Undeclared outside reads and writes are blocked by the sandbox; retry with the directory in `readRoots` or `additionalRoots`.
- Background calls never bypass stored permissions. Because they cannot display an approval request, an **Ask** result is denied.
- Relative policy paths such as `Desktop/**` resolve from the user home directory.
- Permission rules are managed as trusted or blocked locations in Settings, scoped to read, write, and execute capabilities.
- **Allow once** authorizes one invocation; **Trust this location** saves a recursive grant for later runs, including overwrites, moves, deletes, undo, and redo. Approval and rejection outcomes are recorded in the session trace.
- MCP tools ask by default, whatever a server's `readOnlyHint` says. A server set to `never` does not ask, and Allow on a single tool wins over a server set to `always`.

### Skills

Skills are folders containing `SKILL.md`. Runtime discovery scans the managed user directory at `~/.kucedr/skills` and the `skills` folders of installed plugins, skipping hidden folders. The workspace is not scanned, so a file in the workspace cannot replace a skill.

The Skills settings area can:

- List installed skills with name and description.
- Open the skills root in the system file manager.
- Refresh the catalog.
- Import one or more selected skill directories and report imported and skipped counts.
- Inspect ID, format, version, category, safety level, visibility, author, required and allowed tools, required connectors, tags, model visibility, folder path, skill-file path, and validation diagnostics.
- Enable or disable a skill.
- Export/download a skill directory.
- Delete a skill after confirmation.

Validation requires frontmatter `name` and `description`. Names are lowercase alphanumeric/hyphen identifiers of 1–64 characters, and descriptions are limited to 1,024 characters. Importing an existing ID replaces its folder. Only enabled skills can be loaded by the agent.

The Home slash menu searches installed skills. An explicit selection or matching request activates the validated `SKILL.md` body on the next turn. The loader returns the canonical skill directory and a bounded resource inventory; bundled scripts, references, and assets are read separately only when the loaded instructions require them. Skill `allowed-tools` is parsed and shown, but not enforced.

### MCP servers

Kucedr supports two MCP transport types:

| Transport   | Configuration                                                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Remote HTTP | Server ID, name, URL, optional bearer token, and optional OAuth client ID and client secret.                                                |
| Local stdio | Server ID, name, command, whitespace-split arguments, optional `KEY=value` environment variables, and an optional stored working directory. |

MCP settings provide:

- One unified list for remote services, configured commands, and discovered local packages.
- An enable/disable action in the server list, registry diagnostics, and test results on each server's detail page.
- An inline add form and detail-page edit form. Server ID and transport type are fixed after creation.
- Detail-page configuration, testing, and removal for configured servers; filesystem packages remain file-authoritative and are edited through the same detail workflow.
- OAuth authorization for HTTP servers without a bearer token, including reauthorization.
- Dynamic discovery of local server packages from `~/.kucedr/mcp/servers`.
- A live connection test on each server's detail page that reports tool count and latency. The current Settings page has no local-package upload, folder-opening, or manual refresh control.

Each discovered local server lives in its own folder and contains an `mcp.json` manifest:

```json
{
	"id": "filesystem",
	"name": "Filesystem",
	"type": "stdio",
	"command": "node",
	"args": ["dist/server.js"],
	"env": { "MODE": "production" },
	"cwd": ".",
	"require_approval": "always",
	"enabled": true
}
```

The folder name is used as the ID when `id` is omitted. IDs use lowercase letters, numbers, and single hyphens. Relative `cwd` values are resolved from the package folder; omitting `cwd` also runs the command from that folder. Kucedr rescans the directory whenever settings or an agent run reads the MCP registry, so adding or removing a valid folder does not require an app restart. Explicitly configured servers take precedence over a discovered package with the same ID, and malformed or duplicate local packages are reported in Settings instead of preventing other servers from loading.

A dependency-free package with three sample tools ships in the core plugin at `resources/plugins/kucedr/mcp/demo-server`; test it in Settings.

When an MCP server is authenticated or tested, Kucedr saves its complete tool catalog locally. At the start of a run, enabled servers without a saved catalog are listed first, each once per configuration; one that fails waits for a change in MCP settings or a **Test**, and the agent is told why it has no tools. MCP tools wait until `tool_search` loads them, on every model, and stay loaded for the rest of the chat. The instructions a server gives are saved with its catalog and shown to the agent. After a plugin install or a message added during a run, the servers are read again. Agent runs search these saved definitions without connecting to servers or calling `tools/list`; a selected tool connects to its server when executed. Use **Test** in MCP settings to refresh a catalog after the server changes its tools.

Current limits:

- A stored `require_approval` field is enforced: it sets an MCP tool's default permission to allow or ask, and with `always` only an Allow on the tool itself skips the question. With `defer_loading` set to `false`, a server's tools are loaded from the start of every run; MCP Settings has no switch for it.
- Dynamically loaded MCP tools are not included in the built-in gated-tool list; only their own `require_approval`-derived default applies.

### Scheduled tasks

Kucedr persists cron schedule records with:

- A name and optional description.
- A cron expression.
- Enabled or paused state.
- An agent prompt.
- Created and updated timestamps.
- Create, update, pause, resume, delete, get, list, and run-now operations.
- A separate provider and model selection for scheduled work.
- Startup reconciliation that reloads and reschedules persisted records.

The Tasks settings screen selects the task provider/model and lists each schedule's name, prompt,
cron expression, and enabled state. Task details expose metadata, **Run now**, and confirmed
deletion. **New task** and **Edit** open a form for the name, instructions, cron schedule (shown in
plain words) and allowed tools.

Scheduled tasks saved from the task form run as background agents with only the tools ticked there; none ticked means no tools. Tasks created by the agent, or saved before the form existed, have no allowlist and keep the full catalog until edited in the form. A schedule may fire at most once every 5 minutes, and at most 3 tasks run at once. A failed run is shown on the task and raises a notification.

Scheduled prompts and **Run now** invoke the agent directly as background runs.

### Personalization, workspace, and memory

Kucedr maintains an agent workspace in local application data with these Markdown files:

| File           | Purpose                                                         |
| -------------- | --------------------------------------------------------------- |
| `AGENTS.md`    | Generated agent context from the saved profiles and memory.     |
| `BOOTSTRAP.md` | One-time conversational setup instructions for a fresh profile. |
| `IDENTITY.md`  | Assistant identity and presentation.                            |
| `SOUL.md`      | Personality and behavioral guidance.                            |
| `USER.md`      | User profile and preferences.                                   |

Missing identity, soul, or user profiles are not created by a read or startup check. Every main chat turn, a channel's included, ends its system prompt with the identity, soul and user profiles that have content, so they are also in the chat's saved `SYSTEM.md`; tasks, subagents and anonymous chats get none. Realtime voice does not receive them, nor does any prompt get `BOOTSTRAP.md`, and a first chat is no longer held to profile setup; the `profile` tool still reads and writes the three profiles, and bots receive the soul and user profiles, except in a task from another user's bot, which gets the soul profile only. The live workspace inventory is added to the prompt separately.

The standalone memory module stores `settings.json`, consolidated `MEMORY.md`, and cumulative Markdown transcripts for main chat and realtime voice sessions under `~/.kucedr/memory`. Each `<session-id>.md` file includes its update date, the provider and model the chat last ran on, and readable `User:` and `Assistant:` sections. When a chat has had no new turn for two minutes, the module extracts durable memories from its new messages, applies explicit user corrections and forget requests, and conservatively removes obsolete or redundant records. Generation uses the model chosen in Memory Settings, or the chat's own model when none is chosen, with dedicated prompts and no tools. The model returns only the records to add and the record IDs to remove as JSON; the module validates that list, applies it to the current document and writes it atomically, so records the model does not name are kept. A record the model replaces with a newer statement is kept as retired, with the reason, and a dated plan or an old awaiting item expires the same way; retired records are listed in Memory Settings and never sent to a model, a removal with no replacement deletes the record and stops it returning, and the Settings list flags records that state two values for the same thing. Failed or truncated output leaves the prior document and pending checkpoints intact. After an update, at most once in 24 hours and only with 10 or more new records, one more call per section to the same model merges duplicates and shortens long records. What it replaces is kept as retired, remembered records are left alone, a section that would lose over a third of its records is left as it was, and the document from before is kept as `MEMORY.before-tidy.md`, from which forgotten records are removed too. Turns that ran on a local model, or on a model that is unknown or no longer set up, are never sent to a hosted memory model, not even as context for a later turn; they are marked processed instead. Main chat in minimal or workspace mode receives at most 6,000 characters of records, each with the day it was saved: the profile first, then preferences, remembered records and the newest of the rest. They stand at the end of its system prompt with the time they were read, so they are also in the chat's saved `SYSTEM.md`; saved summaries are not included. A chat keeps that copy so replies stay cached, and takes a new one after 30 minutes without a model call, after compaction, a model change or a restart, or when a record in it was forgotten, edited or replaced; when other chats saved facts since, the chat is told and can look them up. A forgotten, edited or retired record is also removed from the memory copies that chats from before 2026-12-22 carry in their messages, and realtime voice receives bounded relevant memory automatically as untrusted reference context. Tasks and subagents receive no personal memory. Leftover temporary files in the memory folder are removed at start. Memory Settings configures enablement, model, model options, and memory type, and lists every record with its section, source chat, and date for editing or deletion. In main chats the `memory` tool saves or deletes facts at once on an explicit request and returns them, and searches the saved records and summaries. By default it asks before a change and searches without asking.

## 3. Providers and model catalogs

See [Provider Reference](PROVIDERS.md) for the complete built-in provider inventory, exact service
IDs, credential requirements, and the distinction between catalog entries and executable adapters.

### Chat and research providers

Provider routing uses the native Anthropic Messages API for Anthropic, the OpenAI Responses API for OpenAI, and the OpenAI-compatible Chat Completions path for every other chat provider.

The chat catalog includes Anthropic, DeepSeek, Google, Kimi, MiniMax, Mistral, OpenAI, Qwen,
Reka AI, xAI, and Z.ai. Exact model names, IDs, and support notes are maintained in
[Provider Reference](PROVIDERS.md#chat-and-research).

The built-in catalog contains 22 provider manifests.
Model-provider entries include capability labels and an external setup link.

Realtime voice has IPC and execution adapters for supported OpenAI and xAI models. Home connects
these models to microphone capture, assistant audio playback, transcripts, and tools in the current
chat session. Voice uses realtime models only: it has no transcription model, no image, video, or
sound generation tools, and no knowledge search, because each of those calls another model.

### Speech services

#### Speech-to-text

Realtime and recorded transcription use independent saved selections. Settings filters models by whether they implement streaming or batch transcription and provides a live test and a record-then-transcribe test.

Deepgram, ElevenLabs, Mistral, OpenAI, Qwen, and xAI have speech-to-text adapters. See
[Speech to text](PROVIDERS.md#speech-to-text) for the batch and streaming support of each model.

The transcription API accepts optional language, prompt, temperature, and sample-rate settings. Batch audio is capped at 64 MiB of encoded input, and realtime chunks are capped at 256 KiB.

#### Text-to-speech

Settings selects a provider/model and can synthesize and play editable sample text. Responses can use the same service for read-aloud playback. Input text is required and capped at 4,096 characters.

Cartesia, Deepgram, ElevenLabs, Google, MiniMax, Mistral, and OpenAI have text-to-speech adapters.
See [Text to speech](PROVIDERS.md#text-to-speech) for their exact model catalogs.

## 4. Media generation

Media can be generated by agent tools during a conversation. Agent settings persists independent image, video, and audio provider/model selections.

- Agent-created image, video, and audio files are saved in `~/.kucedr/library` by default and displayed automatically in chat. The user can request a different output directory.
- Camera, microphone, and screen recordings, browser screenshots, and browser PDFs use the same Library default and honor an explicitly requested directory.
- Library also accepts user-uploaded files and supports folders, previews, and file management.

### Image adapters

| Status    | Provider and models                                                |
| --------- | ------------------------------------------------------------------ |
| Available | Black Forest Labs: FLUX.2, FLUX.1 Kontext Pro, FLUX1.1 Pro Ultra   |
| Available | Google: Gemini 3.1 Flash Image Preview, Gemini 3 Pro Image Preview |
| Available | Ideogram: 3.0, 2a                                                  |
| Available | Qwen: Qwen Image, Qwen Image Edit                                  |
| Available | xAI: Grok Imagine Image, Grok Imagine Image Quality                |

### Video adapters

| Status    | Provider and models                 |
| --------- | ----------------------------------- |
| Available | Google: Veo 3.1, Veo 3.1 Fast       |
| Available | Kling: 2.5 Turbo, 2.1 Master        |
| Available | MiniMax: Hailuo 2.3, Hailuo 02      |
| Available | Pika: 2.2                           |
| Available | Qwen: Wan 2.5 T2V, Wan 2.2 T2V Plus |
| Available | xAI: Grok Imagine Video 1.5         |

### Audio adapters

| Status       | Provider and models                                               |
| ------------ | ----------------------------------------------------------------- |
| Available | ElevenLabs: Eleven Music, Eleven Music v2, Eleven Music v2.5, ElevenLabs Sound Effects, Eleven Sound Effects v2, Eleven Sound Effects v3 |

The built-in audio catalog lists only models with executable adapters.

### Media output in Settings

**Settings → Library** provides Collections and List views, upload, folders, sorting, selection, preview, move, download, and deletion for local files. The current router has no dedicated Image, Video, or Audio studio routes; media model selection is part of Agent settings.

## 6. Desktop, settings, and extensibility surfaces

### Settings navigation

See [Settings UI](ui/SETTINGS.md) for the canonical navigation, persistence, and page behavior.

- `/settings` and the application Settings entry points open Settings directly.
- The sidebar groups General (including Providers, Library, and Workspace), Assistant, Brain, and Extensions destinations. Agent links and route search expose deeper resource pages.
- **Storage** selects a configured storage provider, folders, schedules, backup, and restore.
  Provider credentials are configured under **Providers → Storage**.
- Deep pages use breadcrumbs.
- `Cmd/Ctrl+F` opens a route and setting search palette, except with the keyboard in the browser pane.
- Unknown routes show a 404 recovery view; route failures show retry, restart, or Home actions.
- Page transitions respect the operating system's reduced-motion preference.
- **Providers → Search** stores Brave or Tavily credentials, while Assistant selects the active
  configured engine used by the agent's web search tool. It is not a separate local-search feature.

### Apps

Apps are standalone mini-app windows discovered from installed app folders or registered external
development folders. Settings supports import, Debug registration, refresh, Details, Open, and
Delete. Cards themselves are not navigation links. Window details configure launch behavior.
There are no bundled app source folders in this checkout. The built-in Workspace is a main-window route, not an installed app. See [Apps](APPS.md) for import, Workspace, and data/removal behavior.

### Storage sync

- **Storage** backs up selected local folders using the selected storage provider. Restore requires
  confirmation and replaces matching files while retaining unrelated local files.
- Account authentication is separate from provider-backed folder backup. The current checkout
  does not implement encrypted provider-key synchronization. See [Cloud architecture](CLOUD.md) for their current boundaries.
- Knowledge supports local SQLite and an optional configured remote mirror, with separate embedding and remote-storage consent. Queries use the local index and its embedding model. Scheduled refreshes run in the background while Kucedr is open, with cancellation, run status and file-by-file progress. Indexing reads text, Markdown, HTML, PDF (in a worker thread), Word, Excel, PowerPoint and OpenDocument files, ignores hidden folders and `node_modules`, and skips instead of failing on unsupported, oversized, unreadable, empty or credential-like files and links; Settings → Knowledge lists the skipped files with the reason. A reindex reads only files whose size or modification time changed and writes only what changed. Every run that can use `knowledge` gets it from the start, plus a short card in the run context naming the folders, file count and formats. The tool searches by meaning and by exact words together (SQLite FTS5 and vectors, merged by rank), takes up to three phrasings in one embedding request, and can return the passages around a hit; the vector scan runs in a worker thread.

### Application preferences

- View application name and version.
- Enable or disable the tray/menu-bar icon.
- Keep the computer and display active while Kucedr is running.
- Open the application-data folder.
- Select English or Italian.
- Select light, dark, or system theme; system mode follows OS theme changes.

### Media permissions and tests

- Settings › Permissions, and the last step of the start page, list what the operating system lets the user decide, each with its reason and a button that asks. The list asks for nothing before a click, and everything is optional.
  - macOS: Microphone, Camera, Notifications, Local Network (from macOS 15 on), and Screen Recording, which takes effect after Kucedr is reopened. macOS asks for an entry that was skipped when Kucedr first needs it, except Notifications: in a new installation on a Mac they stay off until they are allowed there or turned on in Settings › General, and only that asks. macOS also asks by itself, with Kucedr's reason, when Kucedr or a program started in it first opens a protected folder, controls another app, uses Bluetooth, or opens the photo or music library. Settings › Permissions leads to Files and Folders in System Settings too.
  - Windows: Microphone and Camera, as set in its privacy settings, and the setup of the command sandbox, which an administrator approves once. Windows itself does not ask for the microphone or the camera, so a recording that its settings block fails with a message that says so.
  - Linux: whether the command sandbox can start, and what to do when it cannot.
- Recording, dictating and voice conversations ask for what they need when they start, and say how to allow it when the system blocks it. The browser pane does the same for a website you allowed to use the camera or the microphone.
- Settings › General has a page for the microphone, the camera, and the screen, each with a test.
- Microphone can be recorded and played back.
- Camera and screen capture show a live preview, can record, stop, retry, and play the result. Screen recordings include the selected microphone when access is granted, and remain usable as video-only if it is unavailable.
- Display capture selects one display or window per recording. macOS 15+ uses Electron's native system picker when available; other platforms use a native Kucedr source chooser when Electron returns multiple sources. Linux PipeWire environments may expose only one portal-mediated source.
- Background recorder tools stream WebM chunks to a main-process-owned file with ordered writes, bounded in-flight buffering, no silent overwrite, and completion only after the file is closed. Screen recordings include microphone audio when available; system-audio loopback is not enabled.

### Screen recording troubleshooting

- macOS 10.15+ requires Screen Recording permission. In a packaged build, enable Kucedr under System Settings → Privacy & Security → Screen Recording, then fully quit and relaunch Kucedr. Development runs are permissioned as the development app/host and should not be treated as packaged-app validation.
- Windows uses Electron desktop capture and supports one selected display or window per recording. System-audio loopback is not enabled by the screen recorder.
- Linux X11 relies on Electron desktop source enumeration. Linux Wayland relies on the desktop's PipeWire/portal capture support; unrestricted display enumeration and silent source selection are not assumed. If the portal or PipeWire service is unavailable, capture fails and the recording returns to an error state.
- Recorder output is WebM and the destination name must use `.webm`. Existing files are never overwritten. A single recording is limited to 256 MiB; capture stops with an error if disk writes cannot keep up or the limit is reached.

### Window, tray, and native menus

- The primary launcher is a transparent, frameless 440×600 window that closes to the tray.
- macOS uses vibrancy and native traffic-light controls; Windows and Linux use custom window controls.
- The tray toggles visibility and provides localized Show/Hide and Quit actions.
- Native menus include New Window, standard editing commands, the browser pane's commands, reload, window controls, English/Italian selection, developer console, and refresh. On Windows and Linux the Quit item uses Ctrl+Q.
- Quitting while bots or the assistant work asks whether to keep them running, hidden until they are done, to stop them, or to cancel. For the assistant that covers its replies, its scheduled tasks and the coding sessions continued in Activity. What bots do on a coding agent or in a terminal also survives a crash of the app; see [Agents daemon](TERMINAL.md#agents-daemon).
- The app can open additional launcher windows.
- Workspaces: the default workspace plus any folder the user picks, each with its own files, chats, Library, memory, knowledge, browser data, tasks and file rules. Each window shows one workspace; the switcher in the Home sidebar creates, switches, edits and opens a workspace in a new window. See [Multiple workspaces](WORKSPACES.md).

### Browser pane

- A browser beside the chat, shared by the user and the assistant. See [Browser](roadmap/BROWSER.md) for its import, passwords, history and restore, and [Browser routes](BROWSER_ROUTES.md) for private, Tor, proxy and VPN tabs.
- Tabs can be dragged, pinned, muted, duplicated, closed together and reopened. A new tab shows the most visited sites and bookmarks. Windows a page opens are tabs it can reach, except in Privacy Mode, Tor, proxy and VPN tabs.
- Pages have find, zoom, print, save as one MHTML file, full screen, developer tools and right-click menus. Settings → Shortcuts lists the keys.
- Several downloads run at once, each after the user agrees, and a sign-in window opens for sites that ask for a name and password. Settings → Browser chooses the search engine and clears cookies and site data.

### Terminal

- Shells in a drawer under the chat, opened with the Terminal button in the sidebar footer, the `/` menu or Ctrl+`, and the coding agents of bots in their own programs. Any bot can have such terminals beside its chats: the user starts one from the bot's chat list, or the bot opens one itself for a task, which then asks before it changes files or runs commands. Both split into panes, search their output and open the files and links printed in them. In zsh and bash each command shows how it ended, and its output can be copied or put in the chat's message. See [Terminal](TERMINAL.md#in-the-window).

## 7. Privacy, storage, and security

### Local data

Kucedr stores configuration and working data below Electron's application-data directory:

| Area        | Stored data                                                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| App         | Tray, keep-awake, language, and theme settings.                                                                                             |
| Providers   | Provider name, API key, and base URL.                                                                                                       |
| Agent       | Active model, policy, MCP definitions and OAuth state, skills, schedules, workspace Markdown, sessions, and media library. |
| Services    | Independent text, transcription, voice, image, video, and audio selections.                                                                 |
| Media       | Generated images, video, audio, recordings, browser screenshots, and browser PDFs in `~/.kucedr/library` by default.                         |
| Browser     | Per workspace: site data of direct tabs, open tabs, bookmarks, history, saved passwords, and form entries.                                  |
| Storage     | Local folder selections and cloud-backup schedule.                                                                                          |
| Diagnostics | Local rotating logs and crash dumps. Crash dumps are not uploaded by the current configuration.                                             |

Model, database, and search provider keys are encrypted with secure device storage in the local
provider settings file and are visible in Provider settings. MCP secrets use their local
stores and should still be protected as sensitive app data.

Prompts, attachments, tool inputs, and generated content may be sent to configured model providers,
MCP servers, websites, browser targets, or Kucedr account cloud services as
required by the requested operation. Only folders selected in Storage are included in folder
backups.

### Electron hardening

- Renderer windows use Electron sandboxing, context isolation, disabled Node integration, web security, and insecure-content blocking.
- Production navigation is restricted to local `file://` content.
- Renderer capabilities are exposed through typed preload APIs rather than direct Node access.
- App views use an isolated Electron session; their local-resource protocol is limited to the agent workspace, clipboard reads are denied, and media/display capture is reserved for app windows.
- Renderer agent requests are always mapped to the `default` run type; renderers cannot request privileged background execution.
- Media permission requests are limited to trusted app windows and renderer origins.
- Native media context menus validate that files are inside the agent or media data roots.

Known boundaries:

- Provider secrets can be read by trusted renderer code through the provider preload API.
- Some MCP behaviors (see [MCP servers](#mcp-servers)) run outside the centralized tool-policy system.
- Trusted background callers bypass only Kucedr's stored tool policy. Capability allowlists, sandboxing, OS controls, and tool-internal authorization remain in force.
- Kucedr does not claim formal certification for regulated data.

## 8. Platform and packaging

- Windows: NSIS installer (not code-signed yet; `forceCodeSigning: false`) and no-install portable executable for x64; the installer supports a selectable directory and desktop shortcut, while both retain per-user app data.
- macOS: PKG and DMG targets for x64 and arm64 and dark-mode support. The builds are not signed yet; once they are, the hardened runtime applies, with entitlements for the microphone, the camera, and automation of other apps.
- Linux: no-install AppImage and tar archive for x64, plus DEB packaging with declared system dependencies. The DEB also brings the AppArmor profile without which Ubuntu 24.04 and later do not let the command sandbox start, so the agent runs commands there only when Kucedr was installed from it.
- English and Italian translation catalogs and a locale selector are present, but localization is partial: major first-run and Home copy, including suggestions and the editor placeholder, remains hardcoded in English. The Windows installer additionally declares Italian, English, Spanish, French, and German installer languages.

## Source map

The main implementation areas behind this reference are:

- [Chat and renderer UI](../src/renderer/src/pages/home/)
- [Settings pages](../src/renderer/src/pages/settings/)
- [Agent runtime and tools](../src/main/agent/)
- [Apps](../src/main/apps/)
- [Storage sync](../src/renderer/src/pages/settings/pages/storage/)
- [Account and cloud architecture](CLOUD.md)
- [Provider catalog declarations](../resources/plugins/)
- [Provider catalog loader](../src/main/models.ts)
- [Speech-to-text adapters](../src/main/models/adapters/stt/)
- [Text-to-speech adapters](../src/main/models/adapters/tts/)
- [Image adapters](../src/main/models/adapters/tti/)
- [Video adapters](../src/main/models/adapters/ttv/)
- [Audio adapters](../src/main/models/adapters/tta/)
- [Desktop application services](../src/main/)
- [Security policy](../SECURITY.md)

Feature claims in this document intentionally exclude unmounted demo components, legacy translation
strings without a current route, the disabled tray "Apps" placeholder, inactive browser-style
navigation controls, the `documentReader` service identifier (a reserved name with no Settings
surface or backend consumer), and package manifest entries that do not have a corresponding current
implementation.
