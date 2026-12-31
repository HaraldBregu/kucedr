# Settings UI

Settings holds Kucedr's configuration after setup: the app itself, the agents and their models, what
the assistant remembers, what it may reach, and the plugins that extend it. Every page is under
`/settings`. This page is the map of Settings: each page with its route, its sections and its
controls. The guide of each subject, linked from its section, says what the settings do in depth.

See [Start Page Flow](START.md) for the setup that comes before Settings, [Home UI](HOME.md) for the
chat, and [Desktop](DESKTOP.md) for the windows, the navigation bar and the shortcuts.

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

Settings is a dialog over the page it was opened from, which stays open behind it. The dialog fills
the window up to a fixed width. Its left column lists the pages. The right side has a header with
the breadcrumb and, below it, the page in a centered column that scrolls.

Ways in:

- the **Settings** button of the sidebar footer, which opens General;
- the account menu of the sidebar footer: **Account**, **Usage**, **Cloud**, **Models**, **Apps**,
  **Plugins** and **Shortcuts**;
- the **Kucedr usage** gauge of the sidebar footer, which opens Account;
- the **Settings** button of an empty chat;
- the command menu, and the slash menu of the prompt (General, Cloud, Models, Plugins);
- **Open settings**, `Cmd+,`, on macOS only, and **Open chat history**, `Cmd/Ctrl+D`, which opens
  `/settings/agent/chathistory`;
- buttons that lead to one page, such as **Reports** in the Activity bell.

Inside the dialog:

- The **Search settings** field on top of the left column filters the pages by their label. It does
  not search inside pages. With no match it shows **No settings found**.
- The first crumb of the header, **Settings**, is a menu of all sidebar pages. A parent page is a
  link, and the current page is plain text.
- `Escape`, the close button, and a click outside the dialog return to the page behind it. `Escape`
  in a dialog that a Settings page opened closes only that dialog.
- Web links clicked in Settings open in the system browser.

## Pages and routes

The sidebar has six groups, in this order. The first has no heading. Routes are relative to
`/settings`, and some differ from the label.

| Sidebar group | Sidebar label     | Route               | Page heading                                              |
| ------------- | ----------------- | ------------------- | --------------------------------------------------------- |
| (no heading)  | Account           | `account`           | Account                                                   |
|               | Usage             | `usage`             | Usage                                                     |
|               | Privacy           | `privacy`           | Privacy                                                   |
| App           | General           | `general`           | General                                                   |
|               | Shortcuts         | `shortcuts`         | Shortcuts                                                 |
|               | Workspaces        | `workspaces`        | Workspaces                                                |
| Agents        | Chat              | `agent`             | Chat                                                      |
|               | Voice             | `voice`             | Voice                                                     |
|               | Editor            | `editor`            | Editor                                                    |
|               | Coding            | `coding`            | Coding                                                    |
|               | Background tasks  | `tasks`             | Background tasks                                          |
|               | Agent white board | `board`             | Agent white board                                         |
| Brain         | Memory            | `memory`            | Memory                                                    |
|               | Knowledge         | `knowledge`         | Knowledge                                                 |
|               | Cloud             | `cloud`             | Cloud                                                     |
| Access        | Permissions       | `agent/permissions` | Permissions                                               |
|               | Browser           | `browser`           | Browser                                                   |
|               | Bot network       | `messaging`         | Bot network                                               |
|               | Channels          | `channels`          | Channels                                                  |
| Extensions    | Plugins           | `plugins`           | Plugins                                                   |
|               | Models            | `models`            | Models                                                    |
|               | Skills            | `skills`            | Skills                                                    |
|               | MCP               | `mcp`               | MCP servers (breadcrumb and command menu: MCP Servers)    |
|               | Scripts           | `scripts`           | Scripts                                                   |
|               | Services          | `services`          | Services                                                  |
|               | Apps              | `apps`              | Apps                                                      |

These pages open from a page above, from the command menu, or by address:

| Route                                 | Page heading                         | Opens from                           |
| ------------------------------------- | ------------------------------------ | ------------------------------------ |
| `general/media/microphone`            | Microphone                           | General                              |
| `general/media/camera`                | Camera                               | General                              |
| `general/media/screen`                | Screen                               | General                              |
| `workspaces/:workspaceId`             | The workspace's name, or Personal    | Workspaces                           |
| `agent/llm`                           | LLM Model                            | Chat                                 |
| `agent/compaction`                    | Compaction model                     | Chat                                 |
| `agent/voice`                         | Speech synthesis                     | Chat                                 |
| `agent/music`                         | Music                                | Chat                                 |
| `agent/image`                         | Image                                | Chat                                 |
| `agent/video`                         | Video                                | Chat                                 |
| `agent/tools`                         | Tools                                | Chat                                 |
| `agent/mcp-tools`                     | MCP tools                            | Chat                                 |
| `agent/chathistory`                   | Chat history                         | Chat                                 |
| `voice/model`                         | Voice                                | Voice                                |
| `voice/tools`                         | Tools                                | Voice                                |
| `voice/history`                       | Voice history                        | Voice                                |
| `coding/:harnessId`                   | The coding agent's name              | Coding                               |
| `tasks/llm`                           | LLM Model                            | Background tasks                     |
| `tasks/tools`                         | Tools                                | Background tasks                     |
| `tasks/history`                       | Task history                         | Background tasks                     |
| `tasks/inbox`                         | Reports                              | Background tasks, Activity bell      |
| `tasks/new`                           | New task                             | Background tasks                     |
| `tasks/:taskId/detail`                | The task's name                      | Background tasks, Reports            |
| `tasks/:taskId/edit`                  | Edit task                            | The task's page                      |
| `memory/model`                        | Memory Model                         | Memory                               |
| `knowledge/skipped`                   | The number of files skipped          | Knowledge                            |
| `browser/passwords`                   | Passwords                            | Browser                              |
| `browser/addresses`                   | Addresses                            | Browser                              |
| `browser/bookmarks`                   | Bookmarks                            | Browser                              |
| `browser/history`                     | History                              | Browser                              |
| `plugins/:pluginId`                   | The plugin's name                    | Plugins, an installed plugin         |
| `plugins/marketplace/:pluginId`       | The plugin's name                    | Plugins, a plugin of the catalog     |
| `plugins/:kind/:providerId/:entryId`  | The entry's name                     | A plugin's page                      |
| `models/:type/:providerId/:modelId`   | The model's name                     | Models                               |
| `skills/skilldetails/:skillId`        | The skill's name                     | Skills                               |
| `mcp/:mcpServerId`                    | The server's name                    | MCP                                  |
| `scripts/:scriptName`                 | The script's title                   | Scripts                              |
| `services/:providerId/:serviceId`     | The service's name                   | Services                             |
| `apps/:appId`                         | The app's title                      | Apps                                 |
| `providers`                           | Providers                            | The command menu only                |

In `plugins/:kind/:providerId/:entryId`, `kind` is `mcp`, `database` or `storage`.

These older addresses redirect:

| Old route                                                  | Opens                                         |
| ---------------------------------------------------------- | --------------------------------------------- |
| `/settings`                                                | General                                       |
| `storage`                                                  | Cloud                                         |
| `knowledge-base`, `agent/rag`, `agent/knowledge-base`      | Knowledge                                     |
| `agent/policies`, `voice/permissions`, `tasks/permissions` | Permissions                                   |
| `agent/skills/*`, `agent/tasks/*`, `agent/mcp/*`           | Skills, Background tasks, MCP, same sub-path  |
| `transcribe`, `speech-to-text`                             | Chat                                          |
| `apps/appdetails/:appId`                                   | The app's page                                |
| `model-services/:serviceId/details/*`                      | Chat for the assistant, otherwise General     |
| `general/media/<unknown id>`                               | General                                       |
| `workspace`                                                | The Workspace page, outside Settings          |

In `model-services/:serviceId/details/*` the service ids `kucedr`, `main` and `assistant` mean the
assistant, and an address that ends in `/chathistory` opens Chat history. Any other address under
`/settings` shows the app's 404 page.

## Command menu

**Open command menu**, `Cmd/Ctrl+F`, the **Search** button of the navigation bar, and **Find** in
the account menu open one search dialog. It opens on a chat, on Workspace, Library, a task or
channel page, and inside Settings, never on the start page. With the keyboard in a browser page the
shortcut finds in that page. On Workspace an open file takes the shortcut first for its own search.

- The tabs are **All**, **Files**, **Plugins**, **Apps**, **Models**, and **Other**.
- **Routes** lists Home, Library, Settings, and the Settings pages. This list has **Workspace**
  (`/workspace`) and no **Chat**; Chat is under **Other**.
- **Other** always lists Chat, **Providers**, and these pages below a sidebar page: the media,
  model, tools, and history pages, the four browser pages, and **Reports**. Pages that need an id,
  such as a task or a plugin, are not listed.
- While you search, **Other** also lists single settings of General (**Language**, **Theme**,
  **Appearance theme**, **Sound feedback**, **Notifications**, **Show Tray Icon**, **Interface
  size**, **Chat text size**, **Full width chat**, **Chat outline**, **Font**, **Icon stroke**, and
  **Application Data**) and second names of some pages, such as **Installed apps** and **Scheduled
  tasks**.
- Search starts at two characters and matches label, description, and keywords. It also matches
  workspace files, at most 50.
- Choosing a page opens it. Choosing a single setting opens its page, scrolls the row into view,
  gives it the focus, and highlights it for a moment. A plugin opens its page, a model its page, a
  file opens in Workspace, and an app starts.

[Desktop](DESKTOP.md) describes the rest of the command menu.

## Saving and feedback

Most controls save at once. A few forms have a button.

- Switches, selects, sliders, and model pickers save when changed. Text fields such as a cron
  expression, a maximum file size, or exclude patterns save when the field loses focus.
- Memory writes its switches, model, and type 0.4 seconds after the last change, and when the page
  is left.
- An MCP server's form saves as it changes and shows **Saving…** meanwhile.
- These have their own button: the locations in Permissions (**Save** and **Reset** in the page
  header), run budgets (**Save limits**), the task form (**Save** and **Cancel**), a workspace's
  name (**Save**), the browser connections (**Save**), your own prices of a model (**Save** and
  **Remove**), an app's window values (**Save settings**), and every API key, storage form, script
  setting, and channel setting (**Save**).
