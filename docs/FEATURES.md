# Kucedr feature reference

Kucedr is a cross-platform Electron desktop assistant that turns chat requests into model responses, tool calls, local file and process work, web research, generated media, background tasks, and replies in a linked chat app.

This reference lists every feature in the current source tree, one page per subject, with the limits a user or developer meets. It tells working behaviour apart from surfaces that are only partly wired: each page ends its sections with a **Not connected** list where a visible label could be mistaken for a working capability. The pages were written from the code of `dev` after version 1.4.0, on 2026-12-31. They describe what the code does; nothing in them was tried in the running app. The guides linked at the top of each section explain how a feature is used.

## Product overview

- Streaming chats with the assistant, kept on the computer, with image and PDF attachments, a "/" menu of commands and skills, `@` mentions of bots and folders, and messages that can be typed while a reply runs.
- An agent that reads, writes and patches files, runs commands and long-running processes, searches and reads the web, drives a browser, loads skills, calls MCP tools, makes media, manages background tasks and bots, and splits work among up to nine subagents. Most tools load on demand through `tool_search`.
- Approvals per tool and per folder, with a sandbox for commands on macOS, Linux and Windows.
- Bots with their own instructions, model, tools, skills, memory, background tasks and chats. Each chat of a bot answers on the bot's model, on a coding agent, or in a terminal; bots hand each other work and write on a white board of their workspace.
- Five coding agents (Claude Code, Codex, OpenCode, Pi and Cline) that can answer a chat of the assistant, a bot chat, a background task or a channel in place of a model, and a branch button under the prompt for git.
- Background tasks that start by hand, on a schedule, at app start, when files or web pages change, on a web request, after another task or bot, on signals of the computer, or when a command ends in a terminal.
- Channels: the assistant and the bots answer in chat apps such as Telegram, through channel plugins from the catalogue.
- A model choice per job: chat, subagents, compaction, memory, tasks, transcription, speech, voice conversations, images, video, music, sound effects and embeddings, from provider plugins, a local server, or the optional Kucedr account with its monthly tokens.
- Dictation, voice conversations, read aloud, screen and audio recordings, and a Library for generated and imported files.
- Memory learned from chats, and Knowledge: folders indexed for search.
- Workspaces, each a folder with its own window, chats, bots, tasks and browser profile; sealed cases with their own memory, knowledge and Library.
- A Workspace page for files with a Markdown editor, a full browser pane, and a terminal with split panes.
- Plugins that add providers, search services, MCP servers, skills, apps, scripts, themes and channels.
- App lock, encryption of stored data, values hidden from the model, retention settings, export, and backup of folders to S3-compatible storage.
- Builds for macOS, Windows and Linux; English and Italian; light, dark and system themes.

## Contents

| Section                                     | Page                                                        | What it covers                                                                                                                                                                                  |
| ------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Conversation                             | [Conversation](features/conversation.md)                    | First-run setup, the prompt, attachments, "/" and `@`, the model list, effort, folder and branch buttons, voice, how replies are drawn, the chat list, the chat sidebars, special kinds of chat |
| 2. Agent runtime and automation             | [Agent runtime and tools](features/agent.md)                | Runs and their limits, follow-ups, compaction, the system prompt, every tool, tool loading, subagents                                                                                           |
|                                             | [Permissions](features/permissions.md)                      | Tool permissions, trusted folders, approval cards, the sandbox, permissions across agents, operating-system permissions                                                                         |
|                                             | [Skills](features/skills.md)                                | Sources, front matter, loading, who gets which skills                                                                                                                                           |
|                                             | [MCP servers](features/mcp.md)                              | Kinds of server, where they come from, sign-in, tools in a run, permissions, limits                                                                                                             |
|                                             | [Background tasks](features/tasks.md)                       | The two kinds, triggers, what a run gets, ceilings, Propose changes, reports                                                                                                                    |
|                                             | [Bots, channels, and the bot network](features/bots.md)     | The bot and its settings, its tools and chats, the white board, chat apps, the bot network                                                                                                      |
|                                             | [Memory, knowledge, and web search](features/memory.md)     | Profile files, learning from chats, memory in chats, indexing and search, web search services                                                                                                   |
| 3. Providers and models                     | [Providers and models](features/models.md)                  | Where providers come from, model kinds and roles, effort, limits and pricing, speech services                                                                                                   |
| 4. Media generation and Library             | [Media generation and Library](features/media.md)           | Generated media, recordings, media settings, the Library                                                                                                                                        |
| 5. Workspaces, files, browser, and terminal | [Workspaces and files](features/workspaces.md)              | Workspaces, the Workspace page and its editor, sealed cases and evidence                                                                                                                        |
|                                             | [Browser pane](features/browser.md)                         | Tabs, pages and downloads, routes and shield, bookmarks and history, passwords, the assistant in the browser                                                                                    |
|                                             | [Terminal, coding agents, and git](features/terminal.md)    | Terminals, the five coding agents, the branch button                                                                                                                                            |
| 6. Desktop, settings, and extensibility     | [Desktop and settings](features/desktop.md)                 | Windows, navigation, the Activity bell, the command menu, Settings, preferences, menus, shortcuts, updates                                                                                      |
|                                             | [Plugins, apps, scripts, and themes](features/plugins.md)   | What a plugin adds, the catalogue, apps, scripts, hooks, themes                                                                                                                                 |
|                                             | [Account, usage, and backup](features/account.md)           | The Kucedr account, tokens and credits, the Usage page, folder backup                                                                                                                           |
| 7. Privacy, storage, and security           | [Privacy, storage, and security](features/privacy.md)       | The data folder, retention and export, privacy controls, app lock and encryption, hidden values, window hardening                                                                               |
| 8. Platform and packaging                   | [Platform, packaging, and source map](features/platform.md) | Platforms and package formats, updates, the source tree                                                                                                                                         |

## Not in this version

These appear in older versions, older pages or a few visible labels, and do not work in this one:

- **Search across chats** and **find in the open chat.** Nothing in the interface searches the text of chats. ⌘F / Ctrl+F opens the command menu.
- **Computer use.** The assistant has no tool that controls the screen, the mouse or the keyboard.
- **Privacy Mode.** Switched off in code: no setting turns it on. Only the route of a single browser tab changes how traffic goes.
- **VPN tabs.** No VPN provider ships with the app, and no plugin can add one.
- **Bot types and pausing a whole bot.** A bot has no type; each chat picks what it runs on. One background task or one terminal chat can be paused, not a bot.
- **Built-in charts.** Charts come from the bundled chart script.

## Keep this reference current

When a feature is added, changed or removed, update its page here and the guide of its subject. Check visible labels against `resources/i18n/en/main.json`, routes against `src/renderer/src/router.tsx`, and numbers against the constant in the code.
