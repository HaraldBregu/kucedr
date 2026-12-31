# Settings UI

Settings holds Kucedr's configuration after setup: the app itself, the agents and their models, what
the assistant remembers, what it may reach, and the plugins that extend it. Every page is under
`/settings`.

See [Home UI](HOME.md) for the conversation workspace and [Provider Reference](../PROVIDERS.md)
for the current provider and model catalog.

## Flow at a glance

```text
Open /settings
  -> redirect to /settings/general
  -> use the sidebar, the breadcrumb, or the command menu to choose another page
  -> load that page's stored configuration and runtime status
  -> update a selection or form
       -> immediate settings: save on selection, toggle, or blur
       -> staged settings: use the page's Save action
  -> show saved, running, empty, or error feedback on the same page
  -> follow a breadcrumb to the parent page, or close Settings to return to the page behind it
```

## Layout and navigation

Settings is a dialog over the page it was opened from, which stays open behind it. It opens from the
sidebar footer, the **Settings** button of an empty chat, the command menu, and `Cmd+,` on macOS.

- The left column lists the pages in groups. Its **Search settings** field filters them by name.
- The header shows a breadcrumb. **Settings** opens a menu of the sidebar pages, a parent page is a link, and
  the current page is plain text.
- `Escape`, the close button, and a click outside the dialog return to the page behind it.
- Pages use a centered column with a page header, sections, rows, and shared loading, notice, and
  empty states.

## Pages and routes

The sidebar groups the pages as below. Routes are relative to `/settings`, and some differ from the label.
Providers is not in the sidebar; the command menu opens it.

| Sidebar group | Page              | Route               | Pages below it                                                                               |
| ------------- | ----------------- | ------------------- | -------------------------------------------------------------------------------------------- |
| (untitled)    | Account           | `account`           |                                                                                              |
|               | Usage             | `usage`             |                                                                                              |
|               | Privacy           | `privacy`           |                                                                                              |
| App           | General           | `general`           | `media/microphone`, `media/camera`, `media/screen`                                           |
|               | Shortcuts         | `shortcuts`         |                                                                                              |
|               | Workspaces        | `workspaces`        | `:workspaceId`                                                                               |
| Agents        | Chat              | `agent`             | `llm`, `compaction`, `voice`, `music`, `image`, `video`, `tools`, `mcp-tools`, `chathistory` |
|               | Voice             | `voice`             | `model`, `tools`, `history`                                                                  |
|               | Editor            | `editor`            |                                                                                              |
|               | Coding            | `coding`            | `:harnessId`                                                                                 |
|               | Background tasks  | `tasks`             | `new`, `:taskId/detail`, `:taskId/edit`, `llm`, `tools`, `history`, `inbox` (Reports)        |
|               | Agent white board | `board`             |                                                                                              |
| Brain         | Memory            | `memory`            | `model`                                                                                      |
|               | Knowledge         | `knowledge`         | `skipped`                                                                                    |
|               | Cloud             | `cloud`             |                                                                                              |
| Access        | Permissions       | `agent/permissions` |                                                                                              |
|               | Browser           | `browser`           | `passwords`, `addresses`, `bookmarks`, `history`                                             |
|               | Bot network       | `messaging`         |                                                                                              |
|               | Channels          | `channels`          |                                                                                              |
| Extensions    | Plugins           | `plugins`           | `:pluginId`, `marketplace/:pluginId`, `:kind/:providerId/:entryId`                           |
|               | Models            | `models`            | `:type/:providerId/:modelId`                                                                 |
|               | Skills            | `skills`            | `skilldetails/:skillId`                                                                      |
|               | MCP Servers       | `mcp`               | `:mcpServerId`                                                                               |
|               | Scripts           | `scripts`           | `:scriptName`                                                                                |
|               | Services          | `services`          | `:providerId/:serviceId`                                                                     |
|               | Apps              | `apps`              | `:appId`                                                                                     |
| Not listed    | Providers         | `providers`         |                                                                                              |

These older routes redirect:

| Old route                                                  | Opens                                 |
| ---------------------------------------------------------- | ------------------------------------- |
| `/settings`                                                | General                               |
| `storage`                                                  | Cloud                                 |
| `knowledge-base`, `agent/rag`, `agent/knowledge-base`      | Knowledge                             |
| `agent/policies`, `voice/permissions`, `tasks/permissions` | Permissions                           |
| `agent/skills`, `agent/tasks`, `agent/mcp`                 | Skills, Background tasks, MCP Servers |
| `transcribe`, `speech-to-text`                             | Chat                                  |
| `apps/appdetails/:appId`                                   | The app's page                        |
| `model-services/:serviceId/details/*`                      | Chat for the assistant, or General    |
| `workspace`, `/code/*`                                     | Workspace                             |

