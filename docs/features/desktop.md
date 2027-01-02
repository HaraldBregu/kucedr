# Desktop and settings

## Windows and navigation

Guide: [Desktop](../ui/DESKTOP.md)

| Window             | Opens from                                                                                                                                                 | Size                                                                                                                                                                                          | On close                                                                                                      | While the app is locked                                                                 |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Start window       | At launch, until a chat provider and a chat model are saved                                                                                                | 880 × 680, fixed: not resizable, not maximizable, no full screen                                                                                                                              | Closes when the main window opens                                                                             | Shown at once, with the lock screen                                                     |
| Main window        | At launch once setup is complete; the tray icon, the Dock icon, starting Kucedr again, a notification                                                      | The size a main window had when one last closed; before any close, and after a pick under **Window size**, that preset (1200 × 800 by default); maximized again if it was; at least 650 × 600 | Hides; Kucedr keeps running                                                                                   | Stays, and its page shows the lock screen                                               |
| More main windows  | **File › New Window** (⌘⇧N / Ctrl+Shift+N); **Open in new window** in the workspace switcher and on a workspace's page in **Settings › Workspaces**        | As the main window                                                                                                                                                                            | Closes for real; chats running in it and its voice conversation stop                                          | As the main window                                                                      |
| **Bots**           | The tray item **Bots**; **Open in window** in a bot's menu                                                                                                 | 1240 × 720 centred at the first open, at least 680 × 440; its place is remembered while the app runs                                                                                          | Hides, because closing would stop its chats; closed for good after two checks 30 s apart find nothing running | Opening it shows the main window instead; an open Bots window is hidden                 |
| **Channels**       | The **Channels** button in the sidebar footer, the only way in                                                                                             | 1240 × 760 centred at every open, at least 900 × 480                                                                                                                                          | Closes; its place is not remembered                                                                           | The button shows the main window instead; an open Channels window shows the lock screen |
| **Terminal**       | The tray item **Terminal**, the only way in | 900 × 560 centred on the screen with the pointer at every open, at least 560 × 240 | Closes, and its shells run on; its place is not remembered | Has a workspace of its own, switched in its bar. With **Show on every desktop** on (off at first) it stays above other windows and is on every desktop, above full screen apps too; on Windows it only stays above |
| **Browser**        | **Open in a new window** in the browser toolbar's menu; one per workspace                                                                                  | Takes the place the browser had beside the chat, at least 480 × 400; else 1100 × 800 centred                                                                                                  | Closes, and the tabs go back beside the chat                                                                  | Its page shows the lock screen                                                          |
| Plugin app windows | **Open** on an app made to run in a window, wherever it is opened; **Open in window** on the page in **Settings › Apps** of an app that can run either way | From the app's window settings; by default 820 × 640, at least 620 × 480                                                                                                                      | Asks the app's page first, then closes; also closes when the app's page fails or crashes                      | Hidden, and shown again on unlock                                                       |

- **One running copy.** Kucedr runs once per user. Starting it again brings the running copy's window forward and hands over a `kucedr://` link given on the command line. A failed start shows the error box "Kucedr could not start". How the process and its windows are hardened is described in [Privacy](../PRIVACY.md).
- **Development runs apart.** `npm run dev` keeps its data in `~/.kucedr_debug` and uses its own Electron profile, so it can run beside the installed app, whose data is in `~/.kucedr`. A development run also shows a **Developer** menu.
- **Start window.** Opens hidden and shows only once its page knows whether setup is needed; with setup complete it never shows. The first-run steps are described in section 1 and in [First-run setup](../ui/START.md).
- **Workspace per window.** Each main window shows one workspace. The first opens on the workspace used last, **New Window** on **Personal**, and **Open in new window** on the workspace picked there. The Bots and Channels windows are bound to **Personal** and never change which workspace the next main window opens on. See [Workspaces](../WORKSPACES.md).
- **Bots window.** No pages of its own: a page asked for there opens in the main window, and a web link opens in the main chat's browser. Its content is described in [Bots](../BOTS.md).
- **Channels window.** Three parts whose widths the user drags and the app keeps: the list of channels (288 px at first, 200 to 420 px) with **New channel** at the top and **Open plugins** and **Settings** at the foot; the picked channel's **Settings** (at least 360 px); and **Session History** with that channel's chats, read only, the newest open and the older ones folded below it (40 % at first, at least 320 px). **Open plugins** and **Settings** open **Settings › Plugins** and **Settings › Channels** in the main window. With no channel plugin it shows "No channel is installed" and **Open plugins**. See [Channels](../CHANNELS.md).
- **Plugin app windows.** One window per app; a second open brings the first forward. An app can set a 48 px bar of buttons above its page, drawn from a fixed set of icons. See [Apps](../APPS.md).
- **Window frame.** The app's own windows are frameless; a plugin app window takes the frame its settings give, a system frame by default. On macOS the traffic lights stay and the windows get the system's vibrancy; on Windows and Linux the app draws **Minimize**, **Maximize** or **Restore**, and **Close**, and an **Application menu** button that opens the native menu, since a frameless window has no menu bar.
- **Window size.** **Settings › General › Window size** and **Settings › Window size** in the native menu resize the window to one of five presets (650 × 850, 900 × 700, 1000 × 700, 1200 × 800, 1440 × 900), leaving the maximized state first, and new windows open at that size. Every close of a main window then stores that window's normal size and whether it was maximized, and the next window opens that way instead.

### Navigation bar