- API keys use password fields that start empty and show a hint once a key is saved. Saved keys
  never reach the window.
- These ask first: deleting chats, clearing browser history, bookmarks or site data, uninstalling a
  plugin, deleting a workspace (by typing its name), a task or a skill, restoring a backup, changing
  the knowledge database, and a shorter time for **Delete old chats**. **Purge** and the deletion of
  an app ask with a native dialog, where **Cancel** is the default.
- Pages disable conflicting controls while loading, saving, testing, running, or deleting.
- Load and save failures stay on the page as notices or inline errors. A notice of success goes
  away after 5 seconds.

## Account, usage, and privacy

### Account

`/settings/account`. A signed-out user gets a **Login** button in the page header; it opens the
sign-in form of the start page in a dialog. **Activity** is a heatmap of the app's own logs, with
the ranges **Until today**, the current year, and last year; it also shows without an account.

A signed-in user also sees:

- **Plan & usage**, first on the page: a bar with the **Monthly tokens** left and the day they
  reset, and **Used this month** with the split between Chat, Voice, Transcription, and Images.
- **Credits**, when packs are on sale or were bought: the **Balance**, the packs to choose from with
  their price and the price per million tokens, the total, and **Continue to payment**, which opens
  the payment page in the browser. The section then waits for the payment and says when the tokens
  are added. **Past purchases** opens the list of what was bought. Credits are used after the
  monthly tokens and do not expire.
- **Identity**: status, email, and **Account ID**.
- **Session**: **Sign out**, which asks first. Kucedr stays usable on the device afterwards.

See [Cloud](../CLOUD.md) for the account.

### Usage

`/settings/usage`. The page is read-only and covers the current workspace, in USD.

- **Model spend** is the total, with the number of runs that reported a cost and that were
  estimated.
- **Monthly summary** has a month selector and **Export CSV**. Each figure says how it was obtained:
  reported by the provider or gateway, computed from list prices, taken from your own price,
  estimated, from a local model, or unknown. Coding agents are listed apart as billed externally.
- **By month**, **By provider**, and **By chat** list cost and tokens.

The page reads again after a chat changes, at most every 10 seconds.

### Privacy

`/settings/privacy`. In this order:

- **App lock** asks for a passphrase of at least four characters when Kucedr opens and after the
  computer was idle. While it is on, the panel adds **Unlock with Touch ID** or **Unlock with
  Windows Hello** where the computer has it, **Lock after** (**Never**, or 1, 5, 15, 30 or 60
  minutes), **Passphrase** with **Change**, and **Lock now**. Turning the lock off and choosing a
  longer delay ask for the current passphrase. The lock puts a lock screen over the app; it does
  not encrypt anything.
- **Encrypt data on this device** encrypts chats, memory, attachments, the profile, and browser
  history, bookmarks, and tabs with a key that the system keychain protects. Coding sessions are
  encrypted as Kucedr records them; the files a coding agent keeps for itself are not. Exports
  still give readable files. If the keychain entry is lost, the data cannot be recovered. Where the
  keychain is unavailable, the switch cannot be changed.
- **Hidden from the model** replaces keys and passwords with placeholders before a chat is sent.
  **Hide personal details** adds emails, phone numbers, card numbers, and similar data, and **Hide a
  term** adds your own words. Text in images, PDFs, and audio is still sent, and coding agents get
  prompts and files as they are.
- **Kept by providers** has **Ask providers to keep less**, which asks for services that do not
  store your data or train on it. Models without such a service stop answering. The section shows
  only when an installed provider offers it.
- **Configured data destinations** is a read-only list of the services that receive data and the
  feature that sends it. **Review agents** opens Coding and **Review plugins** opens Plugins.
- **Command network access** has **Only allowed sites**, a list of sites, and **Add a site**. It
  limits the commands that run in the sandbox; commands that run outside it are not limited.
- **Export all local data** has **Export everything**, which writes one readable file with the
  sessions and memory of every workspace, the local knowledge index, and the app's settings. Sealed
  cases other than the one this window shows, remote knowledge data, the terms hidden from the
  model, and the app lock are left out.
- **Storage use** shows **Total app data** and the space of each area. **Delete old chats** is
  **Never**, or after 7, 30, 90 or 365 days without activity; it deletes those chats with their
  attachments in every workspace, checks every hour, and keeps pinned and running chats. Logs older
  than 30 days are removed when Kucedr starts. **Memory controls** and **Knowledge controls** open
  those pages.
- **Data management** has **Export** and **Purge** for the assistant sessions: chats, voice
  conversations, task runs, and subagents.

Privacy Mode has no control here or anywhere else: it is switched off in code. See
[Privacy](../PRIVACY.md).

## App

### General

`/settings/general`. Every control saves at once. The sections, in order:

- **Information**: **Name**, **Version**, and **Updates**, which is **Stable** (the default),
  **Beta**, or **Off**.
- **Application Behavior**: **Sound feedback** (off by default), **Notifications**, **Show Tray
  Icon**, **Keep Computer Active**, and **Get help**, which opens the help page in the browser.
- **Layout**: **Window size** resizes this window and sets the size of new ones: 650×850, 900×700,
  1000×700, 1200×800 (the default), or 1440×900.