An unknown Settings route shows the app's 404 page.

## Command menu

`Cmd/Ctrl+F` and the search button next to the sidebar toggle open the command menu while Home,
Workspace, or Settings is showing. The shortcut is off while a workspace file is open. With the
keyboard in the browser pane, `Cmd/Ctrl+F` finds in the page.

- The tabs are **All**, **Files**, **Plugins**, **Apps**, **Models**, and **Other**. **All** also lists
  the main routes and the Settings pages.
- From two characters on, the menu also matches workspace files and single settings, by label,
  description, and keywords.
- Choosing a page or a setting opens it; a setting is scrolled into view and highlighted. Choosing a
  file opens it in Workspace, and choosing an app starts it.

## Saving and feedback

Settings uses both immediate and explicit persistence:

- Model selectors, switches, application preferences, and most service choices save when changed.
- Forms with several values have a **Save** action: Permissions, run budgets, tasks,
  storage and vector database scripts, channels, browser connections, and your own prices.
- An MCP server's configuration saves as it changes, and so does a task opened from the Home sidebar.
- API keys use password fields that start empty and show a masked hint once a key is saved. Saved keys
  never reach the renderer.
- Pages disable conflicting controls while loading, saving, testing, running, or deleting.
- Load and save failures stay on the related page as notices or inline errors.

## Account and privacy

### Account

A signed-out user can sign in here. The page also shows a heatmap of activity taken from the app's
own logs. A signed-in user sees:

- the account's status, email, and ID;
- the monthly token allowance: used, remaining, reset date, and the split between chat, voice,
  transcription, and images;
- credits, when they are on sale: the balance, the packs with their price, and past purchases. **Buy**
  opens Stripe's payment page in the browser. Credits are used after the monthly tokens and do not
  expire;
- **Sign out**, which asks first. Kucedr stays usable on the device afterwards.

### Usage

Usage covers the current workspace: model spend, a monthly summary, and totals by month, provider,
and chat. Each figure says how it was obtained: reported by the provider or gateway, computed from
list prices or your own prices, estimated, or unknown. Coding agents are listed as billed externally.
**Export CSV** saves the monthly summary.

### Privacy

- **App lock** asks for a passphrase of at least four characters when Kucedr opens and after the
  computer has been idle. Touch ID or Windows Hello can stand in for it.
- **Encrypt data on this device** encrypts chats, memory, attachments, the profile, and browser
  history, bookmarks, and tabs with a key protected by the system keychain.
- **Hidden from the model** replaces keys, passwords, and the terms you list with placeholders before
  a chat is sent. **Hide personal details** adds emails, phone numbers, card numbers, and similar data.
- **Kept by providers** asks providers to keep less, when an installed provider offers it.
- **Configured data destinations** lists the services that receive data, and which feature uses them.
- **Command network access** can limit the assistant's commands to the sites you list.
- **Export all local data** writes the workspace's sessions, memory, and local knowledge index, and the
  app's settings and providers, to one unencrypted file.
- **Storage use** shows the space each area takes and can delete chats after 7, 30, 90, or 365 days
  without activity. Logs older than 30 days are removed at start.
- **Data management** exports or purges the sessions. Memory and Knowledge have the same controls for
  their own data.

## App

### General

General provides:

- the application name, version, and update channel: **Stable**, **Beta**, or **Off**;
- sound feedback, notifications, the tray icon, and **Keep Computer Active**;
- window size;
- English or Italian, interface size, chat text size, full-width chat, chat outline, font, and icon stroke;
- an appearance theme from an installed plugin, and light, dark, or system mode;
- sidebar translucency on macOS;
- the media permission pages;
- buttons that open the application-data and data folders;
- links to help and to the legal documents.

Microphone, Camera, and Screen each have a page:

- They show the operating-system permission status, request access, and open the system settings.
- The microphone page also chooses the input device.
- Each page has a recording test with playback and a retry action.

On platforms where the operating system gives no explicit status, the permission status stays
unknown. The screen test asks which display or window to record when there is more than one.

### Shortcuts