- **Left.** On Windows and Linux the **Application menu** button. Then **Toggle Sidebar**, **Search** (opens the command menu), **Go back** and **Go forward**: at the top of the sidebar while it is open, in the bar when it is collapsed or the window is narrow. Then the crumb: **Chat** or the bot's name, and the chat's title.
- **Chat list.** With the sidebar collapsed, the **Chat** crumb opens **Chat history** with **New** and the chats of the workspace; archived chats and chats from a chat app are left out.
- **Right, in order.** **Privacy** (not on task and channel pages), the page's own buttons, **Activity**, then the right sidebar toggles. The free part of the bar drags the window.
- **Privacy.** A popover with five switches: **App lock**, **Encrypt data on this device**, **Hide personal details**, **Ask providers to keep less** (only when a provider supports it) and **Only allowed sites**, and the link **All privacy settings**. A failed save shows the reason, or "Could not save the setting." What each switch does is described in [Privacy](../PRIVACY.md).
- **Back and forward.** The buttons, ⌘[ and ⌘] on macOS, the back and forward buttons of a mouse, and a three-finger swipe on macOS go through the pages of the window. With the pointer over a browser tab, that tab goes back or forward instead.

### Sidebar and its footer

- **Width.** 360 px at first, dragged between 300 and 480 px (from 240 px in a window narrower than 1200 px) with **Resize sidebar**. The open or collapsed state and the width are kept for the next start.
- **Collapsing.** **Toggle Sidebar**, ⌘B / Ctrl+B, or the strip on the sidebar's right edge. In a window at least 1000 px wide the sidebar collapses to a 48 px rail of icons; under 1000 px it becomes a sheet that slides over the page.
- **The rail.** Icons for the workspace's avatar, **Library**, **Background tasks**, **New Chat**, **Workspace**, an open plugin app, **Terminal sessions**, the bots and the footer, each with its name as a tooltip. Up to three bots show as their avatars; with more, one button opens a card of all bots with **New bot**. **Background tasks** opens the task page; its right-click menu has **Stop all running tasks**. Chats are not in the rail. On the Workspace page the rail holds the avatar, **Back to home** and the footer.
- **Footer.** The update button when an update was found, the account menu, **Settings** (opens **Settings › General**), **Channels** (opens the Channels window), the **Kucedr usage** gauge (signed in and not local only; its tooltip shows the tokens left this month), and **New bot** while the workspace has no bot.
- **Account menu.** **Account**, **Usage**, **Cloud**, **Models**, **Apps**, **Plugins**, **Find** (the command menu, with its key), **Lock now** (only with the app lock on), **Theme** with a three-way switch, **Shortcuts**, **Get help** (the help page of the Kucedr website, in the system browser), and **Sign out** when signed in, which asks "Sign out?" first.

### Quitting, crashes and errors

- **Quit while work goes on.** When the assistant has unfinished chats, background tasks or coding sessions (those waiting for the user too) or bots are at work, quitting asks "Agents still working: {{count}}" with **Keep running in the background** (the default), **Quit anyway** and **Cancel**. With nothing unfinished the app quits without asking.
- **Keep running in the background.** Ends voice conversations, hides every window and, on macOS, the Dock icon, then looks every 5 s and quits after two looks in a row find nothing unfinished. Showing a window again keeps the app open. **Quit anyway** stops the bots' work and quits. When Kucedr opens again, bots go on where they left off, except for their work in terminals.
- **A real quit.** Closes plugin app windows, interrupts running work, stops scheduled backups and knowledge indexing, and waits for the services to finish cleaning up. When the app asks for a restart itself (**Reopen Kucedr** after a macOS permission change), it starts again after quitting.
- **Crashed pages.** A window whose page process dies reloads by itself, except when it died less than 10 s after the last reload, so a crash loop stops. A page that throws shows "Something went wrong" with **Restart App** (reloads the window), a page that fails to render shows "This page crashed" with **Try Again** and **Go Home**, and an unknown address shows "Page not found".
- **Main process errors.** An uncaught error is logged and Kucedr quits; a second fatal error or a second stop signal ends it at once. Crash dumps are kept on the device and never uploaded. The log is under `logs/` in the data folder and takes a memory sample every 30 s.

### Links into the app

Kucedr registers the scheme `kucedr://` and no file types: no document opens Kucedr by double-click.

| Link                      | What it does                                                                                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kucedr://auth/callback…` | Finishes a sign-in and shows the window                                                                                                                    |
| `kucedr://plugins/<id>`   | Opens the plugin's catalogue page `/settings/plugins/marketplace/<id>`; the id has lowercase letters, digits and single hyphens, with no query or fragment |
| `kucedr://credits…`       | Opens **Settings › Account** after a purchase                                                                                                              |

Any other `kucedr://` link is ignored, and a link longer than 4,096 characters is dropped. Links that arrive during start wait until the app is ready.

### For developers

- **Routes.** The main window uses hash routes: `/start`, `/home`, `/bots/:botId/:sessionId`, `/workspace`, `/library`, `/tasks/:taskId?/:sessionId?`, `/channels/:channelId` and `/settings/...`. `/`, `/auth`, `/setup`, `/config` and `/activity` lead to `/home`, and `/code/*` to `/workspace`. The main process opens a route in a window through `WindowChannels.openRoute`; the route name `activity` opens the Activity bell instead. Pages outside the sidebar layout, in practice the start page, fade in over 0.18 s unless the system asks for reduced motion.
- **Preload.** Pages reach the main process through 29 objects on `window`, defined in `src/preload/index.ts`; this section's are `app` (settings, theme data, updates, notifications, folders), `win` (window actions, routes, menus, confirmations) and `events` (the Activity board).
- **Internal schemes.** `local-resource://` serves workspace files and media to the app's pages, `kucedr-app://` serves a plugin app's own files, and `kucedr-script://` serves script frames. The system never hands these to Kucedr.
- See [Architecture](../ARCHITECTURE.md) for the event bus that keeps windows, menu and tray in step, and for the source map.

