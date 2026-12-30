# Kucedr documentation

Kucedr brings conversations, creative work, coding, and connected services into a personal desktop
AI workspace. Start here for the application, its bundled apps, integrations, and development workflow.
For the product overview and download links, see the [project README](../README.md) and
[Kucedr website](https://www.kucedr.com/).
These guides describe the checked-in implementation; provider availability and operating-system permissions can affect what runs on a particular device.

## Use Kucedr

- [Application guide](APPLICATION.md): first launch, conversations, voice, media, automation, knowledge, integrations, backup, and troubleshooting.
- [Apps guide](APPS.md): installable app windows, external development folders, app data, and the built-in Workspace.
- [Feature reference](FEATURES.md): detailed capabilities and implementation limits.
- [Workspaces](WORKSPACES.md): a folder and a window for each workspace, and how they are kept apart.
- [Channels](CHANNELS.md): write to the main agent from a chat app, such as Telegram.
- [Backup](BACKUP.md): folder backup to S3-compatible storage.
- [Microsoft MCP setup](MICROSOFT.md): create an Entra app, configure permissions and callbacks, and connect Microsoft 365 services.
- [Provider reference](PROVIDERS.md): where providers come from and which runtime adapters exist.
- [Use-case tests](use-cases/README.md): copyable scenarios and pass checks for chat, media, web, local work, automation, and Google MCP services.

## Understand the interface

- [Start page](ui/START.md): first-run setup, from the optional account to the chat model.
- [Home](ui/HOME.md): chat, attachments, tool activity, sessions, and voice interactions.
- [Settings](ui/SETTINGS.md): every settings page, its route, how changes are saved, and the command menu.

## Build and extend

- [Architecture](ARCHITECTURE.md): process boundaries, runtime flow, persistence, and source map.
- [Development](DEVELOPMENT.md): setup, checks, builds, CI, and deployment.
- [Contributing](../CONTRIBUTING.md): repository workflow and contribution rules.
- [Plugins](PLUGINS.md): how plugins load, install, and run today. The [plugin guide](plugins/README.md) has a page for each part: manifest, apps, MCP servers, providers, scripts, skills, themes, and settings.
- [Plugin scripts](PLUGIN_SCRIPTS.md): scripts that draw in the chat, such as charts. [Script hooks](PLUGIN_SCRIPT_HOOKS.md) run before and after each tool call.
- [Skills](SKILLS.md): where skills come from, their front matter, and how they load. [Bootstrap skills](BOOTSTRAP_SKILLS.md) lists the ones that ship with the app.
- [Dynamic providers](DYNAMIC_PROVIDERS.md): the manifest fields and protocol ids behind every model provider.
- [Knowledge vector service](KNOWLEDGE_VECTOR.md): the plugin script that mirrors the knowledge index to a remote database.
- [Terminal](TERMINAL.md): native terminal lifecycle, IPC, and the agents daemon.
- MCP tool tests, prompts to run in a recorded chat: [Gmail](GMAIL.md), [Google Calendar](CALENDAR.md), and [Google Drive](DRIVE.md).

## Operate and maintain

- [Account and cloud architecture](CLOUD.md): authentication, storage boundaries, and current limitations.
- [Supabase](SUPABASE.md): account infrastructure and local backend setup.
- [Releasing](RELEASING.md): release entry point and deployment references.
- [Security](../SECURITY.md): security policy and vulnerability reporting.

## Plans, reviews, and records

[Roadmap](roadmap/README.md) lists proposed features, one file per area, with sizes and open decisions;
[Open items](roadmap/OPEN.md) is what is not built yet. The pages below are dated: read the status at the top
of each one first, and check the source before treating a finding or a step as current.

| Area                     | Pages                                                                                                                                                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Agent runtime            | [Turn](AGENT_TURN.md), [state and hooks](AGENT_STATE.md), [follow-up messages](AGENT_FOLLOW_UP.md), [chat sessions](CHAT_SESSIONS.md), [prompt cache](PROMPT_CACHE.md), [review of 2026-09-05](AGENT_REVIEW.md)    |
| Tools                    | [Tools and subagents](AGENT_TOOLS.md), [selection](TOOL_SELECTION.md), [implementations](TOOL_IMPLEMENTATION.md), [parallel calls](PARALLEL_TOOLS.md)                                                              |
| Permissions and security | [Security review](PERMISSIONS_SECURITY.md), [follow-up](PERMISSIONS_FOLLOWUP.md), [tool permissions](PERMISSIONS_PLAN.md), [permissions across agents](PERMISSIONS_AGENTS.md), [security audit](SECURITY_AUDIT.md), [audit fixes, December 2026](AUDIT_FIXES.md), [audit fixes, 30 December 2026](AUDIT_FIXES_DEC30.md) |
| Browser pane             | [First plan](AGENT_BROWSER_PLAN.md), [control from the chat](BROWSER_CONTROL.md), [tabs, history and bookmarks](BROWSER_RESTORE.md), [routes and shield](BROWSER_ROUTES.md)                                        |
| Bots and coding agents   | [Bot changes, 2026-12-13 to 2026-12-14](BOTS_CHANGES.md), [coding agent tools](CODING_TOOLS.md), [coding chat](CODING_CHAT.md)                                                                                     |
| Plugins and skills       | [Plugin system](PLUGIN_SYSTEM.md), [plugins repository](PLUGINS_REPO.md), [script use cases](PLUGIN_SCRIPT_USE_CASES.md), [themes](PLUGIN_THEMES_PLAN.md), [charts](CHARTS.md)                                     |
| Knowledge and storage    | [Knowledge retrieval](KNOWLEDGE_RETRIEVAL.md), [cloud file synchronization](STORAGE_SYNC.md)                                                                                                                       |
| Interface and product    | [Chat categories and workspace UI](CHAT_WORKSPACE_UI.md), [workspace roles](ROLES.md), [translations](TRANSLATIONS.md), [Target plan](TARGET_PLAN.md)                                                              |

## Keep documentation current

Update the relevant guide with a behavior change. Verify visible labels and routes against the renderer, runtime claims against the main process, and commands against `package.json`. When a dated plan or review is built or overtaken, say so in its status line instead of rewriting it. Check relative links and format changed Markdown with the repository's Prettier installation.