Shortcuts is a read-only list, grouped into Application, Chat, Workspace editor, Browser, and
Terminal.

### Workspaces

Workspaces lists the workspaces and creates new ones. Each has a page with:

- its name, picture, color, and shape;
- its folder, which can be opened and, except for Personal, located again;
- the **Sealed case** switch with the case log, captures, trusted timestamps, and evidence export;
- the connection for new browser tabs;
- the number of chats, and how many are running or waiting;
- buttons that switch this window to the workspace or open it in its own window;
- **Delete workspace**, confirmed by typing its name. Its chats move to Personal unless you choose to
  delete them, its bots are deleted with their tasks and memory, and its folder is kept.

Personal cannot be renamed, sealed, or deleted. See [Workspaces](../WORKSPACES.md).

## Agents

### Chat

Chat sets the defaults for new chats:

- **LLM Model**, with the model's own options, and **Compaction model**. A workspace other than
  Personal has a **Use default model** switch and otherwise keeps its own model.
- **Subagent model**, which runs the subagents. Without one they use the chat's model.
- **Speech synthesis** and **Transcription** models.
- **Run budgets**.
- Music, image, and video models.
- **Tools** and **MCP tools**, each with a permission per tool: **Always Allow**, **Allow for 1 hour**,
  **Ask**, or **Deny**.
- **Chat history**, which lists stored and archived chats, deletes them after confirmation, and opens
  their folder.

Run budgets set optional turn and token limits for each new main chat run. Leave either field empty to disable that limit. Token checks use estimated input before sending and provider usage when available afterward. When the next call exceeds the allowance, the user can stop or continue for one call. Compaction and subagent calls made during the run count toward both limits when each call ends; the run pauses only before its next main call. Memory updates run after the reply and are not limited. Background runs have no run budget; a background task on a model sets its own ceilings: tokens per run, which stops the run before a model call that could pass it, and cost per month, which holds the next run once reached or while a call of the month has no known cost.

### Voice

Voice chooses the realtime model and voice for live conversations, the permission of each voice tool,
and lists previous voice sessions.

### Editor

Editor holds the reading and writing preferences of the Workspace editor: full width, theme, font,
heading font, and text size. It also selects the AI model that edits text, the image model with its
default aspect ratio, and the voice model with its default voice.

### Coding

Coding lists the coding agents that a chat, a bot, a background task, or the assistant's channel can run
on in place of a model. Each has a page with its account or API key, default model, effort, and **Full
access**. Without full access, a coding agent asks before it runs a command or changes a file it may not
change on its own; the request waits under **Activity** in the title bar.

### Background tasks

Background tasks lists the tasks of this workspace with what starts them and their cost of the month.
A badge marks a task that waits for your approval, failed its last run, or is held by its ceiling. The page
also links to the default task model, the task tools, the run history, and **Reports**, where finished runs
leave their results.

The task form has:

- a name, instructions, model, and the tools the task may use;
- a five-field cron schedule, at most every five minutes. Without one, the task runs only on
  **Run now** or one of the triggers below;
- **Run missed runs at start**;
- **Propose changes**, which works on a copy of the folder until you accept or discard the result in
  Reports;
- **Run when files change**, with a folder, a file ending, and a quiet period;
- **Run on webhook**, available once the task is saved, for programs on this computer;
- a queue of items, one per run, with retries;
- ceilings on tokens per run and cost per month.

A task's page runs or stops it, opens the form, shows its history, and deletes it after confirmation.
The assistant can also create and change tasks in a chat. A task it creates waits until you choose
**Approve** on its page, and so does one it changes in what it may do: its instructions, start, folder, tools,
skills, model, limits or **Propose changes**.

The **Background tasks** of the Home sidebar open the same tasks on a page of their own. It has settings the
form leaves out: the other starts, such as a web page that changes or another task that ends, a coding agent
in place of the model, a folder, skills, and MCP tools. They save as they change.

### Agent white board

The page lists what the bots, their tasks and the assistant wrote on the white board of the workspace, with
what each bot mentioned in a note with `@` did with it, and deletes notes. The board is shared: it is not
messages from one bot to another.

## Brain

### Memory

- **Automatic Memory** captures facts and summaries from new chats. **Use Memory** adds them to the
  assistant's context.
- **Memory Model** and **Memory Type** (**Facts**, **Summaries**, or **Facts and summaries**) decide how
  they are written.