### Not connected

- In the collapsed rail, while the intro card **Your AI teammate** has not been dismissed, the footer shows no **New bot** button, so the rail has no way to make a first bot.
- **Terminal sessions** in the rail has a tooltip and a right-click menu only; a click folds a list that the rail does not show.

## Activity bell and command menu

Guide: [Desktop](../ui/DESKTOP.md)

### Activity bell

- **What it lists.** The **Activity** bell at the right of the navigation bar holds one list, newest first: approval requests of coding agents with **Allow** and **Deny**, coding-agent sessions, script runs, what bots ended with or asked to tell the user, and the assistant's background tasks with their last run. Tasks are described in [Background tasks](../TASKS.md), bot entries in [Bots](../BOTS.md).
- **Marks on the bell.** A ring while something runs, turning while an agent or a task works; an amber dot for a waiting approval and a dot in the accent colour for bot entries not yet seen. Closing the list marks everything in it as seen.
- **Row states.** **Running**, **Waiting for you**, **Queued**, **Done**, **Stopped** and **Failed**.
- **Header.** **Reports**, shown while there are background tasks, with the number of unread task reports, opens `/settings/tasks/inbox`. **Stop all** shows while coding sessions run, wait or are queued.
- **Rows that open in place.** A row with something to read has an arrow; a click on its heading shows the last reply in full (as Markdown, in a box up to 256 px high), and under **Items** the files and folders it names and under **Links** the websites. A website opens in Kucedr's browser, a folder in the system's file manager, a file on the Workspace page. Websites reached through a private, Tor, proxy or VPN route, pictures and videos are left out. Nothing is read before a row is opened; with nothing to show it says "This run left no report."
- **Which rows open.** Bot rows with a chat or a text, task rows whose task is not running and whose newest run has a chat, and coding-agent rows of the open workspace that changed files. Coding-agent rows list the changed files only, with no reply; the full log is in **Details**. Script rows keep their **Log** button instead, re-read every 2 s while shown. A closed task row shows up to 5 links, then "{{count}} more links".
- **Other workspaces.** Opening a chat of another workspace asks "Switch to {{name}}?" first; a bot row of another workspace shows only its stored text with **Open in {{name}}**. Work of a sealed workspace shows only while that workspace is open.
- **Size.** The list is 416 px wide and at most 75 % of the window's height. Empty: "No activity yet" and "Coding agents, scripts and scheduled tasks show up here while they run."

### The record behind the bell

The main process writes every event of tasks, bots, scripts and tool calls to `logs/events/events.jsonl` in the data folder, encrypted line by line when **Encrypt data on this device** is on; the reply of a task is left out of it. The bell reads a board built from that file.

| Limit                                                      | Value                                                                                    |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Event file                                                 | Cut back to its last 2,000 lines once it passes 1,000,000 bytes                          |
| Board                                                      | At most 200 entries, at most 100 of them for bots                                        |
| Stored detail of an entry                                  | 2,000 characters                                                                         |
| Entries still running when the app starts                  | Marked as failed                                                                         |
| Deleting or clearing a chat, deleting a workspace          | Its events leave the file and the bell; work still running keeps its entry until it ends |
| Telling a chat that its background commands or tasks ended | At most once per 60 s                                                                    |

### Command menu

- **Opening.** ⌘F / Ctrl+F (**Open command menu**), **Search** in the navigation bar, or **Find** in the account menu. It works on chat pages, the Workspace page, the Library, task and channel pages and in Settings, never on the start page. On the Workspace page the key first opens find in the open file; with the keyboard in a browser page it finds in that page.
- **Contents.** The dialog has the placeholder "Search routes and settings..." and the tabs **All**, **Files**, **Plugins**, **Apps**, **Models** and **Other**. Under **Routes**: **Home** ("Chat with Kucedr"), **Library**, **Settings** ("Configure Kucedr") and the Settings pages; **Other** holds sub-pages such as **LLM Model**, **Tools**, **Reports**, **Passwords** and **Providers**.
- **Search.** Starts at 2 characters and lists at most 50 files. Single settings such as **Language**, **Show Tray Icon**, **Theme** or **Font** appear while searching; choosing one opens its page, scrolls to the control and highlights it for 1.6 s. It does not search the text of chats.
- **Where a result goes.** A file opens `/workspace?file=<path>`, a plugin `/settings/plugins/<id>`, a model `/settings/models/<type>/<provider>/<model>`, an app opens as it declares. Empty: "No results found." or "No items in this category."

### Not connected

- **Stop all** in the bell ends coding-agent sessions only, queued ones first; bots, background tasks and scripts go on.
- The command menu has three names: the dialog is "Route search" for screen readers, the key is **Open command menu**, and the account menu says **Find**.
- The command menu has no entry for the **Chat** page (`/settings/agent`), only for its sub-pages; its routes include **Workspace** (`/workspace`), which is not a Settings page.

## Settings navigation

Guide: [Settings](../ui/SETTINGS.md)

