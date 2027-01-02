# Desktop shell

The desktop shell is everything around the chat: the windows Kucedr opens, the bar at the top of each one, the frame of the sidebar, the Activity bell, the command menu, the tray icon, the native menus and the keyboard shortcuts. It also covers what the app does as a whole: updates, notifications, keeping the computer awake, quitting, recovery after a crash, and its look and language. Every user meets it. Developers find the files behind it at the end of the page.

What the pages inside the windows hold is described in [Start](START.md), [Home](HOME.md), [Workspace](WORKSPACE.md) and [Settings](SETTINGS.md).

## What you get

- One running copy of Kucedr with several kinds of window: main windows that each show one workspace, a Bots window, a Channels window, a Browser window per workspace, and windows for plugin apps.
- A navigation bar with back and forward, the chat title, the **Privacy** button and the **Activity** bell, and a sidebar that collapses to a rail of icons.
- A command menu that finds pages, single settings, files, plugins, apps and models.
- A tray or menu bar icon, native menus, and 74 keyboard shortcuts that are fixed.
- Update checks against the releases on GitHub, desktop notifications, a keep-awake switch, and a quit dialog that lets unfinished work end with the app hidden.
- Appearance settings: language, theme, interface size, chat text size, font, icon stroke and sounds.

## Windows

Only one copy of Kucedr runs per user. Starting it again brings a window of the running copy forward. Kucedr's own windows are frameless and draw their own top bar. On macOS the native traffic lights stay at the top left. On Windows and Linux the bar ends with **Minimize**, **Maximize** or **Restore**, and **Close**, and a main window starts with an **Application menu** button that pops up the native menu.

| Window               | Opens from                                                                                            | First size (smallest size)                                           | Closing it                                               |
| -------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------- |
| Start window         | Launch, until setup is complete (see [Start](START.md))                                               | 880 × 680, fixed                                                     | Closes. Kucedr keeps running.                            |
| Main window          | Launch, the tray icon, the Dock icon, a notification, starting Kucedr again                           | **Window size** or the size used last (650 × 600)                    | Hides. Kucedr keeps running.                             |
| Further main windows | **File › New Window**, **Open in new window**                                                         | As the main window                                                   | Closes.                                                  |
| **Bots**             | Tray menu **Bots**; **Open in window** in the right-click menu of the **Bots** heading in the sidebar | 1240 × 720 (680 × 440)                                               | Hides, then closes by itself when nothing goes on in it. |
| **Channels**         | The **Channels** button in the sidebar footer                                                         | 1240 × 760 (900 × 480)                                               | Closes.                                                  |
| **Terminal**         | Tray menu **Terminal**                                                                                | 900 × 560 (560 × 240)                                                | Closes. Its shells run on.                               |
| **Browser**          | **Open in a new window** in the browser's toolbar                                                     | The place the browser had beside the chat, or 1100 × 800 (480 × 400) | Closes and puts the tabs back beside the chat.           |
| Plugin app window    | Opening an app that runs in a window                                                                  | Set by the app; 820 × 640 (620 × 480) when it sets nothing           | Closes once the app's page agrees.                       |

While the app is locked, the Bots window and the plugin app windows are hidden and every other window shows only the lock screen. Opening the Bots, Channels or Terminal window then shows the main window instead. See [Privacy](../PRIVACY.md).

### Main windows and workspaces

The first main window only hides when you close it, so chats, bots and tasks go on. It comes back with a click on the tray icon, on the Dock icon (macOS) or on a notification, or when you start Kucedr again. This does not depend on **Show Tray Icon**: with the icon off on Windows or Linux, start Kucedr again to get the window back.

Every main window shows one workspace. The first one opens on the workspace used last. **File › New Window** opens a further main window on **Personal**. **Open in new window**, in the workspace menu at the top of the sidebar and on a workspace's page under **Settings › Workspaces**, opens one on the workspace you pick. The native **Workspace** menu switches the focused window to another workspace. Further main windows close for real, and the browser tabs shown in them are taken off the window first. While the start window is open, **New Window** only brings the start window forward. See [Workspaces](../WORKSPACES.md).

A new main window takes the width, height and maximized state a main window had when one was last closed. **Window size** (**Settings › General**, also in the native **Settings** menu) offers 650×850, 900×700, 1000×700, 1200×800 (the default) and 1440×900. Picking one resizes the current window and sets the size of the next windows.

### Bots window

The Bots window is for talking to bots without the main window. Its left column (288 px) lists the bots of every workspace that has bots, grouped by workspace, with a search field and **New bot**. The middle shows the chat with the chosen bot, and the right a few details of it, which **Toggle bot sidebar** hides. The first row under each workspace is **Agent white board**: it shows that workspace's board in place of a chat. The row is hidden while you search. Opening a bot or a board moves the window to that workspace. See [Bots](../BOTS.md).