- **Appearance theme**:
  - **Language**: English or Italiano.
  - **Interface size**: 100, 110, 125, 150, 175 or 200 %.
  - **Chat text size**: **Extra Small** to **Extra Large**; **Medium** is the default.
  - **Full width chat** (off by default) and **Chat outline** (on by default).
  - **Font**: **Inter** (the default), **Atkinson**, or **System**.
  - **Icon stroke**: a slider from 0.5 to 3 in steps of 0.25; 1 is the default.
  - **Appearance theme**: **Default**, or a theme of an enabled plugin.
  - **Theme**: system, light, or dark; dark is the default.
  - **Sidebar translucency**, on macOS only.
- **Microphone, camera and screen**: three rows that open the pages below.
- **Data**: **Application Data** and **Data Folder**, each with **Open Folder**.
- A second **Information** section: Terms of Service, Privacy Policy, License, Third-Party Notices,
  and Security Policy, which open in the browser.

Microphone, Camera, and Screen each have a page under `general/media`:

- The microphone page chooses the input device (**System default** or one device) and the
  **Dictation language**: **Automatic**, **English**, or **Italiano**.
- **System permissions** shows the row of that one permission, where the system has one: all three
  on macOS, microphone and camera on Windows, none on Linux.
- **Recording test** records a short sample with **Start test** and **Stop**, plays it back, and
  offers **Record again**.

See [Desktop](DESKTOP.md) for updates, the tray, notifications, and themes, and
[Media](../MEDIA.md) for dictation and recordings.

### Shortcuts

`/settings/shortcuts`. A read-only list in the groups **Application**, **Chat**, **Workspace
editor**, **Browser**, and **Terminal**. A shortcut that has no key on the current system is left
out. Shortcuts cannot be changed.

### Workspaces

`/settings/workspaces`. The page lists the workspaces with their folder and marks the one of
**This window**. **New workspace…** asks for a folder, then for the details, and opens the new
workspace's page. **Evidence bundle** has **Check a bundle…**, which checks a bundle exported from
a sealed case.

Each workspace has a page with these sections:

- **Profile**: **Workspace name** with **Save** (at most 64 characters), **Picture** (PNG, JPEG or
  WebP up to 5 MB), **Color** (10 presets), and **Shape** (**Circle**, **Rounded square**,
  **Square**, **Hexagon**, or **No avatar**).
- **Folder**: **Open folder**, **Locate folder…**, and **Excluded folders** with **Exclude
  folders…**, for folders that Files does not show and that the assistant and the bots neither
  read nor change.
- **Case**: the **Sealed case** switch. A sealed case keeps its own memory, knowledge sources, and
  Library, which start empty, and adds the **Case log** with **Export evidence…**, **Trusted
  timestamps** with the address of a timestamp service and **Timestamp the log**, and the list of
  captures.
- **Browser**: **Connection for new tabs**: **Direct**, **Private**, **Tor**, **Proxy**, or **VPN**.
- **Data**: the number of chats, how many are running or waiting for you, and the workspace's ID.
  Outside a sealed case a row says that memory, knowledge, and the Library are shared by all
  workspaces.
- **Window**: **Switch to this workspace** and **Open in new window**.
- **Delete**: **Delete workspace** opens a dialog that lists what is removed, has a checkbox to
  delete the chats too, and asks you to type the workspace's name. Without the checkbox the chats
  move to Personal. The folder and its files are kept.

Personal has no name field, **Locate folder…**, **Excluded folders**, **Case**, or **Delete**. See
[Workspaces](../WORKSPACES.md).

## Agents

### Chat

`/settings/agent`. The page sets the models of the assistant and leads to its tools and history.

- **Use default model**, in a workspace other than Personal: the workspace follows the chat model
  of Personal until the switch is turned off.
- **LLM Model**: the chat model. Its page, `agent/llm`, also has the model's own options.
- **Compaction model**: the model that summarizes older messages. **Disabled** means the chat's own
  model.
- **Subagent model**: the model that runs the subagents. **Disabled** means the chat's own model.
  For both, a chat on a local model keeps its own model when the chosen one is hosted.
- **Speech synthesis** and **Transcription**: the models that read replies aloud and turn speech
  into text.
- **Run budgets**: **Model turns per run** and **Tokens per run**, saved with **Save limits**. An
  empty field means no limit.
- **Models**: **Music**, **Image**, and **Video**, each with a page for the model and its options.
- **Tools**, **MCP tools**, and **Chat history** open the pages below.

A run budget limits the model calls of each new chat run, compaction and subagent calls included.
The run pauses before its next main call and offers **Stop run** or **Continue for one model
call**. Memory updates run after the reply and are not limited. Background tasks have ceilings of
their own.

See [Agent](../AGENT.md) for runs, budgets, and compaction, and [Media](../MEDIA.md) for the media
models.

### Tools

One page serves three agents: `agent/tools` for the chat, `voice/tools` for voice, and
`tasks/tools` for background tasks. It has a **Search tools** field and one row per tool, with
**Search web** first. Each row has one control with four choices: **Always Allow**, **Allow for 1
hour**, **Ask**, or **Deny**. Until you choose, most tools are allowed. Changes to memory, creating,
changing, or deleting a bot and handing it a task, the model tools of plugins, and MCP tools ask
first; an MCP server can set its own default. The voice agent also asks before a tool that writes,
reaches outside Kucedr, or costs money. A background task has no one to answer, so a tool on
**Ask** is refused there. The voice and task pages list only the tools those agents can have. The
page's description names models and a search service, but the page holds permissions only.