- **A dialog over the page.** Settings opens as a large dialog over Home or the Workspace page, which stay as they were behind it. Escape, a click outside or the close button go back to where the user was; Escape in a dialog inside Settings closes only that dialog. `/settings` opens **Settings › General**.
- **Ways in.** **Settings** in the sidebar footer, the account menu, the **Kucedr usage** gauge (**Account**), **Open settings** (⌘, on macOS only), **Open chat history** (⌘D / Ctrl+D, **Settings › Chat › Chat history**), the command menu, the prompt's slash menu (**General**, **Cloud**, **Models**, **Plugins**), **Help › Keyboard shortcuts**, and pages the app opens itself, such as a plugin link.
- **Sidebar.** 26 pages in six groups. **Search settings** filters the page names only, not what is inside the pages; nothing found shows "No settings found".
- **Breadcrumb.** The first crumb, **Settings**, is a menu that jumps to any sidebar page; the crumbs after it name the sub-page, such as a plugin, a model, a workspace or a coding agent.
- **Saving.** Switches, selects, sliders and model pickers save at once. Memory settings are written 400 ms after the last change. Forms with a button of their own: **Save** and **Reset** for the folder list on **Permissions**, **Save limits** for run budgets on **Chat**, **Save** in the task form, the workspace name, the browser connections, provider and service keys and the MCP server form, **Save** and **Remove** for own model prices, **Save settings** for an app's window values. Deleting or restoring asks first. Success notices disappear after 5 s.
- **Links.** A web link inside Settings or on the start page opens in the system browser; elsewhere in the app it opens in Kucedr's browser.
- **Unknown addresses.** A path under `/settings` that does not exist shows "Page not found".

### Settings pages

| Group              | Page                  | Route                         | What it holds                                                                                                                                                                        | Guide                                       |
| ------------------ | --------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| (no heading)       | **Account**           | `/settings/account`           | Sign-in, plan and monthly tokens, credits, sign-out; an activity heatmap from the app's logs, shown without an account too                                                           | [Account](../CLOUD.md)                      |
|                    | **Usage**             | `/settings/usage`             | Model costs of the workspace by month, provider and chat, with a CSV export                                                                                                          | [Settings](../ui/SETTINGS.md)               |
|                    | **Privacy**           | `/settings/privacy`           | App lock, encryption on the device, hidden personal details and terms, **Ask providers to keep less**, where data goes, allowed sites for commands, storage use, clean-up and export | [Privacy](../PRIVACY.md)                    |
| **App**            | **General**           | `/settings/general`           | Information, behaviour, window size, language, sizes, fonts, themes, media tests, data folders, legal links                                                                          | Application preferences, below              |
|                    | **Shortcuts**         | `/settings/shortcuts`         | The list of keyboard shortcuts                                                                                                                                                       | Tray, native menus, and shortcuts, below    |
|                    | **Workspaces**        | `/settings/workspaces`        | All workspaces; per workspace its name, picture, folder, excluded folders, sealed case, browser connection, window actions and deletion                                              | [Workspaces](../WORKSPACES.md)              |
| **Agents**         | **Chat**              | `/settings/agent`             | The main assistant's models (chat, compaction, subagent, speech, transcription, music, image, video), run budgets, and the doors to **Tools**, **MCP tools** and **Chat history**    | [Agent runtime](../AGENT.md)                |
|                    | **Voice**             | `/settings/voice`             | The realtime voice model, its **Tools** and **Voice history**                                                                                                                        | [Voice and media](../MEDIA.md)              |
|                    | **Editor**            | `/settings/editor`            | Reading options and AI models of the workspace editor                                                                                                                                | [Workspace page](../ui/WORKSPACE.md)        |
|                    | **Coding**            | `/settings/coding`            | Coding agents from plugins: sign-in, model, effort, **Full access**                                                                                                                  | [Coding agents](../CODING.md)               |
|                    | **Background tasks**  | `/settings/tasks`             | The assistant's background tasks: default model, tools, task form, details, **Task history** and **Reports**                                                                         | [Background tasks](../TASKS.md)             |
|                    | **Agent white board** | `/settings/board`             | The workspace's shared board: notes that bots, their tasks and the main assistant write, with the state of each bot mentioned with @; notes can be deleted, not written here         | [Bots](../BOTS.md)                          |
| **Brain**          | **Memory**            | `/settings/memory`            | Automatic memory, the memory model and type, what the assistant and each bot remember                                                                                                | [Memory](../MEMORY.md)                      |
|                    | **Knowledge**         | `/settings/knowledge`         | Source folders, embedding model, index storage, indexing schedule, a test search                                                                                                     | [Knowledge](../KNOWLEDGE.md)                |
|                    | **Cloud**             | `/settings/cloud`             | Folder backup to S3-compatible storage, restore and schedule                                                                                                                         | [Backup](../BACKUP.md)                      |
| **Access**         | **Permissions**       | `/settings/agent/permissions` | System permissions, command sandbox, trusted and blocked folders, what each agent may always do, recent decisions, protected locations                                               | [Permissions](../PERMISSIONS.md)            |
|                    | **Browser**           | `/settings/browser`           | Import from other browsers, passwords, addresses, bookmarks, history, search engine, Tor, proxy and VPN connections                                                                  | [Browser](../BROWSER.md)                    |
|                    | **Bot network**       | `/settings/messaging`         | One switch for exchanging tasks with other people's bots through the Kucedr account                                                                                                  | [Bots](../BOTS.md)                          |
|                    | **Channels**          | `/settings/channels`          | Chat-app channels from plugins: switches, settings, bots                                                                                                                             | [Channels](../CHANNELS.md)                  |
| **Extensions**     | **Plugins**           | `/settings/plugins`           | Installed plugins and the catalogue                                                                                                                                                  | [Plugins](../PLUGINS.md)                    |
|                    | **Models**            | `/settings/models`            | The models of enabled plugins, read only, with a place for own prices                                                                                                                | [Providers](../PROVIDERS.md)                |
|                    | **Skills**            | `/settings/skills`            | Installed skills and linked skill folders                                                                                                                                            | [Skills](../SKILLS.md)                      |
|                    | **MCP**               | `/settings/mcp`               | MCP servers, a switch each, their configuration and tools                                                                                                                            | [MCP servers](../MCP.md)                    |
|                    | **Scripts**           | `/settings/scripts`           | Scripts from plugins; also where storage buckets and vector database keys are entered                                                                                                | [Plugin scripts](../PLUGIN_SCRIPTS.md)      |
|                    | **Services**          | `/settings/services`          | Web search services from plugins and their API keys                                                                                                                                  | [Provider plugins](../plugins/providers.md) |
|                    | **Apps**              | `/settings/apps`              | Installed apps, opening them, their window values                                                                                                                                    | [Apps](../APPS.md)                          |
| Not in the sidebar | **Providers**         | `/settings/providers`         | API keys and sign-ins of model providers, the custom provider, search provider keys; reached through the command menu or its address                                                 | [Providers](../PROVIDERS.md)                |