- **What the assistant remembers** lists each item with its section, the chat it came from when known,
  and the date it was added. Items can be edited or deleted, and the change applies at once.
- **Retired** lists replaced or expired items, which the model no longer sees.
- Each bot with its own memory has a list of what it remembers.
- **Data management** exports or purges saved memory.

### Knowledge

- **Enable Knowledge** turns on indexing and search.
- **Source folders** are indexed with their subfolders. Skipped files are listed with the reason.
- **Embedding** selects the embedding model and records consent to send it document text.
- **Storage** is Local SQLite or a vector database script from a plugin, set up under **Scripts**. Without a key there,
  Vector DB uses the one of the Pinecone plugin. A
  remote database needs its own consent.
- **Indexing** runs now or on a schedule and shows progress, the last run, and the next one.
- **Search** sets the minimum similarity and tests a query.
- **Data management** exports or purges the local index, and purges the remote copies.

### Cloud

Cloud backs up folders to S3-compatible storage. It selects the folders, whether every workspace is
included, a maximum file size, and exclude patterns. **Backup** and **Restore** run in the background. A
backup can be stopped; a restore replaces matching local files and keeps the others. Automatic backups run
from every 15 minutes to every 7 days, or on a custom schedule, while Kucedr is open.

**Storage service** selects the script that runs the backup. Its bucket, keys, and backup passphrase are
on the script's own page. See [Backup](../BACKUP.md).

## Access

### Permissions

**System permissions** lists what Kucedr can use, each with its reason, its state
and one button that asks, or that opens the system's settings once only the user can change it there:

- macOS: Microphone, Camera, Notifications, Local Network (from macOS 15 on) and Screen Recording, which
  comes last because it takes effect only after a reopen. macOS does not tell an
  app whether Notifications and Local Network are allowed, so these two never show a state. Once asked
  for, their rows say what to do when no question appeared. No link leads straight to Local Network, so
  its row names the place in System Settings.
  Files and folders only opens the system's settings, since macOS asks for a place when it is
  first opened. A note says that skipped notifications stay off, that macOS asks later for the others, and
  by itself for folders and for control of other apps;
- Windows: Microphone and Camera, with what its privacy settings say;
- Linux: none.

- **Command sandbox** shows whether commands are isolated, checks again, and sets the sandbox up on
  Windows. On Windows it also says that commands reach places open to every user of the PC. On Linux the
  check starts the sandbox once and names the cause when it fails: missing programs, or a system that
  blocks it.
- **Locations** lists trusted and blocked folders for reading, writing, and running commands. The
  workspace is always trusted. Blocked folders win over trusted ones, also inside the workspace.
- **Agents** lists the tools you always allow for chat, voice, and tasks, and can revoke them.
- **Recent activity** lists the latest tool uses and what was decided.
- **Protected locations** lists the folders that are always blocked.

Locations change after **Save**. **Reset** restores the defaults at once.

### Browser

- Import bookmarks, history, the search engine, and sign-ins from other browsers, and passwords from a
  CSV file.
- See what is stored, clear history or site data, and delete bookmarks.
- Choose the search engine, whether the assistant's pointer is drawn, and whether tabs reopen at start.
- Set up the Tor and proxy connections that tabs can use. A VPN needs a plugin that provides one; none
  does yet.

Passwords, addresses, and bookmarks each have a page to add, edit, and delete entries. History has a
page to search and delete visited pages. A primary password can lock the saved passwords.

### Bot network

**Allow the bot network** is off by default and needs a Kucedr account. When it is on, a bot you mark as
reachable takes tasks from other users' bots, and your bots can hand tasks to theirs. No bot is listed
there yet. The page shows the address of your account.

### Channels

A channel plugin connects the assistant to a chat app such as Telegram. **Add** connects another account of
the chat app to one of your bots. Each channel has a switch, a status, and its settings. **Get a code**
links a phone: send `/link` and the code from it within ten minutes. See [Channels](../CHANNELS.md).

## Extensions

### Plugins

Plugins shows installed plugins and the catalog together, with search and categories. A plugin can be
installed, updated, enabled, disabled, and uninstalled. Built-in plugins cannot be uninstalled, and the
core plugin is always on.

A plugin's page shows its details, its configuration, and what it contains: models, remote and local MCP
servers, vector databases, services, apps, skills, themes, and scripts. A model provider is connected
here with its API key or sign-in. See [Plugins](../PLUGINS.md).

### Models

