# Kucedr Feature Reference

Kucedr is a cross-platform Electron desktop assistant that turns chat requests into model responses, tool calls, local file and process work, web research, generated media, background tasks, and replies to a linked chat app.

This document describes the feature set present in the current source tree, grouped from most to least central to the product, and orders items within each group the same way. It distinguishes working behavior from surfaces that are only partially wired so that a visible setting or catalog entry is not mistaken for an end-to-end capability.

## Contents

- [Product overview](#product-overview)
- [1. Core conversation experience](#1-core-conversation-experience)
- [2. Agent runtime and automation](#2-agent-runtime-and-automation)
- [3. Providers and model catalogs](#3-providers-and-model-catalogs)
- [4. Media generation](#4-media-generation)
- [5. Desktop, settings, and extensibility surfaces](#5-desktop-settings-and-extensibility-surfaces)
- [6. Privacy, storage, and security](#6-privacy-storage-and-security)
- [7. Platform and packaging](#7-platform-and-packaging)
- [Source map](#source-map)

## Product overview

Kucedr provides:

- Persistent, streaming conversations with multiple local chat sessions.
- An agent loop that can use files, patches, commands, long-running processes, the web, a browser, skills, MCP tools, media generation, schedules, and one-level subagents, with relevant memory supplied automatically to chat and voice.
- Bots with their own instructions, tools, memory and background tasks. Each chat of a bot answers through the bot's model, or through a coding agent named when the chat starts.
- Image and PDF attachments for multimodal requests, live or recorded dictation, realtime voice, and text-to-speech playback.
- Independent provider and model selection for chat, transcription, speech, image, video, audio, memory, compaction, and scheduled work.
- Plugins that add model providers, search services, MCP servers, skills, apps, scripts, themes, and channels.
- Persistent schedules, and backup of local folders to S3-compatible storage.
- Workspaces, a built-in Workspace page for browsing files and editing Markdown, a Library for generated and imported files, a browser pane, and a terminal.
- Local configuration, conversation history, memory, generated-media storage, and operational logs, with usage and privacy controls.
- Windows, macOS, and Linux packaging; English and Italian localization; light, dark, and system themes.

## 1. Core conversation experience

The chat surface is the primary way users interact with Kucedr, so its setup, input, and rendering behavior are documented first.

See [Home UI](ui/HOME.md) for the layout, session, composer, message, tool, and voice behavior
contract.

### First-run setup

The first launch opens a setup window: a welcome screen, then **Account**, **Plugins**, **Model**, **Chat** and
**Permissions**. Account sign-in is optional and can be skipped. When a chat provider and model are already set up, Kucedr
opens Home instead.

Plugins needs at least one enabled plugin that adds a chat model provider. Model needs a saved API key for a chat model
provider or a running local model. Chat selects the chat model; coding agents for bots are optional there and start only when
**Check** is pressed. Permissions lists what the operating system lets the user decide, all of it optional. Every other model
is chosen later in Settings.

See [Start Page Flow](ui/START.md) for routing, authentication branches, navigation behavior,
validation, persistence, and completion rules. The same keys and selections can be changed later in Settings.

Provider API keys are sealed with the OS keychain in Kucedr's local application data and stay in the main process; Settings shows only whether a key is saved and its last four characters. Requests and credentials are still sent to the configured provider as required for authentication and inference.

### Chat input

- The multiline TipTap prompt editor supports Markdown-oriented editing and keyboard submission.
- `Enter` sends when appropriate; modified Enter and structural contexts such as lists or code blocks retain their editor behavior.
- `Cmd/Ctrl+/` focuses the prompt editor.
- The send button becomes a stop button while a response is running. Stopping aborts the active run and rejects pending tool-approval requests.
- A message sent while a response is running is queued as a follow-up and delivered between the steps of the run. A queued message can be removed.
- An empty chat shows a time-of-day greeting with buttons for Settings, a new bot, and plugins.
- A message is sent as it was typed, without the escape characters the editor adds for Markdown.
- The composer says **Ask anything** in an empty chat, **Reply** in an existing one, and **Send follow-up** while a response is running. Dictation keeps the input geometry fixed and changes its footer controls.
- Typing `@` lists the folders of the workspace and the bots.
- Unsent text is kept per chat, for the 20 latest chats and up to 30 days.

### Attachments

- Multiple files can be attached to one request: picked, dropped, pasted, or taken from the Library. The tray shows filenames, types, sizes, removal actions, image previews, and recorded-audio playback.
- An unsent message and its files are kept as a draft of their chat, unencrypted, and the draft goes when the user deletes the chat or its workspace. An anonymous chat's draft is held in memory only. Sending captures them for the agent request and clears the tray. If the run fails before it starts, for example because no model is chosen, they come back to the message field and are not kept in the chat.
- Submitted attachments render with the user message and are restored from conversation history.
- Files need a chat model whose manifest declares images or PDFs. Such a model takes those and text files; with any other model the composer takes no files.
- Files are checked against the selected model's attachment rules when added and before sending: a type the model cannot read, or a file over the manifest's count or size limits, is refused with a message. Files with no size limit in the manifest, including text files, are limited to 5 MB.

### Slash commands

Typing `/` opens a menu of bots, skills, task commands, apps, the browser and the terminal, some settings pages, themes, and
file upload. Choosing a skill writes `/skill <id>`, or `/skill off <id>` for a skill that is loaded. `/task_list`,
`/create_task`, and `/delete_task` are expanded into agent instructions before the message is sent. In a chat that a coding
agent answers, the menu lists that agent's commands and `/clear` in place of skills and task commands.

### Voice input and playback

- With a streaming speech-to-text model, Kucedr captures mono PCM audio and writes partial and final transcripts live.
- With a batch-only model, Kucedr records audio locally, submits it when recording stops, and writes the returned transcript.
- Dictation includes microphone permission checks, elapsed time, a waveform, mute, confirm, cancel, and
  error states. It confirms by itself after 2.5 seconds of silence and cancels after 10 seconds in which nothing was said.
- `Cmd/Ctrl+Shift+D` starts and confirms dictation, and Escape cancels it.
- Assistant responses can be read aloud through the configured text-to-speech model, up to 4,096 characters. It gets the
  text with the values hidden from the model left out; the voice says "email 1" or "secret 1" there.
- With a realtime voice model configured, the voice button starts a full-duplex conversation in the chat, with microphone
  capture, assistant audio playback, transcript messages, interruption, tool activity, and permissions.
  **Continue as text** ends the voice and goes on in writing.

### Response rendering

- Assistant output streams into the current response.
- GitHub-flavored Markdown, headings, lists, tables, blockquotes, line breaks, inline code, and syntax-highlighted code blocks are rendered.
- Web links in chats, documents and Activity open in the app's browser, except in the bots window. Mail links and other addresses open outside the application.
- Websites that a reply of the main agent links to are also shown under it as a row of cards that scrolls sideways, with picture, title and description; a click opens the site in the app's browser. A page that a web search found or the agent already read is previewed itself; any other link shows the picture of its site's home page. In a sealed case previews load only after a click on Load previews.
- Assistant messages can be copied, read aloud, replied to, regenerated, and rated, and show their timing, tokens, and cost. User messages can be copied and edited.
- Tool calls are shown in a single activity section per response. While the response runs, its header shows the live status (Thinking…, Reading file…) and its steps; afterwards it is closed, and opening it shows each call's state, input, output, and duration.
- The files, media, and links that a chat names are listed in a sidebar at its right, which the title bar shows and hides; in a chat with a bot they show when the pointer is at the right side. A workspace file opens from there in the document editor beside the chat. Link previews there, and images from other sites, load only after a click.
- Generated images, video, and audio appear inline. Local media can be played without leaving the conversation.
- Image context menus can open the file, open its location, copy the image, copy its path, or save a copy. Video and audio menus can do the same except copy the content.
- User messages include their submitted attachments, including after transcript restoration.

### Sessions and conversation history

- The Home sidebar starts a new UUID-backed conversation or switches to an existing one. A chat's context menu supports rename, confirmed clear, confirmed compact, open location, export to Markdown, HTML, or PDF, pin, archive, moving to a category or workspace, and deletion with a few seconds to undo.
- Sessions are titled from the first user message, shortened to 60 characters, until they are renamed.
- Switching sessions restores the stored transcript.
- Stored transcripts remain complete. What a model call receives is fitted to the model's context window, see [Agent runtime](#agent-runtime).
- An anonymous chat has no memory or profile and is deleted at the next start. In a workspace other than Personal it stays until the user deletes it.
- **Settings › Chat** includes a history page with title and creation date, archived chats, opening the folder, and confirmation-backed deletion of one chat or all. Voice and Background tasks have history pages of their own.
- Session storage is separated into `main`, `task`, `subagent`, and `voice` categories.
- Each stored session can contain `messages.json`, append-only `run.jsonl`, and the latest system prompt in `SYSTEM.md`.

## 2. Agent runtime and automation

This group covers what makes Kucedr an agent rather than a chat window: the tool-calling loop, its permission model, and the automation surfaces (skills, MCP, schedules, bots, channels) built on top of it.

### Agent runtime

Kucedr uses an iterative tool-calling loop:

1. Build a system prompt from the base assistant contract, rules, workspace metadata, a listing of the workspace's root folder, tool descriptions, and any loaded skill. Main chats also get the editable profile and memory. Keys and other hidden values are replaced with placeholders such as `[SECRET_1]`.
2. Stream a model turn and collect text, reasoning continuity where supported, and tool calls.
3. Run requested tools, stream their activity into the conversation, and append results to the transcript.
4. Continue until the model returns no tool calls, the request is cancelled, an error occurs, or 100 model turns are used; the model is then asked for a final answer without tools.

A run is also limited to 100 tool calls, 2,000,000 bytes of tool output, and 3 paid tool calls other than images. It stops after 11 minutes without progress; waiting for an approval or an answer does not count, and a run on a coding agent has no such limit. **Settings › Chat** can limit the turns and tokens of a run, with a warning at 80% and a question whether to go on at the limit.

Three runs on a model and three more on a coding agent work at once, one per chat, and chats start before voice, tasks, and subagents. A run that waits for the user's approval or answer takes no place meanwhile. Bots have a limit of their own: eight answer at once through a model and eight more on a coding agent, and a bot in a terminal is not counted. The main agent and the bots each send at most nine model calls to the same provider at a time.

The output limit of a model turn is the one set for the model, else the default of its manifest, else the maximum declared there, up to a quarter of its context window. For a model with none of these no limit is sent, so the provider's own applies; only the Anthropic Messages API, which needs one, gets 8,192 tokens. A temporary provider failure before any visible output is retried up to twice.

Input is fitted to the model's context window, which counts as 128,000 tokens when it is unknown and never more than 1,000,000. Old tool results are replaced by a note first, then the oldest turns are left out. A main chat is also compacted automatically, at 80% of the input limit or 200,000 tokens: the model then sees a summary in place of the earlier messages, while the stored transcript stays.

Home sends each prompt at the reasoning effort the user saved for the model, or at `medium` when none is saved. A model whose manifest marks its effort as `strict` gets none then. The prompt's text does not change it. The main-process IPC normalizer carries effort, context mode, and tool allow/deny lists into the run. The model adapter receives effort, context mode changes the supplied context, and tool lists filter available tools.

### Built-in tools

| Area       | Tools and behavior                                                                                                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Files      | `read` returns up to 2,000 lines or 50 KB of a UTF-8 file per call. A file over 2 MiB needs an offset or a limit. `write` creates or overwrites a file. `edit` replaces one or more exact, unique passages and can undo or redo the last change. `patch` adds, deletes, moves, and updates several files after checking them all. |
| Commands   | `bash` runs a shell command in the command sandbox with working directory, environment, timeout (up to 24 hours), background running, and an optional PTY (not on Windows). It returns the last 2,000 lines or 50 KB. `elevated: true` runs the command on the host after approval. |
| Processes  | `process` lists, polls, reads the log of, types into, sends keys to, and kills background commands. Each chat keeps the last 20 finished ones.                                                                       |
| Web search | `search_web` returns 1–20 results, 5 by default, from a search service of an installed plugin. It is there when a service has its key saved in **Settings › Services**, or needs none.                                         |
| Web fetch  | `fetch_web_page` reads a public page as text or JSON, with up to three redirects, 30 seconds, and 1,000,000 bytes. It returns 20,000 characters by default. Private, loopback, and link-local targets are refused at every redirect. |
| Browser    | `use_web_browser` drives the browser pane beside the chat: manage tabs; navigate; take DOM/text snapshots, screenshots, PDFs, or page archives; read console output; click, type, press, hover, drag, select, fill, scroll, wait, or evaluate; and sign in with a saved password after approval. Background runs use a headless browser of their own with a temporary profile. |
| Media      | `media` creates one to three images, a video, or a sound, saved in the Library by default.                                                                                                                          |
| App        | `application` reads the app settings, runs plugin scripts, and records the microphone, camera, or screen, for a set time of up to 10 minutes or until stopped. Starting a recording asks.                                                            |
| Knowledge  | `knowledge` searches the indexed documents. It is there when Knowledge is on and its consents are given.                                                                                                             |
| Skills     | `skill` lists skills and loads or unloads one for the chat. See [Skills](#skills).                                                                                                                                  |
| MCP        | Server tools appear as `mcp__<server>__<tool>`. See [MCP servers](#mcp-servers).                                                                                                                                     |
| Schedules  | `task` lists, creates, updates, deletes, and runs background tasks. See [Background tasks](#background-tasks) for the limits.                                                                                        |
| Memory     | `memory` searches, saves, and forgets facts in main chats. `profile` reads and writes the identity, soul, and user profiles, and ends the first-chat setup.                                                         |
| Questions  | `ask` puts up to three questions, each with two or three options, to the user.                                                                                                                                      |
| Subagents  | `subagent` runs one to nine independent tasks with a fresh conversation. A single one gets the parent's tools without the ones that spawn agents or ask the user; two or more run at once with read-only tools.     |
| Bots       | `bot` lists, creates, changes, runs, and messages bots. See [Bots](#bots).                                                                                                                                          |
| Board      | `board_post` writes a note on the white board of the workspace, mentioning bots in its text with `@` and their name, and `board_read` reads the notes. The board is not a message to a bot.                         |
| Channels   | `channels` lists the channels, shows the state of one, and sends a message to a linked person or a place the channel can post in. See [Channels](CHANNELS.md).                                                      |
| Extensions | `plugin_tool` lists, installs, updates, and removes plugins. `workspace` lists workspaces, and in a channel chat switches between them.                                                                              |

A run starts with the file, command, web, subagent, skill, and question tools. The others are found by description or by name with `tool_search` and stay loaded for the rest of the chat.

Agent runs have one explicit runtime type:

- `default` resolves every tool call against the live global permission policy. Approval is interactive only when the run has both an originating window and an event callback; otherwise `ask` denies immediately.
- `background` is available only to trusted main-process callers. It resolves the same stored policy without interactive approval, so an **Ask** decision is denied. An omitted tool allowlist exposes every tool that is on for tasks, a non-empty allowlist narrows it, and an explicit empty allowlist exposes no tools.

Two kinds of chats without an approval window differ: a channel chat runs the calls that would ask, and a bot's own background work runs a tool that is only set to **Ask**, unless the call itself needs approval.

All of them still enforce capability filtering, input validation, cancellation, timeouts, resource locks, execution budgets, sandboxing, OS permissions, and authorization implemented inside a tool. Subagents inherit the parent run type and filtered tool IDs, but cannot spawn nested subagents.

### Permissions and execution control

The Permissions screen provides persistent controls for sensitive tools:

- The policy has three buckets: `read`, `write`, and `exec`.
- Each bucket contains only `allow` and `deny` rule arrays. There is no persisted `ask` property.
- All entries are absolute or home-relative path globs. Exec allow entries identify directories where sandboxed commands may write files.
- The default policy trusts only the agent workspace, recursively, for reads, writes, and sandboxed commands. Unmatched sensitive operations resolve to an interactive **Ask** decision.
- Library is not a trusted location. Media, recorder, and browser screenshot or PDF tools still save there when no directory is given, because that is their own output folder; a block rule on Library stops them. Other tools need a location rule to change files in Library.
- Other tools use their capability policy; sensor access and external effects retain separate approval requirements.
- Chat, voice, and tasks each have their own **Allow**, **Ask**, or **Deny** per tool, which can end after a time or hold for one workspace. Tasks can use only the tools that work without the user. A bot has its own list of tools and of those that ask.
- An interactive permission card offers **Deny** and, where they apply, **Allow once**, **Allow for 1 hour** (a tool that is only set to ask, in this workspace), **Trust this location**, or **Allow always** (an MCP tool, new sites for commands, or changed plugin capabilities). It expires after two minutes.
- The card shows the whole input of the call: a command with the environment variables it sets, the path of a file to read, write or edit, and every field of any other tool.
- Trusting a location stores a recursive containing-folder glob for the requesting capability.
- Reading a credential file, such as an `.env` file, a key file, or a package or cloud sign-in, asks every time and cannot be allowed for good.
- Protected locations are always refused: SSH, cloud, and password folders, keychains, browser profiles, other workspaces, sealed cases, and Kucedr's own stores. An MCP tool that is given a full path in one of them, or in a location blocked for reading, is refused too; so is one that changes or sends things, for a location blocked for writing.
- A workspace with its own folder can exclude folders inside it, in the dialog that creates it or later in Settings > Workspaces. Files and the `@` list do not show them, the system prompt names them and leaves them out of the root listing, a task that proposes changes does not copy them, a change inside them starts no task, and a bot cannot have its folder there. For Kucedr's agents and for sandboxed commands they are blocked like a blocked location, also with full access, and they survive a reset of the locations. A command that runs outside the sandbox (`elevated`), which the user has to allow, is not held by them. They are kept in `workspaces.json` relative to the workspace folder. Backup and knowledge sources keep their own choice of folders. On Windows each excluded folder is a closed place inside an opened folder, with the cost at the first command described below; this was not tried on Windows. When Files renames or moves a folder above an excluded one or above a blocked location, the rule goes along, for everything that starts afterwards; after a rename outside Kucedr the folder has to be excluded or blocked again. Files does not delete a folder that holds an excluded one, nor move or copy it to another workspace, nor replace it there; an exported ZIP still contains it. What git has committed from an excluded folder stays readable in the repository's `.git` folder. On macOS a sandboxed command cannot rename a folder above a closed one. On Linux it can when the closed folder lies two or more levels down, and on Windows it probably can too (read in the code, not tried); the closed folder is then open to the agents under its new path until it is excluded or blocked again. Bots on a coding agent: see [Permissions across agents](PERMISSIONS_AGENTS.md).
- The branch button under the prompt switches the chat's folder to another branch, or creates one, for every chat that works there. It is refused while a chat, task or bot's terminal works in that checkout, when git would overwrite uncommitted changes, and in a repository with filters of its own (such as git-crypt), which the app does not run; the last holds for new worktrees too. The repository's hooks do not run.
- The same popover adds files, commits, fetches, pulls and pushes. A push is never forced and goes to the branch's own name, which the branch follows afterwards. A pull fetches and only fast-forwards; it is refused while something works in the checkout and when both sides have new commits. All three use the user's own git sign-in over HTTPS or SSH, and are not there in a workspace that stays offline. The repository's hooks do not run, so checks before a commit or a push are skipped. Refused, to be done in a terminal: adding and pulling in a repository with filters of its own, committing, fetching, pulling and pushing where the repository's settings name a program (such as `core.sshCommand` or `gpg.program`), and pushing with Git LFS, which uploads from a hook.
- A chat can work in a git worktree of its own, opened from the branch button under the prompt. The worktree takes the place of the chat's folder and is kept in the chat's `info.json`; a new one is made in `<repository>-worktrees`, next to the main checkout. It keeps to the rules of a bot's folder, and a repository with a folder the workspace excludes gets none. Sandboxed commands of such a chat may also write the git folder the worktree shares with its repository, so they can commit; its hooks and settings stay closed, and so do the files of the main checkout. Deleting the chat leaves the worktree and its branch. The app itself runs git there with the repository's own hooks, filters and file monitor off.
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
- A sandboxed command cannot create or change a settings folder or file inside the workspace or below a trusted or approved folder: `.git/hooks`, `.git/config`, `.git/config.worktree`, `.git/commondir`, `.claude`, `.codex`, `.pi`, `.opencode`, `opencode.json`, `opencode.jsonc`, `.cline`, `.clinerules`, `.vscode`, `.idea`, `.mcp.json`, `.gitconfig`, `.gitmodules`, `.ripgreprc` and the shell start files (`sandbox/configs.ts`; on macOS at any depth, on Linux and Windows the ones that already exist directly in the folder). Directly in the folder, a command on macOS cannot create, rename or replace `.git` itself either, and a `.git` that is a file (a linked worktree or a submodule) is closed on every system. Repositories further down are not covered by this, and on Linux and Windows a whole `.git` folder can still be replaced. The write and edit tools ask before changing one, and `elevated: true` runs the command on the host. So `git init`, `git clone` and `git remote add` in the workspace need `elevated: true`. On macOS the sandbox runtime also closes its own list (`.vscode`, `.idea`, `.git/hooks`, `.git/config`, `.claude/commands`, `.claude/agents`, `.mcp.json`, `.gitconfig`, `.gitmodules`, `.ripgreprc` and the shell start files) below the app's working directory. For an app started from Finder that is the disk root, so there these names are closed everywhere; under `npm run dev` it is the checkout.
- The full output of a command that prints more than 2,000 lines or 50 KB is kept, unencrypted, in `~/.kucedr/sandbox` so that later commands can search it. It is removed when its chat is cleared or deleted. Everything commands leave in that folder is removed at the next start (`runs/outputs.ts`).
- A command that intentionally needs host execution must use `elevated: true`. Host execution always requires interactive approval and cannot be persisted as a trusted location.
- Windows does not support per-invocation filesystem overrides. An outside location must be trusted persistently before a Windows sandboxed command can write to it.
- On Windows a sandboxed command runs as the account `srt-sandbox`, which the setup creates. In the user's home folder that account can open only the workspace, trusted locations, skill folders, MCP server folders and folders whose own rights let every user of the PC in, so a program installed for the user alone does not run there. When the home folder itself lets every user in, commands can open the places closed by default too, such as saved sign-ins. Elsewhere it can read and change what any user of the PC can, such as a folder on a second drive. In both cases a place that a rule blocks and the folder of another workspace are closed to it, except a folder or file inside that lets every user in by rights of its own: block that one too. A block counts for what exists when the command starts. A folder in the home folder that lets every user in stays closed to commands when its rule goes, until that folder itself is trusted; opening a folder around it is not enough.
- On Windows Kucedr can open or close a place only when the user may change its rights and the drive keeps rights, which exFAT does not. A trusted folder that Windows does not let it open, such as one in `C:\Program Files`, stays as open to commands as it is to any user of the PC. When a place that must be closed cannot be, no command runs, and the assistant gets the name of the place unless closing it took more than a minute. A settings folder or file directly in a trusted folder or the workspace, such as `.git/config`, is one of those places, so no command runs while a git project on an exFAT drive is trusted or is the workspace.
- On Windows, closing a place inside an opened folder or outside the home folder also writes an entry through the whole folder around it. With 100,000 files there that takes about 11 seconds for each closed place, at the first command after a start of the app, a change of the permissions, a switch of the workspace, or when another program replaced a trusted or blocked place or a settings file. The app stands still meanwhile, and commands fail when it takes more than a minute.
- On macOS and Linux, permission edits apply to newly wrapped commands without stopping already-running sandbox sessions. Windows sandbox policy changes require reinitialization and may stop active sandboxed commands; so does a trusted or blocked place, or a settings file such as `.git/config`, that another program replaced, as git does when it saves one.
- On Windows the opened folders belong to the whole sandbox, so commands of different folders cannot run at the same time. A command from a chat, bot or task with another folder does not end the running ones: it waits until they end or it is stopped itself, and after a minute it is refused with a message that a command of another chat or folder is still running and that the user can stop it. A dev server left in the background therefore holds back the commands of every other folder until it is stopped. Saving the permissions in Settings still ends every running sandboxed command at once.
- A command that reads or lists an outside directory, or reads a single outside file, must declare it in `readRoots`; an outside working directory counts as one. On Windows the shell's `type`, `copy`, `findstr` and `dir` look into the folder first, so a single trusted file is not enough for them; other programs can read it. Kucedr asks before spawning the command, and a read approval grants no write access. Undeclared outside reads and writes are blocked by the sandbox; retry with the directory in `readRoots` or `additionalRoots`.
- Commands in the sandbox never reach this computer, the local network, or cloud metadata addresses. When the app was started with a proxy of the user's own (`HTTP_PROXY`, `HTTPS_PROXY`), their connections go through it and it looks the names up again. With **Only allowed sites** in **Settings › Privacy**, a command in a chat asks before it reaches another site, and in a task it is refused.
- A tool call that would send a hidden key out of the computer is blocked.
- Background calls never bypass stored permissions. Because they cannot display an approval request, an **Ask** result is denied.
- Relative policy paths such as `Desktop/**` resolve from the user home directory.
- Permission rules are managed as trusted or blocked locations in Settings, scoped to read, write, and execute capabilities.
- **Allow once** authorizes one invocation; **Trust this location** saves a recursive grant for later runs, including overwrites, moves, deletes, undo, and redo. Approval and rejection outcomes are recorded in the session trace.
- MCP tools ask by default, whatever a server's `readOnlyHint` says. A server set to `never` does not ask, and Allow on a single tool wins over a server set to `always`.

### Skills

Skills are folders containing `SKILL.md`. Runtime discovery scans the managed user directory at `~/.kucedr/skills` and the `skills` folders of installed plugins, skipping hidden folders. Folders of other agents, such as `~/.claude/skills` and `~/.codex/skills`, and folders the user adds can be linked: their skills are read in place once the link is on. The workspace is not scanned, so a file in the workspace cannot replace a skill.

The Skills settings area can:

- List and filter installed skills with name, description, version, and author.
- Add, switch on or off, and unlink linked folders.
- Inspect ID, version, content hash, compatibility, author, tools, folder path, skill-file path, resources, validation diagnostics, and a security review.
- Download a skill directory.
- Delete a skill after confirmation. Skills of a plugin or a linked folder cannot be deleted.

Validation requires frontmatter `name` and `description`. Names are lowercase alphanumeric/hyphen identifiers of 1–64 characters that match the folder name, descriptions are limited to 1,024 characters, and `SKILL.md` to 256 KB.

A skill is loaded by the user from the slash menu, or by the agent when a request matches it, and stays loaded for the chat until it is unloaded. A skill that would fill over a quarter of the model's context window is not loaded. The loader returns the skill directory and a resource inventory of up to 100 files; bundled scripts, references, and assets are read separately only when the loaded instructions require them. Skill `allowed-tools` is parsed and shown, but not enforced.

### MCP servers

Kucedr supports two MCP transport types:

| Transport   | Configuration                                                                                                                               |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Remote HTTP | Server ID, name, URL, optional bearer token, and optional OAuth client ID and client secret.                                                |
| Local stdio | Server ID, name, command, whitespace-split arguments, optional `KEY=value` environment variables, and an optional stored working directory. |

MCP settings provide:

- One unified list for remote services, configured commands, local packages, and the services that plugins offer. Installing a plugin turns its services on. One that still needs a setting, such as Microsoft's tenant ID, and anything placed by hand, a plugin folder or a local package, stays off until it is switched on.
- An enable/disable action in the server list, registry diagnostics, and test results on each server's detail page.
- A detail page with the server's configuration, saved as it changes, and an **Allow**, **Ask**, or **Deny** for each of its tools. A saved secret is never shown again, only its last four characters.
- OAuth authorization for HTTP servers without a bearer token, including reauthorization.
- Dynamic discovery of local server packages from `~/.kucedr/mcp/servers` and the `mcp` folders of installed plugins. Configuring a plugin's local server copies it to `~/.kucedr/mcp/servers`.
- A live connection test on each server's detail page that reports tool count and latency. The current Settings page has no control to remove a server, upload a local package, open its folder, or refresh the list.

No settings page adds a custom server. Servers come from plugins, from a folder in `~/.kucedr/mcp/servers`, or from an entry with `"type": "http"` of a `servers.json` file there. A command in that file cannot be switched on; give it a folder.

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

When an MCP server is authenticated or tested, Kucedr saves its complete tool catalog locally. At the start of a run, enabled servers without a saved catalog are listed first, each once per configuration; one that fails waits for a change in MCP settings or a **Test**, and the agent is told why it has no tools. MCP tools wait until `tool_search` loads them, on every model, and stay loaded for the rest of the chat. The instructions a server gives are saved with its catalog and shown to the agent. After a plugin install or a message added during a run, the servers are read again. Agent runs search these saved definitions without connecting to servers or calling `tools/list`; a selected tool connects to its server when executed. When a message names a remote server that needs a sign-in, the run asks to authorize it. Use **Test** in MCP settings to refresh a catalog after the server changes its tools.

Current limits:

- A stored `require_approval` field is enforced: it sets an MCP tool's default permission to allow or ask, and with `always` only an Allow on the tool itself skips the question. With `defer_loading` set to `false`, a server's tools are loaded from the start of every run; MCP Settings has no switch for it.
- The permission of a single MCP tool, set in MCP Settings or in the tool settings of an agent, comes before its server's `require_approval`.
- A run can load up to 64 MCP tools. Connecting and calling a tool each time out after 30 seconds, and a result is limited to 64 KB of text and three images.

### Background tasks

Kucedr persists schedule records with:

- A name, an optional description, and an agent prompt.
- A start: a cron expression, a change in a workspace folder, the start of the app, a webhook on this computer, a change of a web page, feed or JSON address, the end of a bot's work, the start or end of another task, or the computer waking, being unlocked, coming online, or switching to battery. Without one, the task runs only by hand.
- A provider and model, or a coding agent; and the folder, tools, skills, and MCP tools the task may use.
- Limits: tokens per run and cost per month. The form for a new task starts with 200,000 tokens and $5; a task the agent creates has only the limits the agent gives it, and a task on a coding agent has none.
- Whether it waits for the user's approval, created and updated timestamps, and its last 20 runs.

A cron task runs at most once every 5 minutes, and at most 3 tasks on a model and 3 on a coding agent run at once; a run that comes due meanwhile waits for a free place, except that a run by hand and a webhook are refused, and a watched page is looked at again at its next check. A folder task waits until the folder has been
quiet for 5 to 3,600 seconds, 30 by default. A webhook accepts a `POST` with a bearer token and a JSON or text body of up to
64 KB, at most 10 a minute. A task can also work through a queue of up to 100 items, with up to 5 retries for each.

The Background tasks settings screen selects the default task model and tools, and lists each task with its start and the spend of the
month. Its **Reports** page shows what each run reported. Task details offer **Run now** or **Stop**, **Edit**, the run history, and confirmed deletion. The Home sidebar lists the
tasks too; a task opens there with its settings, which save as they change, and the chats of its runs. A task can be set to
propose its file changes, which wait up to 14 days to be accepted or discarded.

Tasks run as background agents with only the tools ticked for them. Tasks saved before tool choices were recorded keep every
tool that is on for tasks. A task the agent creates waits for the user's approval, has only the tools, skills, and MCP tools the agent named for it, and reports to the chat it was
made in; when the agent changes the prompt, start, tools, skills, MCP tools, folder, model, limits or **Propose changes** of a task, the task waits again. Only the user can approve it, on the task's page and for the version shown there, and the agent cannot run a task that waits.

A failed run is shown on the task and raises a notification; a queue item is tried again first and counts only once it is set aside. A task has no switch and no pause: it goes on starting after failed runs, and **Activity** shows how many failed in a row. Commands that a task leaves running stop when its run ends. A run missed
while Kucedr was closed or the computer slept can be made up once, at the next start or after the computer wakes.

### Personalization, workspace, and memory

Kucedr keeps the assistant's profile in `~/.kucedr/system`, and one setup file in the default workspace, as Markdown files:

| File           | Purpose                                                         |
| -------------- | --------------------------------------------------------------- |
| `BOOTSTRAP.md` | One-time conversational setup instructions for a fresh profile. |
| `IDENTITY.md`  | Assistant identity and presentation.                            |
| `SOUL.md`      | Personality and behavioral guidance.                            |
| `USER.md`      | User profile and preferences.                                   |

Missing identity, soul, or user profiles are not created by a read or startup check. Every main chat turn, a channel's included, has the identity, soul and user profiles that have content at the start of its system prompt, so they are also in the chat's saved `SYSTEM.md`; tasks, subagents and anonymous chats get none. Realtime voice does not receive them, nor does any prompt get `BOOTSTRAP.md`, and a first chat is not held to profile setup; the `profile` tool still reads and writes the three profiles, and bots receive the soul and user profiles, except in a task from another user's bot, which gets the soul profile only.

The standalone memory module stores `settings.json`, consolidated `MEMORY.md`, and cumulative Markdown transcripts for main chat and realtime voice sessions under `~/.kucedr/memory`. Each `<session-id>.md` file includes its update date, the provider and model the chat last ran on, and readable `User:` and `Assistant:` sections. When a chat has had no new turn for two minutes, the module extracts durable memories from its new messages, applies explicit user corrections and forget requests, and conservatively removes obsolete or redundant records. Generation uses the model chosen in Memory Settings, or the chat's own model when none is chosen, with dedicated prompts and no tools. The model returns only the records to add and the record IDs to remove as JSON; the module validates that list, applies it to the current document and writes it atomically, so records the model does not name are kept. A record the model replaces with a newer statement is kept as retired, with the reason, and a dated plan or an old awaiting item expires the same way, unless you asked to remember it; retired records are listed in Memory Settings and never sent to a model, a removal with no replacement, or a deletion by you, deletes the record, with the retired ones of its section that it replaced or was merged from, and stops the record itself returning, and the Settings list flags records that state two values for the same thing. Failed or truncated output leaves the prior document and pending checkpoints intact, and the other chats are still learned. What was said while Automatic Memory was off is not learned when it is turned on. After an update, at most once in 24 hours and only with 10 or more new records, one more call per section to the same model merges duplicates and shortens long records. What it replaces is kept as retired, remembered records are left alone, a section that would lose over a third of its records is left as it was, and the document from before is kept as `MEMORY.before-tidy.md`, from which forgotten records are removed too. Turns that ran on a local model, or on a model that is unknown or no longer set up, are never sent to a hosted memory model, not even as context for a later turn; they are marked processed instead. Main chat in minimal or workspace mode receives at most 6,000 characters of records, each with the day it was saved: the profile first, then preferences, remembered records and the newest of the rest. They stand at the end of its system prompt with the time they were read, so they are also in the chat's saved `SYSTEM.md`; saved summaries are not included. A chat keeps that copy so replies stay cached, and takes a new one after 30 minutes without a model call, after compaction, a model change or a restart, or when a record in it was forgotten, edited or replaced; when other chats saved facts since, the chat is told and can look them up. Memory copies that older chats still carry in their messages are left out when the chat is read. Realtime voice receives bounded relevant memory automatically as untrusted reference context. Tasks and subagents receive no personal memory. Leftover temporary files in the memory folder are removed at start. Memory Settings configures enablement, model, model options, and memory type, and lists every record with its section, source chat, and date for editing or deletion. In main chats the `memory` tool saves or deletes facts at once on an explicit request and returns them, and searches the saved records and summaries. By default it asks before a change and searches without asking.

### Bots

A bot is an assistant with its own name, instructions, tools, skills, and memory. Bots have no type: a bot answers with its
model or a realtime voice model, and any one chat of it can run on a coding agent instead (Claude Code, Codex, Cline, OpenCode,
or Pi, set up in **Settings › Coding**), in a chat or in the agent's own program in a terminal. The main agent starts such a chat
when asked to ("start adam on this task with Cline"), a background task can name a coding agent, and the user picks one in the
model list of the chat. A plain message runs on the bot's model. The user chats with it from the Home sidebar, and the main agent and other bots can hand it
work. By default it works in the workspace; it can be given another folder.

A bot can have background tasks, each in a chat of its own. A task starts by hand, on a cron schedule, when a file in a
workspace folder changes, when a web page, feed or JSON address changes, when the app starts, on a webhook, when another bot ends its work, when another background task
of the same bot, of another bot or of the assistant starts or ends, or when the computer wakes, unlocks, comes online, or switches to battery. The last 20 runs of a bot are kept.

A bot cannot be paused as a whole, but its **Enabled** switch turns it off: what it works on stops, none of its tasks start, and it
takes no messages and no work until it is on again. A background task that starts by itself can be paused from its menu, and
**Run now** still goes ahead; one also pauses after three failed runs in a row, until a run started by hand works.
One terminal can be paused by itself, in its header or in the bot's list of chats, and goes on when
it is resumed or written in.

Bots, in their chats and their tasks, and the main agent write notes on the white board of the workspace. The board is shared and is
not a way to message a bot: nobody answers there. A note mentions bots in its text with `@` and their name, or nobody. Each bot
mentioned is shown the note once and decides whether to act on it; one whose own work led to the note is not started again. **Settings › Agent white board** lists the notes and deletes them, and so does **Agent white board**,
the first row under each workspace in the bots window.

**Settings › Bot network** can offer a bot to other users and use theirs. It is off by default and needs a Kucedr account. No bot can be found there yet: the public registry it reads did not exist on 2026-12-23.

### Channels

A channel plugin, such as Telegram, lets linked phones write to the assistant while Kucedr runs. The first channel of a chat app
talks to the assistant; each one added to it talks to one bot. The user gets a six-digit
code in **Settings › Channels** and sends `/link` with it within ten minutes. Only linked senders are
answered, in direct messages and in groups. `/new` starts a new chat, the assistant's in the Personal workspace, `/stop` ends the reply at work, and `/help` lists what can be written. See [Channels](CHANNELS.md).

## 3. Providers and model catalogs

See [Provider Reference](PROVIDERS.md) for the providers, exact service IDs, credential requirements, and the distinction
between catalog entries and executable adapters.

Model providers come from plugins. The built-in Kucedr plugin offers a few models to a signed-in Kucedr account; every other
provider is a plugin the user installs. An OpenAI-compatible server, such as a local one, can be added as a custom provider.
**Settings › Models** lists all models with their limits and list prices, which the user can replace with their own.

### Chat and research providers

A model's manifest names the protocol it speaks: `messages` for the Anthropic Messages API, `responses` for the OpenAI
Responses API, or `chat-completions` for OpenAI-compatible servers. A chat model with no supported protocol cannot run.

Realtime voice works with models whose manifest names a supported realtime protocol. Home connects these models to microphone
capture, assistant audio playback, transcripts, and tools in the current chat session. Voice uses realtime models only: it has
no image, video, or sound generation, and no knowledge search.

### Speech services

#### Speech-to-text

One speech-to-text model is selected for dictation, and a bot can have its own. Whether dictation is live or recorded depends
on the model. Adapters are chosen by the protocol in the model's manifest. The transcription API accepts optional language,
prompt, temperature, and sample-rate settings. Batch audio is capped at 64 MiB of encoded input, and realtime chunks are capped at 256 KiB.

#### Text-to-speech

One text-to-speech model is selected for reading responses and text in the Workspace editor aloud. Input text is required and
capped at 4,096 characters.

## 4. Media generation

Media can be generated by agent tools during a conversation. **Settings › Chat** keeps an image, a video, and an audio model, each chosen on its own. Models come from plugins, and an adapter is chosen by the protocol in the model's manifest; see [Provider Reference](PROVIDERS.md).

- Agent-created image, video, and audio files are saved in `~/.kucedr/library` by default and displayed automatically in chat. The user can request a different output directory.
- Camera, microphone, and screen recordings, browser screenshots, and browser PDFs use the same Library default and honor an explicitly requested directory.
- Library also accepts user-uploaded files and supports folders, previews, and file management.

### Library

**Library**, in the Home sidebar, provides Collections and List views, upload, collections, sorting, selection, preview, move, download, and deletion for local files. There are no dedicated Image, Video, or Audio studio pages.

## 5. Desktop, settings, and extensibility surfaces

### Settings navigation

See [Settings UI](ui/SETTINGS.md) for the canonical navigation, persistence, and page behavior.

- `/settings` and the application Settings entry points open Settings directly.
- The sidebar has an account group (Account, Usage, Privacy) and the groups App (General, Shortcuts, Workspaces), Agents (Chat, Voice, Editor, Coding, Background tasks, Agent white board), Brain (Memory, Knowledge, Cloud), Access (Permissions, Browser, Bot network, Channels), and Extensions (Plugins, Models, Skills, MCP Servers, Scripts, Services, Apps).
- The sidebar can be filtered, and deeper resource pages open from the group pages and the settings search.
- **Cloud** selects a storage connection, folders, a schedule, backup, and restore.
- Deep pages use breadcrumbs.
- `Cmd/Ctrl+F` opens a route and setting search palette, except with the keyboard in the browser pane.
- Unknown routes show a 404 recovery view; route failures show retry, restart, or Home actions.
- Page transitions respect the operating system's reduced-motion preference.
- **Services** stores the keys of the web search services that plugins offer. The first one that has its key, or needs none, is the default.

### Plugins

**Settings › Plugins** installs plugins from the catalogue, updates and removes them, and shows what each adds. When an update changes what the tools of a plugin's MCP servers can do, their next call asks again. See [Plugins](PLUGINS.md).

### Usage

**Settings › Usage** shows model costs of the workspace by month, provider, and chat, with input and output tokens, and exports
a monthly summary as CSV. Each figure says how it was obtained: reported by the provider, computed from list prices or the
user's own prices, estimated, or unknown. Coding agents are billed externally and marked so.

### Apps

Apps are standalone mini-app windows that come with plugins. The bootstrap plugin ships games and small tools such as a
calculator, a clock, notes, and habits. **Settings › Apps** lists the installed apps; a detail page opens an app, sets how its
window opens, and deletes it. The built-in Workspace is a main-window route, not an installed app. See [Apps](APPS.md).

### Cloud backup and knowledge

- **Cloud** backs up selected local folders, and every workspace folder when asked, to an S3-compatible bucket, by hand or on
  a schedule. With a backup passphrase the files are encrypted before upload; without one, files that Kucedr encrypted can be
  restored only on the same device. Restore requires confirmation and replaces matching files while retaining unrelated local
  files. Restored code folders stay off until the user accepts them. See [Backup](BACKUP.md).
- Account authentication is separate from folder backup, and provider keys are not synchronized. See [Cloud architecture](CLOUD.md) for their current boundaries.
- Knowledge supports local SQLite and an optional configured remote mirror, with separate embedding and remote-storage consent. Queries use the local index and its embedding model. Scheduled refreshes run in the background while Kucedr is open, with cancellation, run status and file-by-file progress. Indexing reads text, Markdown, HTML, PDF (in a worker thread), Word, Excel, PowerPoint and OpenDocument files, ignores hidden folders and `node_modules`, and skips instead of failing on unsupported, oversized, unreadable, empty or credential-like files and links; Settings → Knowledge lists the skipped files with the reason. A reindex reads only files whose size or modification time changed and writes only what changed. Every run that can use `knowledge` gets it from the start, plus a short card in the run context naming the folders, file count and formats. The tool searches by meaning and by exact words together (SQLite FTS5 and vectors, merged by rank), takes up to three phrasings in one embedding request, and can return the passages around a hit; the vector scan runs in a worker thread.

### Application preferences

- View application name, version, and license.
- Follow stable or beta releases, or turn update checks off. Kucedr checks at launch and every 4 hours, and downloads only when asked.
- Enable or disable the tray/menu-bar icon.
- Keep the computer and display active while Kucedr is running.
- Open the application-data folder and the data folder.
- Select English or Italian.
- Select light, dark, or system theme, or an appearance theme from a plugin; system mode follows OS theme changes.
- Set the font, chat text size, interface size, window size, chat width, chat outline, icon stroke, sound feedback, and sidebar translucency on macOS.
- Get a notification when a reply is ready, a chat needs the user, a task finishes, or a bot has something to tell. What a bot finishes in the background is listed in **Activity** instead. On macOS the Dock icon counts the chats with one.

### Media permissions and tests

- Settings › Permissions, and the last step of the start page, list what the operating system lets the user decide, each with its reason and a button that asks. The list asks for nothing before a click, and everything is optional.
  - macOS: Microphone, Camera, Notifications, Local Network (from macOS 15 on), and Screen Recording, which takes effect after Kucedr is reopened. macOS asks for an entry that was skipped when Kucedr first needs it, except Notifications: in a new installation on a Mac they stay off until they are allowed there or turned on in Settings › General, and only that asks. macOS also asks by itself, with Kucedr's reason, when Kucedr or a program started in it first opens a protected folder, controls another app, uses Bluetooth, or opens the photo or music library. Settings › Permissions leads to Files and Folders in System Settings too.
  - Windows: Microphone and Camera, as set in its privacy settings, and the setup of the command sandbox, which an administrator approves once. Windows itself does not ask for the microphone or the camera, so a recording that its settings block fails with a message that says so.
  - Linux: whether the command sandbox can start, and what to do when it cannot.
- Recording, dictating and voice conversations ask for what they need when they start, and say how to allow it when the system blocks it. The browser pane does the same for a website you allowed to use the camera or the microphone.
- Settings › General has a page for the microphone, the camera, and the screen, each with a test.
- Microphone can be recorded and played back.
- Camera and screen capture show a live preview, can record, stop, retry, and play the result. Screen recordings include the selected microphone when access is granted, and remain usable as video-only if it is unavailable.
- Display capture selects one display or window per recording. The packaged app on macOS 15+ uses the native system picker; otherwise Kucedr shows a list when Electron returns multiple sources. Linux PipeWire environments may expose only one portal-mediated source.
- Background recorder tools stream WebM chunks to a main-process-owned file with ordered writes, bounded in-flight buffering, no silent overwrite, and completion only after the file is closed. Screen recordings include microphone audio when available; system-audio loopback is not enabled.

### Screen recording troubleshooting

- macOS 10.15+ requires Screen Recording permission. In a packaged build, enable Kucedr under System Settings → Privacy & Security → Screen Recording, then fully quit and relaunch Kucedr. Development runs are permissioned as the development app/host and should not be treated as packaged-app validation.
- Windows uses Electron desktop capture and supports one selected display or window per recording. System-audio loopback is not enabled by the screen recorder.
- Linux X11 relies on Electron desktop source enumeration. Linux Wayland relies on the desktop's PipeWire/portal capture support; unrestricted display enumeration and silent source selection are not assumed. If the portal or PipeWire service is unavailable, capture fails and the recording returns to an error state.
- Recorder output is WebM and the destination name must use `.webm`. Existing files are never overwritten. A single recording is limited to 256 MiB; at the limit capture stops and what was recorded is kept, as it is when the capturing window is closed or reloaded. A recording without a duration that was started in a voice call is stopped and kept when the call ends. Capture stops with an error if disk writes cannot keep up.

### Window, tray, and native menus

- The main window is frameless and opens at 1200×800 or at its last size, at least 650×600. Closing it hides it to the tray.
- macOS uses vibrancy and native traffic-light controls; Windows and Linux use custom window controls.
- Clicking the tray icon shows or hides the window. Its menu opens the bots window, selects the microphone, and quits.
- Native menus include New Window, Lock Now, the workspaces, standard editing commands, reload and zoom, the browser pane's commands, and preferences such as theme, font, window size, and language. On Windows and Linux the Quit item uses Ctrl+Q.
- Quitting while bots or the assistant work asks whether to keep them running, hidden until they are done, to stop them, or to cancel. For the assistant that covers its replies, its background tasks and the coding sessions continued in Activity. What bots do on a coding agent or in a terminal also survives a crash of the app; see [Agents daemon](TERMINAL.md#agents-daemon).
- The app can open additional launcher windows.
- Workspaces: the default workspace plus any folder the user picks, each with its own files, chats, browser data, tasks and file rules. They share the Library, memory and knowledge, except a sealed case, which has its own. Each window shows one workspace; the switcher in the Home sidebar creates, switches, edits and opens a workspace in a new window. See [Multiple workspaces](WORKSPACES.md).
- The Workspace page edits Markdown, code and other text files. It shows images, audio, video, PDF, Word (`.docx`) and spreadsheet (`.xlsx`, `.xls`, `.csv`, `.tsv`) files without editing them.

### Browser pane

- A browser beside the chat, or in a window of its own, shared by the user and the assistant. See [Browser](roadmap/BROWSER.md) for its import, passwords, history and restore, and [Browser routes](BROWSER_ROUTES.md) for private, Tor, proxy and VPN tabs.
- Tabs can be dragged, pinned, muted, duplicated, closed together and reopened. A new tab shows the most visited sites and bookmarks. Windows a page opens are tabs it can reach, except in Tor, proxy and VPN tabs.
- Pages have find, zoom, print, save as one MHTML file, full screen, developer tools and right-click menus. Settings → Shortcuts lists the keys.
- Several downloads run at once, each after the user agrees, and a sign-in window opens for sites that ask for a name and password. Settings → Browser chooses the search engine, manages passwords, addresses, bookmarks and history, and clears cookies and site data.

### Terminal

- Shells in the place of the chat, opened from **Terminal sessions** in the Home sidebar, the `/` menu or Ctrl+`, and the coding agents of bots in their own programs. Any bot can have such terminals beside its chats: the user starts one from the bot's chat list, or the bot opens one itself for a task, and its program then changes files and runs commands without asking. Both split into panes, search their output and open the files and links printed in them. In zsh and bash each command shows how it ended, and its output can be copied or put in the chat's message. See [Terminal](TERMINAL.md#in-the-window).

## 6. Privacy, storage, and security

### Local data

Kucedr stores its data, app settings, and logs in `~/.kucedr`. Chromium state, such as the site data of browser tabs, and crash dumps are in Electron's application-data directory.

| Area        | Stored data                                                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| App         | Tray, keep-awake, language, theme, window, and update settings.                                                                             |
| Providers   | Provider name, API key, and base URL.                                                                                                       |
| Agent       | Active model, permissions, MCP definitions and OAuth state, skills, schedules, profiles, memory, bots, and chats. |
| Services    | Independent text, transcription, voice, image, video, and audio selections.                                                                 |
| Media       | Generated images, video, audio, recordings, browser screenshots, and browser PDFs in `~/.kucedr/library` by default.                         |
| Browser     | Per workspace: site data of direct tabs, open tabs, bookmarks, history, saved passwords, and form entries.                                  |
| Storage     | Storage connections, local folder selections, and the cloud-backup schedule.                                                                |
| Diagnostics | Local rotating logs and crash dumps. Crash dumps are not uploaded by the current configuration.                                             |

Provider keys and MCP secrets are encrypted with secure device storage. A window receives only whether a key is saved and its
last four characters. Chats, memory, attachments, the profile, and browser history, bookmarks, and tabs are encrypted too, unless
the user turns that off or the device has no secure storage. Other files, such as those of a workspace or the ones a coding agent
keeps for itself, are not. If the keychain entry is lost, the encrypted data cannot be recovered.

Prompts, attachments, tool inputs, and generated content may be sent to configured model providers, coding agents,
MCP servers, plugin services, websites, browser targets, or Kucedr account cloud services as
required by the requested operation. Only folders selected in Cloud are included in folder backups.

### Privacy controls

**Settings › Privacy** can:

- List the services that receive data, feature by feature.
- Lock the app when it opens, after a chosen idle time, and when the screen locks or the computer sleeps. The lock needs a passphrase of at least 4 characters; Touch ID or Windows Hello can stand in for typing it.
- Turn the encryption of data on this device on or off.
- Hide values from the model. Keys and passwords Kucedr recognises, and terms the user adds, are always replaced by placeholders; emails, phone numbers, IBANs, card numbers, tax codes, and VAT numbers can be too. Text in images, PDFs, and audio is still sent, and coding agents get prompts and files as they are.
- Ask model providers not to store or train on the data. Models with no such service then stop answering. The switch shows only when an installed model offers this choice.
- Limit the sites that commands can reach.

### Electron hardening

- Renderer windows use Electron sandboxing, context isolation, disabled Node integration, web security, and insecure-content blocking.
- Windows cannot navigate away from the app's own page or open new windows from a link.
- Renderer capabilities are exposed through typed preload APIs rather than direct Node access.
- App views use an isolated Electron session. They read only their own folder and media files of the Personal workspace, and get no clipboard reads, camera, microphone, or screen capture.
- Renderer agent requests are always mapped to the `default` run type; renderers cannot request privileged background execution.
- Microphone, camera, and screen capture are granted only to the main page of Kucedr's own windows. A website in the browser pane can get the camera and microphone when the user agrees, never the screen.
- Native media context menus validate that files are inside the workspace, the Library, or Kucedr's media folders.

Known boundaries:

- Without a backup passphrase, encrypted files in a backup can be read only with the keychain of the device that made it.
- Kucedr does not claim formal certification for regulated data.

## 7. Platform and packaging

- Windows: NSIS installer (not code-signed yet; `forceCodeSigning: false`) and no-install portable executable for x64; the installer is in English or Italian and supports a selectable directory and desktop shortcut, while both retain per-user app data.
- macOS: PKG, DMG, and ZIP targets for x64 and arm64 and dark-mode support. The builds are not signed yet; once they are, the hardened runtime applies, with entitlements for the microphone, the camera, and automation of other apps.
- Linux: no-install AppImage and tar archive for x64, plus DEB and RPM packages; both declare their system dependencies. The DEB also brings the AppArmor profile without which Ubuntu 24.04 and later do not let the command sandbox start, so the agent runs commands there only when Kucedr was installed from it.
- English and Italian translation catalogs and a locale selector are present. The screens take their texts from them, and so do the dialogs, the menus, the notifications and the errors that the main process writes for the user. What the operating system or a service answers, what is written for the agent, and the messages about a broken plugin package or a rejected internal request stay as they are.

## Source map

The main implementation areas behind this reference are:

- [Chat and renderer UI](../src/renderer/src/pages/home/)
- [Settings pages](../src/renderer/src/pages/settings/)
- [Agent runtime and tools](../src/main/agent/)
- [Apps](../src/main/apps/)
- [Cloud backup](../src/renderer/src/pages/settings/pages/cloud/)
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

Feature claims in this document intentionally exclude unmounted components, legacy translation strings without a current
route, and package manifest entries that do not have a corresponding current implementation.