### Sub-pages

| Page                                | Sub-pages                                                                                                                                                                                                                         |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Chat**                            | `/settings/agent/llm` (**LLM Model**), `/compaction` (**Compaction model**), `/voice` (**Speech synthesis**), `/music`, `/image`, `/video`, `/tools` (**Tools**), `/mcp-tools` (**MCP tools**), `/chathistory` (**Chat history**) |
| **Voice**                           | `/settings/voice/model`, `/tools`, `/history` (**Voice history**)                                                                                                                                                                 |
| **Background tasks**                | `/settings/tasks/llm`, `/new` (**New task**), `/:taskId/edit` (**Edit task**), `/:taskId/detail`, `/history` (**Task history**), `/inbox` (**Reports**), `/tools`                                                                 |
| **General**                         | `/settings/general/media/microphone`, `/camera`, `/screen`                                                                                                                                                                        |
| **Memory**, **Knowledge**           | `/settings/memory/model` (**Memory Model**), `/settings/knowledge/skipped`                                                                                                                                                        |
| **Browser**                         | `/settings/browser/passwords`, `/addresses`, `/bookmarks`, `/history`                                                                                                                                                             |
| **Workspaces**, **Coding**          | `/settings/workspaces/:workspaceId`, `/settings/coding/:harnessId`                                                                                                                                                                |
| **Plugins**                         | `/settings/plugins/:pluginId` (installed), `/marketplace/:pluginId` (catalogue), `/:kind/:providerId/:entryId` (one entry of a plugin)                                                                                            |
| **Models**, **Skills**, **MCP**     | `/settings/models/:type/:providerId/:modelId`, `/settings/skills/skilldetails/:skillId`, `/settings/mcp/:mcpServerId`                                                                                                             |
| **Scripts**, **Services**, **Apps** | `/settings/scripts/:scriptName`, `/settings/services/:providerId/:serviceId`, `/settings/apps/:appId`                                                                                                                             |

### Older addresses

| Address under `/settings`                                  | Opens                                                                                                     |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `storage`                                                  | `/settings/cloud`                                                                                         |
| `knowledge-base`, `agent/rag`, `agent/knowledge-base`      | `/settings/knowledge`                                                                                     |
| `voice/permissions`, `tasks/permissions`, `agent/policies` | `/settings/agent/permissions`                                                                             |
| `transcribe`, `speech-to-text`                             | `/settings/agent`                                                                                         |
| `agent/skills/*`, `agent/tasks/*`, `agent/mcp/*`           | The same path under `/settings/skills`, `/settings/tasks`, `/settings/mcp`                                |
| `apps/appdetails/:appId`                                   | `/settings/apps/:appId`                                                                                   |
| `workspace`                                                | `/workspace`, the Workspace page                                                                          |
| `model-services/:serviceId/details/*`                      | `/settings/agent` (with `/chathistory` kept) for the assistant; `/settings/general` for any other service |
| `general/media/<unknown>`                                  | `/settings/general`                                                                                       |

### Not connected

- The **Providers** page is in no sidebar group and no page links to it, yet some texts point to it: "Settings → Providers → Models" (Knowledge), "Settings > Providers" (Coding), and the account menu's summary line "Account, Cloud, Providers etc".
- One page, three names: **MCP** in the sidebar, **MCP Servers** in the breadcrumb and the command menu, "MCP servers" as its heading.
- The **Tools** pages of **Chat**, **Voice** and **Background tasks** say "Configure the models and search service available to agent tools." but hold tool permissions only.
- No Settings page has a Privacy Mode control: it is switched off in code. **Settings › Browser › Tab routing** still names it.

## Application preferences

Guide: [Settings](../ui/SETTINGS.md) · [Desktop](../ui/DESKTOP.md)

**Settings › General** (`/settings/general`) holds the app-wide preferences. Each control saves at once and reaches every open window.