Models lists the models of every enabled plugin by type. A model's page shows its limits, supported
inputs, and list prices. **Your prices** overrides the list prices of a chat model.

### Skills

Skills lists the installed skills. **Linked folders** adds skill folders that are read in place. A
skill's page shows its folder, content hash, compatibility, tools, bundled files, and diagnostics; it
can download the skill and delete it after confirmation. See [Skills](../SKILLS.md).

### MCP Servers

The page lists the saved servers, the packages in `~/.kucedr/mcp/servers`, and the services that
plugins offer but that are not added yet. Search and a **Local** or **Remote** filter narrow the list.
Turning on an offered service adds it and tests it.

A server's page has its switch, configuration, connection test, OAuth sign-in for remote servers, and
tools, each with its own permission. Saving a local package writes to its `mcp.json`; other servers are
written to Kucedr's settings. Registry and connection problems stay visible.

### Scripts, Services, and Apps

- **Scripts** lists the scripts of installed plugins. Storage, vector database, and other scripts with
  settings are configured on their own page.
- **Services** lists web search services and stores their API keys. Web search uses the first service
  that has a key.
- **Apps** opens an installed app or its details, where the window can be configured. See
  [Apps](../APPS.md).

### Providers

Providers is outside the sidebar. It lists model providers and web search services with their API key or
sign-in, connects a custom provider by URL, and lists the MCP services that plugins offer.

## Loading, errors, and current limitations

- Pages show a skeleton while their code loads, then rows, empty states, and inline notices for their own
  data.
- A detail page shows a missing-item state or returns to its parent when an ID is not valid.
- There are no Image, Video, or Audio studio pages. Media models are selected in Chat, and generated files
  are saved to the Library by default.
- **Purge** and app deletion ask first with a native confirmation, where **Cancel** is the default.
- Permissions **Reset** is immediate.
- MCP Servers has no control to add a custom server or to remove a saved one.
- A model selector shows no model as chosen when none is saved, or when the saved one is gone.
- Pages with a **Save** action do not warn before navigation with unsaved changes.
- Some optimistic application, assistant-option, channel, and folder actions do not surface a
  failure or restore the prior value.
- Local-command MCP arguments are split on whitespace once the field is edited, so an argument with a
  space cannot be typed there. Saving any other field keeps the arguments as they are.
- Messages of the operating system and of online services, and those about a broken plugin package,
  appear as they come, mostly in English, also when the app is in Italian.

## Implementation reference

- [Settings routes](../../src/renderer/src/router.tsx)
- [Navigation catalog](../../src/renderer/src/pages/settings/navigation.ts)
- [Settings layout](../../src/renderer/src/pages/settings/Layout.tsx)
- [Settings sidebar](../../src/renderer/src/pages/settings/Sidebar.tsx)
- [Command menu](../../src/renderer/src/experience/CommandMenu.tsx)
- [Shared Settings components](../../src/renderer/src/pages/settings/components/index.tsx)
- [General](../../src/renderer/src/pages/settings/pages/general/Page.tsx)
- [System media settings](../../src/renderer/src/pages/settings/pages/general/media/)
- [Privacy settings](../../src/renderer/src/pages/settings/pages/privacy/Page.tsx)
- [Chat settings](../../src/renderer/src/pages/settings/pages/assistant/Page.tsx)
- [Task settings](../../src/renderer/src/pages/settings/pages/tasks/Page.tsx)
- [Knowledge settings](../../src/renderer/src/pages/settings/pages/knowledge/Page.tsx)
- [Cloud settings](../../src/renderer/src/pages/settings/pages/cloud/Page.tsx)
- [Permissions settings](../../src/renderer/src/pages/settings/pages/permissions/Page.tsx)
- [Plugin settings](../../src/renderer/src/pages/settings/pages/plugins/Page.tsx)
- [MCP settings](../../src/renderer/src/pages/settings/pages/mcp/Page.tsx)
- [Provider settings](../../src/renderer/src/pages/settings/pages/providers/Page.tsx)
- [Settings tests](../../tests/unit/renderer/settings-page.test.tsx)
- [Assistant settings tests](../../tests/unit/renderer/assistant-settings.test.tsx)
- [Provider settings tests](../../tests/unit/renderer/providers-settings.test.tsx)
- [Permissions settings tests](../../tests/unit/renderer/permissions-settings.test.tsx)
- [Knowledge settings tests](../../tests/unit/renderer/knowledge-settings.test.tsx)