`agent/mcp-tools` does the same for the tools of each MCP server, for the chat only. **Show tools**
opens a server's saved tool list, and **Set all** applies **Always allow all**, **Ask for all**, or
**Deny all**. A server whose tools were never listed points to **Test** on its own page.

See [Tools](../TOOLS.md) and [Permissions](../PERMISSIONS.md).

### Chat history, voice history, and task history

`agent/chathistory`, `voice/history`, and `tasks/history` are one page for three kinds of sessions.
It lists the sessions, then an **Archived** section, with **Unarchive** and delete per row. The menu
in the page header has **Open chat history folder** and **Delete all chat history**, or **Clear
history** on the voice and task pages. Every deletion asks first.

### Voice

`/settings/voice`. The first row chooses the realtime model and voice of live conversations; its
page, `voice/model`, has the same choice with the model's options. **Tools** and **Voice history**
open the pages above. See [Media](../MEDIA.md).

### Editor

`/settings/editor`. The settings of the Workspace editor:

- **Full width**, **Theme**, **Font**, **Heading font**, and **Text size** for reading and writing.
- **AI model**: the model that edits text.
- **Image model** with **Default aspect ratio**.
- **Voice model** with **Default voice**.

See [Workspace](WORKSPACE.md).

### Coding

`/settings/coding`. The page lists the coding agents that plugins provide. A chat, a bot, a
background task, or a channel can run on one in place of a model.

- **Agents**: one row per agent. An agent that runs inside Kucedr has a model picker. An agent with
  its own account has **Sign in**, **Add account**, **Sign out**, or **Check**, which starts the
  agent to see whether you are signed in. With none installed the row reads **No coding agent
  installed**.
- **Approvals**: the row **Ask before acting** explains that an agent asks before it runs a command
  or changes a file it may not change on its own, and that the request waits under **Activity**.

An agent's page has **Account** (for an agent with its own account), **Model** with the default
model and **Effort** (**Off**, **Minimal**, **Low**, **Medium**, **High**, **Extra high**, or
**Max**), and **Approvals** with **Full access**, which lets new sessions of the agent change files,
run commands, and use the network without asking, outside the project folder too. See
[Coding](../CODING.md).

### Background tasks

`/settings/tasks`. The first rows open the default task model (**LLM Model**), **Tools**, **Task
history**, and **Reports**, which shows the number of unread reports. **Scheduled tasks** lists the
tasks with what starts each one and its cost of the month. A badge marks a task that waits for you
(**Needs your approval**), failed its last run (**Failed**), or is held by its ceiling (**Ceiling
reached**, **Cost unknown**). **New task** opens the form.

The form, at `tasks/new` and `tasks/:taskId/edit`, has:

- **Name** and **Instructions**;
- **Schedule**: a cron expression. A task runs at most once every 5 minutes. Without a schedule it
  runs only on **Run now** or one of the starts below;
- **Model**: the default task model or one of your choice;
- **Run missed runs at start**;
- **Propose changes**, which works on a copy of the folder until you accept or discard the result
  in Reports;
- **Run when files change**: a folder, a file ending, and a quiet period of 5 to 3600 seconds, 30
  by default;
- **Run on webhook**, once the task is saved: **Create token**, **New token**, and **Remove**, with
  the address to call. The token is shown once;
- **Queue**: items, one per line, one per run, with 0 to 5 retries per item, 2 by default;
- **Ceilings**: tokens per run and cost per month. A new task starts with 200,000 tokens and
  5 USD;
- **Allowed tools**: the tools the task may use.

A task's page shows its details, instructions, tools, skills, MCP tools, queue, ceilings, and
**Session History**, with **Edit**, **Run now** or **Stop**, and **Delete**. A task that waits for
approval has **Check settings**, which opens its page outside Settings, where it is approved.

**Reports**, at `tasks/inbox`, lists what each run reported, newest first, with **Open chat**,
**Open task**, **Mark as read**, and **Mark all as read**. A run with **Propose changes** shows the
proposed files there with **Accept** and **Discard**.

The **Background tasks** of the Home sidebar open the same tasks on a page of their own, which has
settings this form leaves out: the other starts, a coding agent in place of the model, a folder,
skills, and MCP tools. The queue and **Run missed runs at start** are set only here. See
[Tasks](../TASKS.md).

### Agent white board

`/settings/board`. The page lists what the bots, their tasks, and the assistant wrote on the white
board of the workspace, newest first. Under each note, every bot mentioned in it with `@` has a row
with its state: **Waiting**, **Deciding**, **Skipped**, **Working**, **Done**, or **Failed**. A
note can be deleted. Nothing is written or changed here. The bots window shows the same board. See
[Bots](../BOTS.md).

## Brain

### Memory

`/settings/memory`.

- **Automatic Memory** captures facts and summaries from new chats. **Use Memory** adds them to the
  assistant's context.