| Section                           | Row                                                                                                 | Choices                                                                      | Default                                | Also in the native menu                                   |
| --------------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------- | --------------------------------------------------------- |
| **Information**                   | **Name**, **Version**                                                                               | Read only: Kucedr, 1.4.0                                                     |                                        |                                                           |
|                                   | **Updates**                                                                                         | **Stable**, **Beta**, **Off**                                                | Stable                                 |                                                           |
| **Application Behavior**          | **Sound feedback**                                                                                  | On, off                                                                      | Off                                    | **Settings › Sound feedback**                             |
|                                   | **Notifications**                                                                                   | On, off                                                                      | On for Windows and Linux, off on macOS |                                                           |
|                                   | **Show Tray Icon**                                                                                  | On, off                                                                      | On                                     | **Settings › Menu bar**                                   |
|                                   | **Bots window on every desktop** | On, off | Off | The pin in the Bots window |
|                                   | **Terminal window on every desktop** | On, off | Off | The pin in the Terminal window |
|                                   | **Keep Computer Active**                                                                            | On, off                                                                      | Off                                    | **Settings › Keep awake**                                 |
|                                   | **Get help**                                                                                        | Opens the help page of the Kucedr website                                    |                                        |                                                           |
| **Layout**                        | **Window size**                                                                                     | 650 × 850, 900 × 700, 1000 × 700, 1200 × 800, 1440 × 900                     | 1200 × 800                             | **Settings › Window size**                                |
| **Appearance theme**              | **Language**                                                                                        | **English**, **Italiano**                                                    | English                                | **Settings › Language**                                   |
|                                   | **Interface size**                                                                                  | 100, 110, 125, 150, 175, 200 %                                               | 100 %                                  | **View › Actual Size**, **Zoom In**, **Zoom Out**         |
|                                   | **Chat text size**                                                                                  | Extra Small 13 px, Small 14 px, Medium 16 px, Large 18 px, Extra Large 20 px | Medium                                 | **Settings › Chat text size**                             |
|                                   | **Full width chat**                                                                                 | On, off                                                                      | Off                                    | **Settings › Full width chat**                            |
|                                   | **Chat outline**                                                                                    | On, off                                                                      | On                                     |                                                           |
|                                   | **Font**                                                                                            | **Inter**, **Atkinson**, **System**                                          | Inter                                  | **Settings › Font**                                       |
|                                   | **Icon stroke**                                                                                     | 0.5 to 3, in steps of 0.25                                                   | 1                                      |                                                           |
|                                   | **Appearance theme**                                                                                | **Default** and the themes of enabled plugins, shown as "theme · plugin"     | Default                                |                                                           |
|                                   | **Theme**                                                                                           | **System**, **Light**, **Dark**                                              | Dark                                   | **Settings › Theme**; also the switch in the account menu |
|                                   | **Sidebar translucency** (macOS only)                                                               | On, off                                                                      | Off                                    |                                                           |
| **Microphone, camera and screen** | **Microphone**, **Camera**, **Screen**                                                              | Each opens a page with a recording test                                      |                                        | **Settings › Microphone** picks the input                 |
| **Data**                          | **Application Data**, **Data Folder**                                                               | **Open Folder**                                                              |                                        | **Settings › Open app data folder**, **Open data folder** |
| **Information**                   | **Terms of Service**, **Privacy Policy**, **License**, **Third-Party Notices**, **Security Policy** | Open in the system browser                                                   |                                        |                                                           |

- **Updates.** The channel decides which releases the app looks for; see Updates and notifications below.
- **Interface size.** Zooms every window of the app, text, icons and controls together, and never below 100 %. While a browser tab or a terminal has the keyboard, the same keys zoom that page or change the terminal's text size instead.
- **Chat options.** **Chat text size** sets the size of chat messages only. **Full width chat** lets messages and the prompt fill the chat area; **Chat outline** shows an outline of the user's messages at the left of the chat to jump between them. See section 1.
- **Font.** For the chat, formatted text and the sidebar. **Inter** and **Atkinson** (Atkinson Hyperlegible) ship with the app; **System** follows the theme's font. The workspace editor has fonts of its own under **Settings › Editor**.
- **Icon stroke.** The line width of every icon in the app.
- **Theme.** **System** follows the operating system's light or dark mode as it changes. A plugin theme from **Appearance theme** is laid over the default colours, in a light and a dark version; see [Themes](../plugins/themes.md).
- **Sidebar translucency.** On macOS, lets the desktop show softly through the sidebar.
- **Sound feedback.** Short sounds for navigation, sending, the assistant starting, each tool call and the reply; see the media settings in section 4.
- **Microphone, camera and screen.** Three test pages that record a short sample and play it back, with the system permission for that device; the microphone page also picks the input and the dictation language. See [Voice and media](../MEDIA.md) and [Permissions](../PERMISSIONS.md).
- **Data folders.** **Data Folder** opens `~/.kucedr` (`~/.kucedr_debug` in a development run), creating it when missing. **Application Data** opens Electron's profile folder, which holds the browser data of the app's pages.

### Where these settings are kept

- All of them are in `settings/app.json` in the data folder. The app keeps a copy of the language, theme, chat text size, font and icon stroke in its page storage to draw the first frame in the right look.
- A settings file that is not a JSON object is set aside and the defaults are used, so the app still starts; a value of the wrong type reads as its default.
- The sidebar's state and width and the time the Activity bell was last seen are kept in page storage only.

### Not connected

- **Application Data** says "Folder where Kucedr stores application settings and logs", but the settings and the logs are in the **Data Folder**; the button opens the browser profile.
- **Window size** says "Resize this window and use the selected size for new windows." New windows use it only until a main window is closed; from then on they open at the size that window had.
- **Theme** starts at **Dark** and **Language** at English, whatever the system uses.
- The page has two sections titled **Information**, and the section **Appearance theme** contains a row of the same name, for plugin themes.

## Tray, native menus, and shortcuts

Guide: [Desktop](../ui/DESKTOP.md)

### Tray icon