The window has no pages of its own. **Settings** at the bottom of the list, and any page asked for in a chat there, opens in the main window, and web links open in the main chat's browser.

Closing the window only hides it, because closing a window cancels the chats that run in it. It is checked every 30 seconds and closed for good after two checks in a row find nothing going on: no chat running, no sound playing, no terminal open in it. It reopens on the bot and chat used last and, as long as Kucedr keeps running, at the place and size it had.

### Channels window

The Channels window shows every chat-app channel on the left, the settings of the picked one in the middle (**Settings**) and its chats, read only, on the right (**Session History**). The dividers between the three parts can be dragged and their places are kept: the list is 288 px wide at first (200 to 420 px), the settings at least 360 px, the chats 40 % of the window at first and at least 320 px. The **New channel** button (+) adds **Another {{name}} account** of a chat app. At the bottom of the list, **Open plugins** and **Settings** open the plugin list and **Settings › Channels** in the main window. With no channel plugin installed the window shows **No channel is installed** and **Open plugins**.

There is one Channels window. It opens centred at its first size every time, and it is bound to **Personal**. The sidebar button is the only way in. See [Channels](../CHANNELS.md).

### Browser window and plugin app windows

The browser beside the chat can move into a window of its own, titled **Browser**, one per workspace. **Move back beside the chat** in that window, or closing it, puts the tabs back. See [Browser](../BROWSER.md).

An app from a plugin that runs in a window gets one window per app; opening it again brings that window forward. Its size, frame and other window values come from the app or from **Settings › Apps**; without them it has the system's own frame. The app can show a bar 48 px high with up to 6 buttons on each side. See [Apps](../APPS.md).

## Navigation bar

The bar at the top of a main window holds, from the left:

- On Windows and Linux, **Application menu**.
- **Toggle Sidebar**, **Search** (opens the command menu), **Go back** and **Go forward**. While the sidebar is open these four sit in the sidebar's own header.
- On a chat page, **Chat** or the bot's name, then the chat's title. While the sidebar is collapsed, **Chat** is a menu titled **Chat history** with **New** and the chats; archived chats and chats from chat apps are left out.
- At the right: **Privacy** (not on task and channel pages), the buttons of the page, **Activity**, the page's sidebar toggles and, on Windows and Linux, the window controls.

The empty part of the bar drags the window. **Privacy** opens quick switches for **App lock**, **Encrypt data on this device**, **Hide personal details**, **Ask providers to keep less** (only when a provider supports it) and **Only allowed sites**, with a link **All privacy settings**; see [Privacy](../PRIVACY.md).

Back and forward also answer to ⌘[ and ⌘] on macOS, to the back and forward buttons of a mouse, and to a three-finger swipe on macOS. With the pointer over a browser tab, that tab goes back or forward instead of the app.

## Sidebar

The frame of the left sidebar is the same on the chat pages and on the Workspace page; what the chat sidebar lists is in [Home](HOME.md).

- **Open.** 360 px wide at first, between 300 px (240 px in a window narrower than 1200 px) and 480 px. Drag the divider, or focus it and use the arrow keys (8 px a step; Home and End jump to the narrowest and widest).
- **Collapsed.** In a window at least 1000 px wide, **Toggle Sidebar**, ⌘B / Ctrl+B or a click on the right edge of the rail switches between the open sidebar and a rail of icons 48 px wide. On the chat pages the rail holds, from the top, the workspace's avatar (its menu opens to the right), **Library**, **New Chat**, **Terminal**, **Workspace** and the open plugin app if there is one; at the bottom **Background tasks**, the bots and the footer buttons. Chats are not in the rail: the **Chat** menu of the navigation bar lists them. Up to three bots show as their avatars; with more, or with the Bots section folded, one button opens a card with all of them. Pointing at **Background tasks** opens a card with the tasks and **New task**. On the Workspace page the rail holds the workspace's avatar, **Back to home** and the footer buttons.
- **Narrow window.** Under 1000 px of window width there is no rail: the sidebar is a sheet at most 288 px wide that slides over the page.

Whether the sidebar is open and how wide it is are remembered.

### Footer and account menu

The bottom of the sidebar holds:

