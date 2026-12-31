# Kucedr documentation

Kucedr brings conversations, creative work, coding, and connected services into a personal desktop
AI workspace. Start here for the application, its features, its extension points, and the development workflow.
For the product overview and download links, see the [project README](../README.md) and
[Kucedr website](https://www.kucedr.com/).
These guides describe the checked-in implementation; provider availability and operating-system permissions can affect what runs on a particular device.

## Use Kucedr

- [Application guide](APPLICATION.md): the whole app in one read, from first launch to troubleshooting.
- [Feature reference](FEATURES.md): every feature, with its limits and what is only partly wired.
- [Workspaces](WORKSPACES.md): a folder and a window for each workspace, what is kept apart, and sealed cases.
- [Bots](BOTS.md): assistants of your own with their instructions, tools, memory, chats and terminals.
- [Background tasks](TASKS.md): work that starts by itself, what starts it, and its limits.
- [Channels](CHANNELS.md): write to the assistant or a bot from a chat app, such as Telegram.
- [Browser](BROWSER.md): the browser pane, and how the assistant uses it. [Routes and shield](BROWSER_ROUTES.md) covers private, Tor, proxy and VPN tabs.
- [Coding agents](CODING.md): Claude Code, Codex, OpenCode, Pi and Cline as answer engines, and the git branch button.
- [Voice, media and Library](MEDIA.md): dictation, voice conversations, read aloud, generated media, recordings.
- [Memory](MEMORY.md) and [Knowledge](KNOWLEDGE.md): what the assistant remembers, and the folders it can search.
- [Permissions](PERMISSIONS.md): what the assistant may do without asking, trusted folders, and the sandbox.
- [Privacy and security](PRIVACY.md): app lock, encryption, hidden values, how long data is kept.
- [Account](CLOUD.md): the optional Kucedr account, its monthly tokens and credits.
- [Backup](BACKUP.md): folder backup to S3-compatible storage.
- [Provider reference](PROVIDERS.md): where providers come from and which model types exist.
- [MCP servers](MCP.md): connect outside tools. [Microsoft MCP setup](MICROSOFT.md) walks through an Entra app.
- [Apps guide](APPS.md): the app windows that come with plugins.
- [Use-case tests](use-cases/README.md): copyable scenarios and pass checks for a running app.

## Understand the interface

- [Start page](ui/START.md): first-run setup, from the optional account to the chat model.
- [Home](ui/HOME.md): chat, attachments, tool activity, sessions, and voice.
- [Workspace page](ui/WORKSPACE.md): the file tree, the Markdown editor, and the readers for each file type.
- [Settings](ui/SETTINGS.md): every settings page, its route, and how changes are saved.
- [Desktop](ui/DESKTOP.md): windows, navigation bar, Activity bell, command menu, menus, shortcuts, updates.

## Build and extend

- [Architecture](ARCHITECTURE.md): process boundaries, runtime flow, persistence, and source map.
- [Development](DEVELOPMENT.md): setup, checks, builds, CI, and deployment.
- [Contributing](../CONTRIBUTING.md): repository workflow and contribution rules.
- [Agent runtime](AGENT.md): a run from message to answer, limits, follow-ups, compaction, session files. [Prompt cache](PROMPT_CACHE.md) says what each provider is sent.
- [Tools](TOOLS.md): every tool of the assistant, how tools load, subagents, and the tools of bots.
- [Plugins](PLUGINS.md): how plugins load, install, and run. The [plugin guide](plugins/README.md) has a page for each part: manifest, apps, MCP servers, providers, scripts, skills, themes, and settings.
- [Plugin scripts](PLUGIN_SCRIPTS.md): scripts that draw in the chat, such as charts. [Script hooks](PLUGIN_SCRIPT_HOOKS.md) run around tool and model calls.
- [Skills](SKILLS.md): where skills come from, their front matter, and how they load. [Bootstrap skills](BOOTSTRAP_SKILLS.md) lists the ones that ship with the app.
- [Dynamic providers](DYNAMIC_PROVIDERS.md): the manifest fields and protocol ids behind every model provider.
- [Knowledge vector service](KNOWLEDGE_VECTOR.md): the plugin script that copies the knowledge index to a remote database.
- [Terminal](TERMINAL.md): pseudoterminals, IPC, shell integration, and the agents daemon.
- MCP tool tests, prompts to run in a recorded chat: [Gmail](GMAIL.md), [Google Calendar](CALENDAR.md), and [Google Drive](DRIVE.md).

## Operate and maintain

- [Supabase](SUPABASE.md): account back end and local setup.
- [File version sync](STORAGE_SYNC.md): a design whose code is present but not connected.
- [Releasing](RELEASING.md): release entry point and deployment references.
- [Security](../SECURITY.md): security policy and vulnerability reporting.

## Plans and records

[Roadmap](roadmap/README.md) lists proposed features, one file per area, with sizes and open decisions;
[Open items](roadmap/OPEN.md) is what is not built yet. The pages below are dated: read the status at the top
of each one first, and check the source before treating a finding or a step as current.

| Area                     | Pages                                                                                                                                                                                               |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agent runtime and tools  | [Measurements of a turn](AGENT_TURN.md), [review inside each tool](TOOL_IMPLEMENTATION.md), [parallel calls measured](PARALLEL_TOOLS.md)                                                            |
| Permissions and security | [Security review of permissions](PERMISSIONS_SECURITY.md), [security audit](SECURITY_AUDIT.md), [audit fixes, December 2026](AUDIT_FIXES.md), [audit fixes, 30 December 2026](AUDIT_FIXES_DEC30.md) |
| Interface                | [Languages from plugins, a plan](TRANSLATIONS.md)                                                                                                                                                   |

## Keep documentation current

Update the relevant guide with a behavior change, and the [feature reference](FEATURES.md) when a feature is added, changed or removed. Verify visible labels and routes against the renderer, runtime claims against the main process, and commands against `package.json`. A guide describes what the code does now; when a plan is built or overtaken, move what is still true into the guide of its subject and remove the plan. Dated records stay as written, with a status line that says what has changed since. Check relative links and format changed Markdown with the repository's Prettier installation.