- **Where.** In the macOS menu bar, the Windows notification area or the Linux tray, with the tooltip "Kucedr". **Show Tray Icon** in **Settings › General** and **Menu bar** in the native **Settings** menu are the same switch; turning it off removes the icon.
- **Click.** Shows or hides all main windows, and opens one when none exists.
- **Right-click menu.** **Bots** (the Bots window), **Terminal** (the Terminal window), **Microphone** with **System default** and every input device, **Settings** with ticks for **Bots window on every desktop** and **Terminal window on every desktop** and **All settings…**, and **Quit**. The device list is read again each time the menu opens.

### Application menu

On macOS it is the menu bar; on Windows and Linux the **Application menu** button in the navigation bar opens it.

| Menu                                  | Items                                                                                                                                                                                                                                                          |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kucedr (macOS only)                   | **About**, **Services**, **Hide**, **Hide Others**, **Show All**, **Quit**                                                                                                                                                                                     |
| **File**                              | **New Window** (⌘⇧N / Ctrl+Shift+N); **Lock Now** (⌘⇧L / Ctrl+Shift+L, only when the app lock is set up); **Close** on macOS, **Quit** (Ctrl+Q) elsewhere                                                                                                      |
| **Workspace**                         | **Personal** and every workspace, ticked for the focused window; disabled while no main window has the focus                                                                                                                                                   |
| **Edit**                              | **Undo**, **Redo**, **Cut**, **Copy**, **Paste**, **Select All**                                                                                                                                                                                               |
| **View**                              | **Back** (⌘[) and **Forward** (⌘]) on macOS only; **Reload**, **Force Reload**; **Actual Size** (⌘0), **Zoom In** (⌘+, also ⌘=), **Zoom Out** (⌘−); **Toggle Full Screen** on Windows and Linux                                                                |
| **Browser**                           | **New tab**, **Reopen closed tab**, **Go to the address bar**, **Find in page**, **Next match**, **Previous match**, **Bookmark this page**, **Save page as…**, **Print…**, **Developer tools**; enabled while a main window or a Browser window has the focus |
| **Settings**                          | **Open app data folder**, **Open data folder**, **Menu bar**, **Bots window on every desktop**, **Terminal window on every desktop**, **Keep awake**, **Sound feedback**, **Microphone**, **Theme**, **Font**, **Chat text size**, **Full width chat**, **Window size**, **Language**                                                  |
| **Window**                            | **Minimize**; **Bring All to Front** on macOS, **Close** elsewhere                                                                                                                                                                                             |
| **Help**                              | **Keyboard shortcuts** (opens **Settings › Shortcuts**)                                                                                                                                                                                                        |
| **Developer** (development runs only) | **Language**, **Show Console** (⌘⇧I / Ctrl+Shift+I), **Reload** (⌘R / Ctrl+R)                                                                                                                                                                                  |

- While a browser tab has the keyboard, the zoom items and **Back** and **Forward** act on that page. The menu follows the language and the list of workspaces as they change.
- **Notifications**, **Chat outline**, **Icon stroke**, **Appearance theme**, **Sidebar translucency** and the update channel are only in **Settings › General**.

### Right-click menus and confirmations

- **Text.** In a text field: **Undo**, **Redo**, **Cut**, **Copy**, **Paste**, **Select All**; on selected text elsewhere: **Copy** and **Select All**. In a PDF on the Workspace page, **Copy Path** is added.
- **Lists.** The right-click menus of chats, files, bots and other rows are native menus, with **Copy** on top when text is selected. A menu takes at most 1,000 items, each label at most 120 characters.
- **Confirmations.** Signing out, some deletions and switching workspace ask in a native dialog, for example "Sign out?" and "Switch to {{name}}?".

### Keyboard shortcuts

**Settings › Shortcuts** (`/settings/shortcuts`; also **Help › Keyboard shortcuts** and **Shortcuts** in the account menu) lists 74 shortcuts in five groups: **Application** (9), **Chat** (4), **Workspace editor** (19), **Browser** (21) and **Terminal** (21). A shortcut with no key on the user's system is left out, so Windows and Linux show 71: **Open settings**, **Go back** and **Go forward** have keys on macOS only. The **Chat** keys are listed under Chat input in section 1, and the editor, browser and terminal keys in section 5.

| Application shortcut  | macOS        | Windows and Linux                |
| --------------------- | ------------ | -------------------------------- |
| **Open command menu** | ⌘F           | Ctrl+F                           |
| **Open settings**     | ⌘,           | none                             |
| **Open a new window** | ⌘⇧N          | Ctrl+Shift+N                     |
| **Lock the app**      | ⌘⇧L          | Ctrl+Shift+L                     |
| **Reset zoom**        | ⌘0           | Ctrl+0                           |
| **Zoom in**           | ⌘+ (also ⌘=) | Ctrl++                           |
| **Zoom out**          | ⌘−           | Ctrl+-                           |
| **Go back**           | ⌘[           | none; the mouse's back button    |
| **Go forward**        | ⌘]           | none; the mouse's forward button |

- **Also.** ⌘B / Ctrl+B shows or hides the sidebar, and Ctrl+Q quits on Windows and Linux.
- **Same key, other place.** What a key does depends on where the keyboard is: ⌘F opens the command menu, finds in a browser page, in a terminal or in the open workspace file; ⌘D opens chat history, bookmarks a page or splits a terminal; ⌘S saves a file or a page; ⌘K inserts a link or clears a terminal.
- **Terminals keep their keys.** While a terminal has the keyboard, on macOS ⌘F, ⌘D and ⌘⇧D go to the terminal; on Windows and Linux the command menu and chat keys are all left to it, since Ctrl with a letter belongs to the program in it.

### Not connected