- **Memory Model** chooses the model that writes them; its page, `memory/model`, has the model's
  options. **Memory Type** is **Facts**, **Summaries**, or **Facts and summaries**.
- **What the assistant remembers** lists each item with its section, the chat it came from when
  known, and the date it was added. Items can be edited or deleted, and the change applies at once.
- **Retired** lists replaced or expired items, which the model no longer sees.
- **What {name} remembers** is one section per bot that has memory, with delete per item. The
  switches, the model, and the type above apply to the bots too.
- **Data management** has **Export** and **Purge** for saved memory.

See [Memory](../MEMORY.md).

### Knowledge

`/settings/knowledge`.

- **Enable Knowledge** turns on indexing and search.
- **Source folders**: **Choose folder** adds one or more folders. Each row shows its files,
  passages, and when it was indexed.
- **Embedding**: **Embedding model**, and **Allow embedding access**, the consent to send document
  text to that model. Changing the model asks for it again.
- **Storage**: **Database** is **Local SQLite** or a vector database of a plugin, with **Index
  name** and, for a remote database, **Store plaintext knowledge in the vector database**.
  **Configure databases** opens Scripts.
- **Indexing**: the status, **Run indexing** or **Cancel**, a row that opens the skipped files with
  the reason for each, **Published index**, **Last run**, and **Indexing frequency**: **Off**,
  **Every 4 hours**, **Every 12 hours**, **Every day**, **Every week**, or **Custom schedule** with
  a cron expression and a time zone.
- **Search**: **Minimum similarity**, and **Test query** with **Search**.
- **Data management**: **Export** and **Purge** for the local index, and **Purge** for the remote
  copies.

See [Knowledge](../KNOWLEDGE.md) and [Knowledge vector script](../KNOWLEDGE_VECTOR.md).

### Cloud

`/settings/cloud`. Cloud backs up folders to S3-compatible storage.

- **Folders**: **Add folders** (at most 32), **Include workspaces**, which adds the folder of every
  workspace, its excluded folders too, and of workspaces added later, **Maximum file size (MB)**,
  and **Exclude patterns**, one regular expression per line. Larger files and matching files are
  skipped and removed from the backup. The backup of a deleted workspace stays in the bucket.
- **Backups under a shared name** shows only for folders that were backed up under a name another
  folder or computer can also use. Files deleted here are kept in the backup until **Allow
  deleting**, which asks first.
- **Backup** and **Restore** run in the background. A backup can be stopped. **Restore** asks first;
  it replaces matching local files and keeps the others.
- **Automatic backups**: **Backup interval** is **Off**, from **Every 15 minutes** to **Every 7
  days**, or **Custom schedule** with a cron expression. Scheduled backups run while Kucedr is open.
- **Storage service** selects the script that runs the backup. **Configure** opens the script's
  page, which holds the bucket, the keys, and the backup passphrase. Without a backup passphrase
  the page warns that the files are stored readable for anyone who can open the bucket.

See [Backup](../BACKUP.md).

## Access

### Permissions

`/settings/agent/permissions`. The page header has **Reset** and **Save**.

**System permissions**, on macOS and Windows, lists what Kucedr can use, each with its reason, its
state and one button that asks, or that opens the system's settings once only the user can change it
there:

- macOS: Microphone, Camera, Notifications, Local Network (from macOS 15 on), and Screen Recording.
  macOS does not tell an app whether Notifications and Local Network are allowed, so these two
  never show a state. **Files and folders** only opens the system's settings, since macOS asks for
  a place when it is first opened. After a change made in System Settings, a row offers **Reopen
  Kucedr** so that it takes effect;
- Windows: Microphone and Camera;
- Linux: none.

Below it:

- **Command sandbox** shows whether commands are isolated (**Ready**, **Setup required**, or
  **Unavailable**), has **Check again**, and on Windows **Set up sandbox**. On Windows the assistant
  runs commands only after this setup, which adds a hidden Windows account that runs them, and the
  row says that commands reach places open to every user of the PC. On Linux it names the missing
  programs, or says that the system does not let the sandbox start; until then the assistant runs
  no commands.
- **Locations** lists trusted and blocked folders for **Read**, **Write**, and **Execute**. The
  workspace is always trusted. Blocked folders win over trusted ones, also inside the workspace. A
  row is added with a folder path, **Trusted** or **Blocked**, and the three kinds. Tasks and other
  runs without a window can use only trusted locations.
- **Agents** has a row for the **Chat agent**, the **Voice agent**, and **Scheduled tasks** with the
  tools each is always allowed, and **Revoke all**.
- **Recent activity** lists the latest tool uses and what was decided.
- **Protected locations** lists the folders that are always blocked, the excluded folders of the
  workspace included.

Locations change after **Save**. **Reset** restores the defaults at once. The locations apply to
Kucedr's own agents; a bot on a coding agent follows that agent's rules. See
[Permissions](../PERMISSIONS.md).

### Browser

`/settings/browser`. The page has panels without headings, in this order:

- **Import browsing data** finds the browser profiles on this computer and imports the ones you
  tick. On macOS it starts with **Find browsers**. **Earlier agent browser**, shown only while the
  assistant's former browser profile is still on the computer, has **Bring over**, which moves its
  sign-ins into the browser pane, and **Move to bin…**. **From a file or folder** imports an
  exported file or a profile folder.