- The update button, when an update was found (see [Updates](#updates)).
- **Account**, which opens the account menu: **Account**, **Usage**, **Cloud**, **Models**, **Apps**, **Plugins**, **Find** (the command menu), **Lock now** (only while the app lock is on), a **Theme** switch with **System theme**, **Light theme** and **Dark theme**, **Shortcuts**, **Get help** (opens the help page of the Kucedr website in the system browser) and, when signed in, **Sign out**, which asks **Sign out?** first.
- **Settings**, which opens **Settings › General**.
- **Channels**, which opens the Channels window.
- **Kucedr usage**, only when signed in to a Kucedr account: pointing at it shows the tokens left this month, the tokens in credits when there are some, and the reset date; a click opens **Settings › Account**. See [Cloud](../CLOUD.md).
- **New bot**, only while the workspace has no bots.

## Activity bell

**Activity**, the bell in the navigation bar, lists background work: approvals that wait come first, then, in one list with the newest first, coding-agent sessions, script runs, what bots ended with or wanted to tell, and background tasks with their last run. A ring shows round the bell while something runs and spins while an agent or a task works. A dot shows for approvals that wait (amber) or for bot outcomes you have not seen yet. Closing the list marks what it showed as seen.

| Row                  | What it shows                                                                                                        | Buttons                                                                                                          | Opens in place                                        |
| -------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Approval card        | What a coding agent asks for, with the agent, the tool and the folder                                                | **Deny**, **Allow**                                                                                              | No                                                    |
| Coding-agent session | Task, agent, model, usage, number of changed files, folder, the last event or the error                              | **Details**, **Open chat**, **Stop**, **Continue** (a stopped or failed session that is not a bot's), **Delete** | The changed files, for sessions of the open workspace |
| Script run           | Command, exit code, how long it took, folder                                                                         | **Log** (read again every 2 seconds while the script runs), **Open chat**, **Stop**                              | No                                                    |
| Bot                  | What a bot ended with, or a **Notice** it sent with its `notify` tool                                                | **Open chat**                                                                                                    | The last reply, **Items** and **Links**               |
| Background task      | What starts it, the next run, failed runs, and of the last run the error, four lines of the report and up to 5 links | **Open task**, **Open chat**                                                                                     | The last reply, **Items** and **Links**               |

Each row carries a status: **Running**, **Waiting for you**, **Queued**, **Done**, **Stopped** or **Failed**. While there are tasks, the header has **Reports**, with the number of unread task reports, which opens `/settings/tasks/inbox`. While coding-agent sessions are queued, run or wait, it has **Stop all**, which stops them, the queued ones first. With nothing to list the bell reads **No activity yet**.

A row with an arrow opens inside the bell when you click its heading. It then shows the whole last reply, the files and folders that reply names (**Items**) and the websites (**Links**). A website opens in Kucedr's browser, a file on the Workspace page, a folder in the system's file manager. A coding-agent row lists its changed files and no reply; its full log is under **Details**, where you can also write to the session. A run with nothing to show reads **This run left no report.** The chat is read only when a row is opened.

Work of another workspace is listed too. Opening its chat asks **Switch to {{name}}?** first. A bot row of another workspace shows only the stored text and a button **Open in {{name}}**. Coding-agent sessions, script runs and bot rows of a sealed workspace show only while that workspace is open.

Limits: the bell is 416 px wide and at most 75 % of the window's height. The list behind it keeps at most 200 script, task and bot entries, 100 of them for bots, and a stored text is cut at 2,000 characters. An opened reply scrolls in a box 256 px high. More on the rows is in [Tasks](../TASKS.md), [Bots](../BOTS.md) and [Coding](../CODING.md).

## Command menu

The command menu is a search box over the window. It opens with ⌘F / Ctrl+F (**Open command menu**), with **Search** in the navigation bar and with **Find** in the account menu. It works on the chat pages, the Workspace page, the Library, task and channel pages and inside Settings, not on the start page. On the Workspace page the key first goes to find-in-file when the open file has one.

- Tabs: **All**, **Files**, **Plugins**, **Apps**, **Models**, **Other**. Under **All**, the group **Routes** lists Home, Library, Settings, Workspace and every page of the Settings sidebar except **Chat**.
- **Other** lists the sub-pages of Settings, those of **Chat** among them. Single controls of a page, such as **Language** or **Icon stroke**, appear only while you search.
- Search starts at 2 characters. At most 50 files are listed. A match at the start of a label ranks first, then the start of a word, then anywhere in the label, then keywords.
- A page opens. A single control opens its page, scrolls to the control and highlights it. A file opens at `/workspace?file=…`, a plugin at `/settings/plugins/<id>`, a model on its page under `/settings/models/`, and an app opens as an app.
- Nothing found reads **No results found.**; an empty tab reads **No items in this category.**

## Tray or menu bar icon

Kucedr puts an icon in the macOS menu bar, the Windows notification area or the Linux tray. A click hides every main window when one is showing; otherwise it shows the main window, and creates one when none exists. A right click opens a menu with **Bots** (opens the Bots window), **Terminal** (opens the Terminal window), **Microphone** (picks the input for dictation and voice: **System default** or one of the devices), **Settings** (ticks for **Bots window on every desktop** and **Terminal window on every desktop**, and **All settings…**) and **Quit** (see [Quitting](#quitting)). On Linux the menu is attached to the icon itself. **Show Tray Icon** in **Settings › General** (**Menu bar** in the native **Settings** menu) removes or restores the icon; it is on at first.

## Native menus

On macOS the menus are in the menu bar. On Windows and Linux they pop up from the **Application menu** button. The menus follow the app's language.

| Menu                  | Items                                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App menu (macOS only) | **About**, **Services**, **Hide**, **Hide Others**, **Show All**, **Quit**                                                                                                                                                                                                                                                                                                              |
| **File**              | **New Window**; **Lock Now** (enabled while the app lock is on); **Close** on macOS, **Quit** (Ctrl+Q) on Windows and Linux                                                                                                                                                                                                                                                             |
| **Workspace**         | **Personal** and every workspace, with a tick at the focused window's; picking one switches that window                                                                                                                                                                                                                                                                                 |
| **Edit**              | **Undo**, **Redo**, **Cut**, **Copy**, **Paste**, **Select All**                                                                                                                                                                                                                                                                                                                        |
| **View**              | **Back** and **Forward** (macOS only); **Reload**, **Force Reload**; **Actual Size**, **Zoom In**, **Zoom Out**; **Toggle Full Screen** (Windows and Linux only)                                                                                                                                                                                                                        |
| **Browser**           | **New tab**, **Reopen closed tab**; **Go to the address bar**, **Find in page**, **Next match**, **Previous match**; **Bookmark this page**, **Save page as…**, **Print…**; **Developer tools**                                                                                                                                                                                         |
| **Settings**          | **Open app data folder**, **Open data folder**; ticks for **Menu bar**, **Bots window on every desktop**, **Terminal window on every desktop**, **Keep awake** and **Sound feedback**; **Microphone**; **Theme** (**System**, **Light**, **Dark**); **Font** (**Inter**, **Atkinson**, **System**); **Chat text size** (**Extra Small** to **Extra Large**); a tick for **Full width chat**; **Window size** (the five sizes); **Language** (English, Italiano) |
| **Window**            | **Minimize**; **Bring All to Front** on macOS, **Close** on Windows and Linux                                                                                                                                                                                                                                                                                                           |
| **Help**              | **Keyboard shortcuts**, which opens **Settings › Shortcuts**                                                                                                                                                                                                                                                                                                                            |

**Open data folder** opens the folder where Kucedr keeps its settings, chats and logs (`~/.kucedr`). **Open app data folder** opens the profile folder of the app's built-in browser engine. The **Workspace** items work only while a main window has the focus, and the **Browser** items only while a main window or a Browser window has the focus. Zoom walks the steps of **Interface size**; while a browser tab has the keyboard, zoom and **Back** and **Forward** act on that page. A **Developer** menu shows in a development run only.

A right click on selected text gives **Copy** and **Select All**; in a text field it gives **Undo**, **Redo**, **Cut**, **Copy**, **Paste** and **Select All**. Lists in the app open native right-click menus of their own.

## Keyboard shortcuts

The shortcuts cannot be changed. **Settings › Shortcuts** lists them for your platform in the five groups below. Two keys are not on that page: ⌘B / Ctrl+B toggles the sidebar, and Ctrl+Q quits on Windows and Linux.

| Works in             | Action                                                     | macOS                | Windows and Linux                        |
| -------------------- | ---------------------------------------------------------- | -------------------- | ---------------------------------------- |
| **Application**      | **Open command menu**                                      | ⌘F                   | Ctrl+F                                   |
|                      | **Open settings**                                          | ⌘,                   | none                                     |
|                      | **Open a new window**                                      | ⌘⇧N                  | Ctrl+Shift+N                             |
|                      | **Lock the app** (while the app lock is on)                | ⌘⇧L                  | Ctrl+Shift+L                             |
|                      | **Zoom in**                                                | ⌘+ or ⌘=             | Ctrl++ or Ctrl+=                         |
|                      | **Zoom out**, **Reset zoom**                               | ⌘−, ⌘0               | Ctrl+-, Ctrl+0                           |
|                      | **Go back**, **Go forward**                                | ⌘[, ⌘]               | none                                     |
| **Chat**             | **Start a new chat**, **Focus chat composer**              | ⌘N, ⌘/               | Ctrl+N, Ctrl+/                           |
|                      | **Start or stop dictation**, **Open chat history**         | ⌘⇧D, ⌘D              | Ctrl+Shift+D, Ctrl+D                     |
| **Workspace editor** | **Undo**, **Redo**                                         | ⌘Z, ⌘⇧Z              | Ctrl+Z, Ctrl+Shift+Z                     |
|                      | **Heading 1**, **Heading 2**, **Heading 3**                | ⌘⌥1, ⌘⌥2, ⌘⌥3        | Ctrl+Alt+1, Ctrl+Alt+2, Ctrl+Alt+3       |
|                      | **Bold**, **Italic**, **Underline**                        | ⌘B, ⌘I, ⌘U           | Ctrl+B, Ctrl+I, Ctrl+U                   |
|                      | **Strikethrough**, **Inline code**, **Clear formatting**   | ⌘⇧S, ⌘E, `⌘\`        | Ctrl+Shift+S, Ctrl+E, `Ctrl+\`           |
|                      | **Bulleted list**, **Numbered list**, **Task list**        | ⌘⇧8, ⌘⇧7, ⌘⇧9        | Ctrl+Shift+8, Ctrl+Shift+7, Ctrl+Shift+9 |
|                      | **Block quote**, **Code block**                            | ⌘⇧B, ⌘⌥C             | Ctrl+Shift+B, Ctrl+Alt+C                 |
|                      | **Save file**, **Insert link**, **Insert file**            | ⌘S, ⌘K, ⌘⇧I          | Ctrl+S, Ctrl+K, Ctrl+Shift+I             |
| **Browser**          | **New tab**, **Close tab**, **Reopen closed tab**          | ⌘T, ⌘W, ⌘⇧T          | Ctrl+T, Ctrl+W, Ctrl+Shift+T             |
|                      | **Next tab**, **Previous tab**                             | ⌃⇥, ⌃⇧⇥              | Ctrl+Tab, Ctrl+Shift+Tab                 |
|                      | **Go to a tab by its place (9 is the last)**               | ⌘1 to ⌘9             | Ctrl+1 to Ctrl+9                         |
|                      | **Go to the address bar**                                  | ⌘L                   | Ctrl+L                                   |
|                      | **Reload**, **Reload without the cache**                   | ⌘R, ⌘⇧R              | Ctrl+R, Ctrl+Shift+R                     |
|                      | **Developer tools**                                        | F12                  | F12                                      |
|                      | **Find in page**, **Next match**, **Previous match**       | ⌘F, ⌘G, ⌘⇧G          | Ctrl+F, Ctrl+G, Ctrl+Shift+G             |
|                      | **Bookmark this page**, **Save page as…**, **Print…**      | ⌘D, ⌘S, ⌘P           | Ctrl+D, Ctrl+S, Ctrl+P                   |
|                      | **Zoom in**, **Zoom out**, **Actual size**                 | ⌘+, ⌘−, ⌘0           | Ctrl++, Ctrl+-, Ctrl+0                   |
|                      | **Move tab left**, **Move tab right**                      | ⌘⇧←, ⌘⇧→             | Ctrl+Shift+←, Ctrl+Shift+→               |
| **Terminal**         | **Show or hide the terminal**                              | `` ⌃` ``             | `` Ctrl+` ``                             |
|                      | **New terminal**, **Close terminal or pane**               | ⌘T, ⌘W               | Ctrl+Shift+T, Ctrl+Shift+W               |
|                      | **Split right**, **Split down**                            | ⌘D, ⌘⇧D              | Ctrl+Shift+E, Ctrl+Shift+O               |
|                      | **Maximize or restore**                                    | ⌘⇧↩                  | Ctrl+Shift+Enter                         |
|                      | **Go to the pane beside**                                  | ⌘⌥ with an arrow key | Ctrl+Alt with an arrow key               |
|                      | **Next terminal**, **Previous terminal**                   | ⌘⇧], ⌘⇧[             | Ctrl+PageDown, Ctrl+PageUp               |
|                      | **Find**                                                   | ⌘F                   | Ctrl+Shift+F                             |
|                      | **Go to the previous command**, **Go to the next command** | ⌘↑, ⌘↓               | Ctrl+↑, Ctrl+↓                           |
|                      | **Recent commands**                                        | ⌃⌥R                  | Ctrl+Alt+R                               |
|                      | **New line in a coding agent**                             | ⇧↩                   | Shift+Enter                              |
|                      | **Copy**, **Clear**                                        | ⌘C, ⌘K               | Ctrl+Shift+C, Ctrl+Shift+K               |
|                      | **Paste**                                                  | ⌘V                   | Ctrl+V on Windows, Ctrl+Shift+V on Linux |
|                      | **Larger text**, **Smaller text**, **Reset text size**     | ⌘+, ⌘−, ⌘0           | Ctrl++, Ctrl+-, Ctrl+0                   |
|                      | **Dictate into the terminal**                              | ⌘⇧M                  | Ctrl+Shift+M                             |

Where each group works:

- **Application.** The command menu and settings keys act in a main window. The others are keys of the native menu.
- **Chat.** In a main window; they bring the chat up when another page is open. **Open chat history** opens the **Chat history** page in Settings.
- **Workspace editor**, **Browser**, **Terminal.** While the file editor, the browser (beside the chat or in its own window) or a terminal has the keyboard. See [Workspace](WORKSPACE.md), [Browser](../BROWSER.md) and [Terminal](../TERMINAL.md).

The same key can mean different things by what has the keyboard: ⌘F is the command menu, **Find in page** or the terminal's **Find**; ⌘D is chat history, a bookmark or **Split right**; ⌘B is **Bold** in the editor and toggles the sidebar elsewhere; ⌘+ changes the interface size, a page's zoom or the terminal's text size. A terminal's own keys come first. On macOS that takes ⌘F, ⌘D and ⌘⇧D from the app. On Windows and Linux the command menu, new chat, composer, dictation and chat history keys are all left to the program in the terminal.

## Updates

An installed build looks for a newer release of Kucedr on GitHub when the main window opens and every 4 hours after that. A development run never checks. **Updates** in **Settings › General** chooses what counts: **Stable** (the default) takes stable releases only, **Beta** takes beta releases too, and **Off** makes no check at all. A change of this choice checks again at once.

Nothing is downloaded by itself. When a newer version exists, the sidebar footer shows **Update to {{version}}**. What the button does depends on the platform:

- **Linux:** it downloads the update and restarts Kucedr into it; the button reads **Updating…** meanwhile.
- **macOS and Windows:** it opens the page of that release on GitHub in the system browser, where you download and install the new version yourself. These builds are not code-signed, so they do not install an update on their own.

A failure reads **The update could not be installed. Try again later.** There is no button to check now and no release notes in the app. The check carries no identifier of the installation.

## Notifications

**Notifications** in **Settings › General** turns system notifications on or off as a whole. It is on at first on Windows and Linux and off on macOS, where turning it on sends a first notification, **Notifications are on.**, so that macOS asks for its permission. There is no choice per kind of event.

| Text                                           | When                                                      |
| ---------------------------------------------- | --------------------------------------------------------- |
| **Reply ready**, **Reply failed**              | A chat finished its reply, or the run failed or timed out |
| **Needs your approval**, **Has a question**    | A chat waits for you                                      |
| **Task finished**, **Task failed**             | A run of a background task ended                          |
| The bot's own message                          | A bot told you something with its `notify` tool           |
| **{{bot}} got a task from another user's bot** | The bot network handed one of your bots a task            |

- The title is the name of the chat, the task or the bot, followed by the workspace's name when it is not Personal. While the app is locked or the workspace is sealed, the title is only the app's name and a bot's message is replaced by **A bot has something for you**. The notification of an anonymous chat also carries only the app's name.
- There is one notification per chat: a new one replaces the old one. None shows while the focused window shows that chat, and it is taken away when you look at the chat.
- A run you stopped tells nothing. Background work of a bot that ended well tells nothing either: it is listed in the Activity bell. Failures and questions still notify.
- A click brings a main window forward and opens the chat or the task's page.
- The badge on the app icon counts the chats with an open notification, where the system shows badges.

The app also sends short notices of its own, for example when a terminal command ended while you were elsewhere, or when the last edit to a workspace file was not saved.

## Keep awake

**Keep Computer Active** in **Settings › General** (**Keep awake** in the native **Settings** menu) keeps the computer and its display awake for as long as Kucedr runs. It is off at first. Apart from that switch, Kucedr keeps the computer from going to sleep on its own while a bot works, and while work goes on in the hidden app after **Keep running in the background**. A bot that only waits for you does not count. The display may still sleep, and closing the lid still puts a Mac to sleep.

## Quitting

Quit comes from the tray menu, from the app menu on macOS, or from **File › Quit** on Windows and Linux. With nothing unfinished, Kucedr quits at once. Otherwise it asks **Agents still working: {{count}}**. The count adds the assistant's unfinished chats, background tasks and coding-agent sessions, those that wait for you too, to the work the bots have open.

| Button                                       | What happens                                                                                                                                                                                                      |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Keep running in the background** (default) | Voice conversations end. Every window hides, and on macOS the Dock icon too. Kucedr checks every 5 seconds and quits after two checks in a row find nothing unfinished. Showing a window again keeps Kucedr open. |
| **Quit anyway**                              | The work stops and Kucedr quits. When you open Kucedr again, bots go on where they left off, except for their work in terminals.                                                                                  |
| **Cancel**                                   | Nothing changes.                                                                                                                                                                                                  |

A quit that goes ahead closes the plugin app windows, interrupts the runs that are left, stops the backup and knowledge schedules and then ends the app.

## Recovery after a crash

- A window whose page stops working reloads by itself, at most once in 10 seconds, so a page that keeps crashing does not reload for ever.
- A page that fails while it draws shows a card in place of a blank window: **This page crashed** with **Try Again** and **Go Home**, or, for the whole window, **Something went wrong** with **Restart App**, which reloads the window. An address that does not exist shows **Page not found**.
- An error nothing caught in the main process is written to the log and Kucedr quits the ordinary way, so the question about unfinished work can still come first. A second such error ends it at once.
- Crash dumps and logs stay on the computer. Nothing is uploaded.
- Entries the Activity bell still listed as running show as **Failed** at the next start.
- What bots had open is kept on disk and goes on at the next start, however the app closed; see [Bots](../BOTS.md). A background task can make up for runs it missed; see [Tasks](../TASKS.md).

## Appearance and language

All of these are in **Settings › General**, save at once and apply to every window. Some are also in the native **Settings** and **View** menus. See [Settings](SETTINGS.md) for the whole page.

| Setting                               | Values                                                                                                                         | Default                                  |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| **Language**                          | English, Italiano                                                                                                              | English, whatever the system language is |
| **Theme**                             | **System**, **Light**, **Dark**                                                                                                | **Dark**                                 |
| **Appearance theme**                  | **Default**, or a theme of an enabled plugin (see [Themes](../plugins/themes.md))                                              | **Default**                              |
| **Interface size**                    | 100, 110, 125, 150, 175 or 200 %: text, icons and controls together                                                            | 100 %                                    |
| **Chat text size**                    | **Extra Small** (13 px), **Small** (14 px), **Medium** (16 px), **Large** (18 px), **Extra Large** (20 px): chat messages only | **Medium**                               |
| **Font**                              | **Inter**, **Atkinson** (Atkinson Hyperlegible), **System** (the theme's own font): chat, formatted text and sidebar           | **Inter**                                |
| **Icon stroke**                       | Line width of every icon, from 0.5 to 3 in steps of 0.25                                                                       | 1                                        |
| **Full width chat**, **Chat outline** | On or off; what they change is in [Home](HOME.md)                                                                              | Off, on                                  |
| **Sidebar translucency**              | On or off, macOS only: the desktop shows softly through the sidebar                                                            | Off                                      |
| **Sound feedback**                    | On or off                                                                                                                      | Off                                      |

The language covers the pages, the native menus, the tray menu, dialogs and notifications. The permission prompts of macOS follow the system language instead. With **Sound feedback** on, Kucedr plays a short click for navigation, a sent message, a finished reply and a change of theme, a second sound when a run starts and a third for each tool call in the main chat. The same sound does not play twice within 80 milliseconds, and there is no volume setting.

## Accessibility

Kucedr has no accessibility page of its own. It follows the operating system:

- With high contrast on in the system, stronger border, text and focus colours are laid over the default colours; a plugin theme's own colours still win.
- With reduced motion on, animations and transitions are cut to nothing and pages change without a fade.
- Controls show a focus ring when reached with the keyboard, 2 px wide (1 px on text fields). The first stop of the Tab key is a hidden **Skip to content** button.
- The dividers of the sidebar and the side panels can be moved with the arrow keys, 8 px a step.
- Icon buttons carry names for screen readers, and status texts are announced.

## kucedr:// links

Links that start with `kucedr://` open Kucedr. The installer registers the scheme, and the app registers it again at each start. A link that arrives before the app is ready waits until it is.

| Link                      | What it does                                                                                                                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `kucedr://auth/callback…` | Finishes a sign-in to the Kucedr account and shows the main window                                                                                                                   |
| `kucedr://plugins/<id>`   | Opens the plugin's page in the catalogue, `/settings/plugins/marketplace/<id>`. The id is lowercase letters, digits and single hyphens; a link with a query or a fragment is ignored |
| `kucedr://credits…`       | Opens **Settings › Account**                                                                                                                                                         |

Every other `kucedr://` link is ignored, and so is one longer than 4,096 characters. Kucedr registers no file types, so no document opens it by double click.

## Platforms and package formats

| Platform | Packages                                                                       | Processors    |
| -------- | ------------------------------------------------------------------------------ | ------------- |
| macOS    | `pkg`, `dmg`, `zip`                                                            | x64 and arm64 |
| Windows  | Installer (asks for the folder, in English or Italian) and portable executable | x64           |
| Linux    | `deb`, `rpm`, `AppImage`, `tar.gz`                                             | x64           |

What differs between platforms in the shell:

| Part                                                   | macOS                  | Windows and Linux                                                              |
| ------------------------------------------------------ | ---------------------- | ------------------------------------------------------------------------------ |
| Window buttons                                         | Native traffic lights  | **Minimize**, **Maximize** or **Restore**, **Close**, and **Application menu** |
| **Sidebar translucency**                               | Yes                    | No                                                                             |
| **Open settings**, **Go back** and **Go forward** keys | Yes                    | No                                                                             |
| **Toggle Full Screen** menu item                       | No                     | Yes                                                                            |
| Update button                                          | Opens the release page | Windows: opens the release page. Linux: installs the update                    |
| **Notifications** at first                             | Off                    | On                                                                             |

On Windows the programs of bots' terminals and the turns of their coding agents end with the app; on macOS and Linux a separate helper can carry them on (in an AppImage build, the terminals only). See [Terminal](../TERMINAL.md). How the packages are built is in [Development](../DEVELOPMENT.md) and [Releasing](../RELEASING.md).

## Implementation reference

| State                                                                                                     | Kept in                                                                                                        |
| --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| App settings (tray, keep awake, notifications, update channel, language, theme, sizes, font, window size) | `settings/app.json` in the data folder (`~/.kucedr`, or `~/.kucedr_debug` in a development run)                |
| Sidebar open or collapsed, sidebar width                                                                  | Local storage of the pages: `page_sidebar_layout_state`, `kucedr_sidebar_width`                                |
| When the Activity bell was last closed                                                                    | Local storage: `activity-seen-at`                                                                              |
| Work events behind the bell                                                                               | `logs/events/events.jsonl` in the data folder, cut back to its last 2,000 lines when it passes 1,000,000 bytes |

Main process:

- `src/main/index.ts`, `src/main/runtime.ts`: start, single instance, wiring of windows, menu and tray, quit.
- `src/main/create_window.ts`, `src/main/bots_window.ts`, `src/main/channels_window.ts`, `src/main/terminal_window.ts`, `src/main/browser_window.ts`, `src/main/apps/app_render.ts`, `src/main/window_factory.ts`: the windows.
- `src/main/menu.ts`, `src/main/tray.ts`, `src/main/shortcuts.ts`, `src/main/text_menu.ts`, `src/main/ipc/window.ts`: menus, tray, shortcuts, window calls.
- `src/shared/app_types.ts` (the `SHORTCUTS` table, languages, zoom steps, update channels, setting defaults), `src/shared/window_size.ts`, `src/main/settings_store.ts`: settings and their values.
- `src/main/updater.ts`, `src/main/notifications/`, `src/main/keep_awake.ts`, `src/main/bots/guard.ts`, `src/main/bots/hidden.ts`, `src/main/bots/awake.ts`, `src/main/quit/`, `src/main/reload_after_crash.ts`, `src/main/shared/error_reporter.ts`: updates, notifications, keep awake, quitting, crash recovery.
- `src/main/events/`: the work event log and the list behind the Activity bell.
- `src/main/cloud/links.ts`, `src/main/plugins/plugins_link.ts`, `src/shared/schemes.ts`: `kucedr://` links.

Pages (under `src/renderer/src/`):

- `components/app/navigationbar/`: navigation bar, **Privacy** button, Activity bell and its rows.
- `components/app/base/page/`, `components/ui/sidebar.tsx`, `components/app/SidebarFooter.tsx`: sidebar frame, rail and footer.
- `experience/CommandMenu.tsx`: the command menu and the page shortcuts.
- `Bots.tsx` and `bots/`, `Channels.tsx` and `pages/channels/Window.tsx`, `Browser.tsx`, `AppWindow.tsx`: the pages of the other windows.
- `contexts/AppContext.tsx`, `lib/sounds/`, `index.css`: theme, font, sizes, sounds, focus and motion rules.
- `pages/settings/pages/general/Page.tsx`, `pages/settings/pages/shortcuts/Page.tsx`, `router.tsx`: the General and Shortcuts pages and the routes.

Labels come from `resources/i18n/en/main.json`, `menu.json` and `tray.json`. The package formats are set in `electron-builder.json`.