- Shortcuts cannot be changed: **Settings › Shortcuts** is a list, with no editor.
- ⌘B / Ctrl+B is not on **Settings › Shortcuts**.
- Closing the main window hides it even when **Show Tray Icon** is off. On Windows and Linux it then comes back only by starting Kucedr again or by clicking a notification.
- One switch, two names: **Show Tray Icon** and **Menu bar**; **Keep Computer Active** and **Keep awake**.

## Updates and notifications

Guide: [Desktop](../ui/DESKTOP.md)

### Updates

- **Checks.** Only an installed (packaged) app looks for updates, on the GitHub releases of the public repository. The first check runs when the main window opens, then every 4 hours; changing **Updates** checks again at once. **Beta** includes pre-releases, **Off** sends no request. Releases are published as pre-releases, so **Stable** is offered a new version only once that mark is taken off on GitHub (see section 8). Nothing is downloaded on its own. The installation ID that the update library would send is replaced by a fixed value of zeros, so a check does not identify the installation.
- **Installing.** A found update shows **Update to {{version}}** in the sidebar footer (an icon in the collapsed rail). On Linux a click downloads the update, installs it and restarts ("Updating…"). On macOS and Windows a click opens that version's release page on GitHub in the system browser, because those builds are not signed and cannot install themselves. A failure shows "The update could not be installed. Try again later."
- **Builds.** The package formats per system are listed in section 8; how a release is made is in [Releasing](../RELEASING.md).

### Notifications

- **Switch.** **Notifications** in **Settings › General** ("Notify when a reply is ready, a chat needs you, or a task finishes."). On macOS it starts off; turning it on shows "Notifications are on.", which makes macOS ask for permission.

| When                                                                                                                                                                                  | Text                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| A reply of a chat ends, or fails or times out                                                                                                                                         | "Reply ready", "Reply failed"                                                                              |
| A chat waits for an approval or has a question                                                                                                                                        | "Needs your approval", "Has a question"                                                                    |
| A background task ends                                                                                                                                                                | "Task finished", "Task failed"                                                                             |
| A bot uses its `notify` tool                                                                                                                                                          | The bot's message; "A bot has something for you" while the app is locked or the workspace is a sealed case |
| Another user's bot sends a task over the bot network                                                                                                                                  | "{{bot}} got a task from another user's bot"                                                               |
| A terminal command ends while the user is elsewhere, a workspace file could not be saved, or a copy or move of files to another workspace ends after the user left the Workspace page | A short line under the app's name, at most 200 characters; see section 5                                   |

- **Title.** The chat's or task's title, or the bot's name for a bot's notice, then " · " and the workspace's name; only the app's name while the app is locked or the workspace is a sealed case, and for an anonymous chat.
- **When it stays quiet.** A stopped run tells nothing. A bot's background work that ended well tells nothing and is listed in the Activity bell; its failures and questions still notify. A reply that reached the phone through a chat app tells nothing on the desktop. No notification appears for a chat the focused window shows.
- **One per chat.** A new notification of a chat replaces the old one, and it closes when the chat is viewed. The app icon's badge counts the chats with a notification shown, where the system supports badges (the macOS Dock).
- **Click.** Brings a main window forward and opens the chat or the task's page.
- There is no choice per kind of event, no sound choice and no do-not-disturb setting.

### Keeping the computer awake

- **Keep Computer Active** ("Keep the computer and display awake while Kucedr is running") stops the computer and the display from going to sleep while Kucedr runs; it is released at quit.
- Without the switch, the computer, not the display, stays awake while a bot works and while the app runs hidden after **Keep running in the background**. A closed lid still puts a Mac to sleep.

### Not connected

- **Update to {{version}}** installs nothing on macOS and Windows: it opens a web page. There is no button to check now and no view of the release notes.
- A click on a notification does nothing when every window is closed.

## Languages and accessibility

Guide: [Desktop](../ui/DESKTOP.md)

### Languages

- **Choice.** **Language** in **Settings › General** ("Choose the display language for the application.") and **Settings › Language** in the native menu: **English** or **Italiano**. The interface, the native menus, the tray menu, dialogs, notifications and the main process's messages all follow it; the menus are rebuilt when it changes.
- **Texts.** `resources/i18n/<language>/main.json` (5,911 strings in 78 groups), `menu.json` (77) and `tray.json` (9); the Italian files have the same keys as the English ones. The Windows installer offers English and Italian.
- **System prompts on macOS.** The texts macOS shows when it asks for a permission are translated into Italian in `resources/it.lproj/InfoPlist.strings` (15 texts). They follow the system's language, not the app's.
- **No other languages.** Plugins cannot add a language; [Languages from plugins](../TRANSLATIONS.md) is a dated plan.

### Accessibility

- **Follows the system.** Kucedr has no accessibility page. With high contrast on in the system, a stronger palette for borders, rings and muted text is laid over the default colours, light or dark (a plugin theme that sets the same colours still wins); with forced colours, focus is outlined in the system's highlight colour. With reduced motion, animations and transitions are cut to almost nothing and the start page does not fade in.
- **Keyboard.** Every control focused from the keyboard shows a 2 px outline (1 px on text fields). A hidden **Skip to content** button comes first in the tab order and shows on keyboard focus. Panel dividers are separators that move 8 px per arrow key.
- **Screen readers.** Icon buttons carry names, the theme switch says which mode is pressed, and status texts are announced as they change; the permission card is announced at once as an alert.
- **Related settings.** **Interface size**, **Chat text size**, the **Atkinson** font (Atkinson Hyperlegible) and **Icon stroke** in **Settings › General**.

### Not connected

- When the system reports a screen reader, the app only writes it to the log; nothing in the interface changes.
- The app has no contrast or motion setting of its own; both come from the operating system.