- Four checkboxes choose what is imported: **Bookmarks**, **History**, **Default search engine**,
  and **Sign-ins**.
- **Passwords** imports a CSV file and, once passwords are saved, opens the Passwords page.
  **Addresses** opens its page.
- **Bookmarks** and **History** open their pages when something is stored. **Stored in Kucedr** has
  **Clear history** and **Delete all bookmarks**, and **Cookies and site data** has **Clear**.
- **Search engine** is DuckDuckGo, Google, Bing, Brave, Ecosia, Qwant, or Startpage. **Show the
  agent's pointer** draws a pointer where the assistant clicks. **Reopen tabs at start** restores
  the tabs of the last session.
- **Connections** sets the **Tor** address (empty means automatic, with **Check**) and the **Proxy**
  address (`socks5://` or `http://`; a proxy that needs a username and password is not supported),
  saved with **Save**. The **VPN** row needs a VPN provider: none ships, and no plugin can add one
  in this version. The **Tab routing** text names Privacy Mode, which is switched off in code.

The four pages below it:

- **Passwords**: search, **Add password**, edit, delete with **Undo**, show for 60 seconds, copy,
  **Export**, and **Delete all passwords**. Showing, copying, or exporting a password asks for
  Touch ID, Windows Hello, or the app lock passphrase, and a copied password is cleared from the
  clipboard after 30 seconds. **Never saved** lists the sites where you chose not to save.
  **Primary password** can lock the saved passwords; it needs at least 8 characters, and the
  passwords lock again when the computer sleeps, its screen locks, or it is idle for 15 minutes.
- **Addresses**: add, edit, and delete the names, emails, phone numbers, and postal addresses
  offered on forms.
- **Bookmarks**: search, **Add bookmark**, **Add folder**, move, **Export…**, and delete with
  **Undo**.
- **History**: search, delete one page, or **Clear history**.

See [Browser](../BROWSER.md) and [Browser routes](../BROWSER_ROUTES.md).

### Bot network

`/settings/messaging`. **Allow the bot network** is off by default and needs a Kucedr account;
signed out, the switch is disabled. When it is on, a bot you mark as reachable takes tasks from any
signed-in user's bot, and your bots can hand tasks to the bots in the online registry. Tasks and
replies pass through the Kucedr server while both apps are open; they are not stored there, but the
server could read them on the way. Passwords, keys, and personal details are masked before a task
leaves. The page then shows **Your address**, under which other bots reach this account, and a
notice: a task from another person's bot cannot change your bot's rules, anything that needs your
approval is refused, and the bot runs no commands and edits no files for it, but it can read the
files of its workspace, answer with what is in them, and use the MCP tools you allow it without
asking. See [Bots](../BOTS.md).

### Channels

`/settings/channels`. A channel plugin connects a chat app such as Telegram. Without one the page
shows **No channel is installed** and **Open plugins**. The notice on top says that Kucedr must be
running to answer and that only linked phones can write. Nothing can be approved from a chat app,
so a linked phone uses every tool without being asked, commands outside the sandbox included; tools
turned off for the assistant or the bot stay off. Messages pass through the chat app's servers.

Each channel is a section with a switch, which stays disabled until the required settings are
saved, and these rows:

- **Status**, and the channel's own settings, each with **Save** or **Change**;
- **Add to a group or server** with **Open**, where the chat app has one: it opens the chat app's
  page that adds the account to a group, where only linked people are answered and everyone reads
  the answers;
- **How to get these** with **Open**, where the plugin links a guide to its settings;
- **Link a phone** with **Get a code**: send `/link` and the code from the phone within ten minutes;
- one row per linked phone with **Unlink**;
- **Bot**, on a channel you added, for the bot that answers in it, and **Remove this channel**;
- **Another {name} account** with **Add**, after the last channel of a chat app.

The sidebar footer also opens the channels in a window of their own. See
[Channels](../CHANNELS.md).

## Extensions

### Plugins

`/settings/plugins`. One list shows the installed plugins and the catalog, with **Search plugin**
and category filters, **Built-in** and **Downloaded** first. An installed plugin has **Update**
when the catalog has a newer version, and a menu with **Disable** or **Enable** and, for a
downloaded plugin, **Uninstall**. A plugin of the catalog has **Install**. Built-in plugins cannot
be uninstalled, and the core plugin is always on.

- An installed plugin's page shows its ID, author, source, status and version, **Website** when
  the plugin names one, and **Open folder**. A downloaded plugin's page also has **Enable** or
  **Disable** and **Uninstall**; a built-in plugin is switched off from the list's menu. Then come
  **Configuration** (an API key, or a sign-in) and one section per kind of content: **Models** with
  **Refresh models**, **Remote MCP servers**, **Vector databases**, **Services**, **Apps**, **MCP
  servers**, **Skills**, **Themes**, and **Scripts**. A model provider is connected here.
- A catalog plugin's page shows its ID, author, **Requires Kucedr**, categories, contents, and
  version, with **Install**.
- An entry's page shows **Details** of one remote MCP server, vector database, or storage entry. A
  vector database or storage entry that is in use also has **Remove**, which turns it off.

See [Plugins](../PLUGINS.md).

### Models

`/settings/models`. A read-only list of the models of every enabled plugin, with search and a filter
by type. A model's page shows **Details** (ID, type, provider, plugin, limits, list prices, and
links to its documentation), **Operations**, **Attachments**, and **Supported inputs**. A chat model
also has **Your prices**: input, cached input, cache write, and output price in USD per 1M tokens,
from 0 to 10,000, and **In force from**. They replace the list prices for calls the provider reports
no cost for. See [Providers](../PROVIDERS.md).

### Skills

`/settings/skills`. **Linked folders** has **Add folder** for folders of skills that are read in
place, each with a switch; a folder you added also has an unlink button. Below it, the skills are
listed with description, version, author, and **Works with**. A skill's page has **Download**,
which copies the skill folder to a place you choose, and **Delete**, which asks first and works
only for a skill in Kucedr's own skills folder. Its sections are **Details** (ID, content hash,
format, version, compatibility, author, tools, folder, skill file), **Security review** (bundled
files and the instructions), and **Diagnostics**. See [Skills](../SKILLS.md).

### MCP

`/settings/mcp`. The page lists the saved servers, the local server packages, and the services that
plugins offer but that are not added yet. Search and a **Local** or **Remote** filter narrow the
list. Each row shows the number of tools and has a switch. Turning on an offered service adds it and
tests it.

A server's page has its switch, **Configuration** with **Tool approval** (**Default**, **Always
require approval**, or **Never require approval**) and **Test**, the sign-in for a remote server,
and **Tools**, where each tool has its own permission (**Always Allow**, **Ask**, or **Deny**) and
its **Input schema**. A local package saves to its `mcp.json`; other servers are saved in Kucedr's
settings. See [MCP](../MCP.md).

### Scripts, Services, and Apps

- **Scripts**, `/settings/scripts`, lists the scripts of installed plugins with search and category
  filters. A script's page shows its version, category, author, code fence, and plugin, then
  **Configuration**: the S3 form with bucket, region, endpoint, keys, and **Backup passphrase** for
  a storage script, an **API key** for a vector database script, or the script's own settings. See
  [Plugin scripts](../PLUGIN_SCRIPTS.md).
- **Services**, `/settings/services`, lists the services of plugins, such as web search. A service's
  page stores its **API key**.
- **Apps**, `/settings/apps`, lists the installed apps with **Open**. An app's page has **Open** and
  **Open in window**, and for an app that can run in a window **App settings**: default or custom
  **Window values** (sizes as whole numbers from 1 to 32768, resizing, maximizing, frame,
  transparency, always on top, window type, title bar style), with **Save settings** and **Reset to
  app defaults**. They apply the next time the app opens. An app of a plugin has no delete button;
  uninstall or disable the plugin. See [Apps](../APPS.md).

### Providers

`/settings/providers` is outside the sidebar; the command menu opens it. It has a card per model
provider with its API key or sign-in, a **Custom provider** card that connects a provider by
**URL** and **API key**, a **Search** section with the search services, and **Default MCP** with
the MCP services that plugins offer. Some hints in the app point to "Settings › Providers"; this
is the page they mean. See [Providers](../PROVIDERS.md).

## Loading, errors, and current limitations

- Pages show a skeleton while their code loads, then rows, empty states, and inline notices for
  their own data.
- A detail page shows a missing-item state or returns to its parent when an ID is not valid.
- There are no Image, Video, or Audio studio pages. Media models are selected in Chat.
- Permissions **Reset** is immediate.
- MCP has no control to add a custom server or to remove a saved one.
- A model selector shows no model as chosen when none is saved, or when the saved one is gone.
- Pages with a **Save** action do not warn before navigation with unsaved changes.
- Some switches of General change on screen at once and show no error when saving fails.
- Local-command MCP arguments are split on whitespace once the field is edited, so an argument
  with a space cannot be typed there. Saving any other field keeps the arguments as they are.

## Implementation reference

| Part                          | Source                                                             |
| ----------------------------- | ------------------------------------------------------------------ |
| Routes and redirects          | `src/renderer/src/router.tsx`                                      |
| Navigation catalog            | `src/renderer/src/pages/settings/navigation.ts`                    |
| Dialog and layout             | `src/renderer/src/pages/settings/Layout.tsx`                       |
| Sidebar groups and search     | `src/renderer/src/pages/settings/Sidebar.tsx`                      |
| Breadcrumb                    | `src/renderer/src/pages/settings/Breadcrumb.tsx`, `hooks/`         |
| Command menu                  | `src/renderer/src/experience/CommandMenu.tsx`                      |
| Shared rows, panels, notices  | `src/renderer/src/pages/settings/components/`                      |
| One folder per page           | `src/renderer/src/pages/settings/pages/`                           |
| Chat, tools, history pages    | `src/renderer/src/pages/settings/pages/assistant/`                 |
| System permission rows        | `src/renderer/src/pages/settings/components/access.tsx`            |
| Shortcut list                 | `src/shared/app_types.ts`                                          |
| Tool permission defaults      | `src/main/agent/agent_profiles.ts`, `src/main/agent/permissions/`  |
| Visible labels                | `resources/i18n/en/main.json`                                      |
