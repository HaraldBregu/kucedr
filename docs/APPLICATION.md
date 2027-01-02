# Kucedr application guide

Kucedr is a desktop AI assistant for conversations, tools, local work, web research, media, and automation. It also runs bots, background tasks, and coding agents, has a browser and a terminal, and opens separate app windows for games and small tools. This guide covers the current repository implementation in one read: each section says what a thing is, where to find it, and what to expect, then links to the guide of that subject. See the [apps guide](APPS.md) for the app windows and the [feature reference](FEATURES.md) for detailed capabilities and limits.

## Get started

Use a packaged desktop release, or follow [Development](DEVELOPMENT.md) to run from source. Kucedr needs one chat model. A Kucedr account includes models with a monthly allowance, and more can be bought as credits in **Settings › Account** when they are on sale. Without an account, use your own API key for a provider, or a local model such as Ollama. Using Kucedr without an account does not make it offline: requests still go to the providers you configure.

1. Open Kucedr and select **Get started**.
2. Sign in, create an account, or choose **Skip**.
3. In the Plugins stage, install the model providers you want, or continue with the built-in Kucedr plugin.
4. In the Model stage, use your Kucedr account, save a provider's API key, or start a local model. Typing a key without saving does not complete this step.
5. Select the chat model. Coding agents for bots are optional: **Check** starts one to see whether you are signed in. Voice, transcription, media, and web search are set up later in Settings.
6. Allow what you want Kucedr to use on your computer, such as the microphone, then choose **Finish**. Everything there is optional and stays available in **Settings › Permissions**.
7. Send a short message in Home and verify that a response arrives.

Setup checks whether a chat provider and model are stored; it does not prove that the credentials work. If the first request fails, check the saved key, model selection, and provider access. [Start page](ui/START.md) explains returning-user and password-recovery behavior.

## Find your way around

Home contains the conversation, the composer, tool activity, and a sidebar with the workspaces, chats, background tasks, a terminal button, and bots. Settings opens as a dialog over the current page; close it to return. **Search**, beside the sidebar toggle at the top left, or ⌘F (Ctrl+F on Windows and Linux), finds pages, settings, files, plugins, apps, and models; it does not search chats. **Toggle Sidebar** (⌘B or Ctrl+B) hides and shows the sidebar.

| Area                              | What to configure or inspect                                                                                |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Home sidebar                      | Switch workspaces; start, group, pin, and archive chats; open background tasks, terminals, and bots         |
| Sidebar footer                    | The account menu, Settings, **Channels**, the **Kucedr usage** gauge, and the update button                 |
| Workspace                         | Browse the files of the workspace; create, rename, and delete entries; edit Markdown, text, and code        |
| Library                           | Collections or list view, upload, preview, move, download, and delete local files                           |
| **Activity**, in the top bar      | Requests that wait for an answer, coding agents, scripts, what bots report, and background tasks            |
| **Privacy**, in the top bar       | The main privacy switches                                                                                   |
| Settings: Account, Usage, Privacy | Sign-in, monthly tokens and credits, model costs, app lock, encryption, and data destinations               |
| Settings: App                     | General (language, theme, notifications, updates, device tests), Shortcuts, and Workspaces                  |
| Settings: Agents                  | Chat (models, tools, budgets, chat history), Voice, Editor, Coding, Background tasks, and Agent white board |
| Settings: Brain                   | Memory, Knowledge (folder retrieval), and Cloud (folder backup)                                             |
| Settings: Access                  | Permissions, Browser, Bot network, and Channels                                                             |
| Settings: Extensions              | Plugins, Models, Skills, MCP Servers, Scripts, Services (web search), and Apps                              |

Closing the main window only hides it: Kucedr keeps running and comes back from the tray icon, the Dock icon, a notification, or by starting it again. File › **New Window** (⌘⇧N or Ctrl+Shift+N) opens another main window, which can show another workspace. Bots, the browser, and the channels can each open in a window of their own. When the assistant or a bot still works as you quit, Kucedr asks first: **Keep running in the background** hides the app until the work is done and then quits, **Quit anyway** stops the work.

The [Settings reference](ui/SETTINGS.md) explains save behavior and routes. [Desktop](ui/DESKTOP.md) covers the windows, the top bar, the tray, the menus, the shortcuts, and notifications; **Settings › Shortcuts** lists every shortcut for your platform.

## Conversations and tools

Start a new chat (**New Chat**, ⌘N or Ctrl+N) or select an existing session in the sidebar. Enter a request and send it; while a run is active, use **Stop generation** to cancel, or send another message to queue it as a follow-up. Tool activity shows what the assistant requested, its inputs, output, and errors. Expand a step when you need to inspect an action. You can edit a message of your own, regenerate a reply, and have a reply read aloud; a reply that was cut off offers **Continue**.

Attach files through the composer (**From Library** or **From computer**), or drop or paste them into it. Queued files remain with the session as drafts and submitted files appear in the conversation. The composer refuses a file that the selected model cannot take, or one over 5 MB unless the model sets its own limit for that kind of file; a file the model does not take after all, or text that is not UTF-8, stops the message with an error that names the file, and the message returns to the composer. Type `/` for bots, skills, task commands, apps, the browser, the terminal, settings, themes, and file upload, and `@` to mention a bot or a folder.

Review inline questions and permission requests when they appear. Under the composer the chat shows how much of the model's context window is used, and **Performance** on a reply shows the timeline of its run. See [Home](ui/HOME.md) for exact composer, transcript, and session behavior, and [Agent runtime](AGENT.md) for what happens between a message and its answer.

### Models, favorites, and effort

**Change model** under the composer opens one searchable list (**Search models**). The star on a row adds the model to **Favorites**, which the list shows first. The effort slider sets how long the model thinks: it offers only the levels the model declares, and **Automatic** leaves the choice to the model. The list has two kinds of entries, **Model** and **Harness**. A harness is a coding agent that answers in the chat in place of a model; only agents you are signed in to are listed (see [Coding agents and git](#coding-agents-and-git)).

A model or a coding agent picked in a main chat becomes the default for new chats; older chats keep theirs. A workspace follows the chat model of Personal until **Use default model** is turned off for it. [Providers](PROVIDERS.md) lists the providers for each kind of model.

### Chat history

Chat history persists locally. Rename, clear, compact, export, pin, archive, move to a category or to another workspace, or delete a session from its sidebar context menu. Clear and compact require confirmation; archive and delete can be undone for six seconds. **Chat history** in **Settings › Chat** also lists archived chats and offers confirmation-backed deletion, and **Delete old chats** in **Settings › Privacy** removes chats after 7, 30, 90, or 365 days when you choose so. A chat in **Anonymous mode**, turned on in the top bar before the first message, uses no memory and no profile, stays on a model, and is erased when the app restarts; in a workspace other than Personal it stays until you delete it.

### Sidebars beside a chat

When a main chat names files, Library files, or web pages, a sidebar at its right lists them under **Items**, **Library**, and **Links**. A file under **Items** opens in a second sidebar with the editor of the Workspace page, so you can read or change it beside the chat. Web pages linked in a reply also show as a row of cards that open in the browser pane. In a narrow window the same list is behind the **Sources** button. In a chat of a bot, the items and links appear in a panel when the pointer reaches the right edge of the chat.

### Activity

**Activity**, the bell in the top bar, lists the work that goes on in the background, newest first: requests that wait for you (**Allow**, **Deny**), coding agent sessions, script runs, what bots finished or want to tell you, and background tasks with their last run. A row of a bot, a task, or a coding agent opens in place with the full last reply, its items, and its links. **Reports** opens the task reports and **Stop all** stops the coding agent sessions. Work of a sealed case shows only while its workspace is open.

### Permissions

Review **Settings › Permissions** before asking the assistant to change files or run commands outside its workspace. Locations are trusted or blocked separately for reading, writing, and running commands; blocked locations take precedence. Interactive requests offer **Deny** and, where they apply, **Allow once**, **Allow for 1 hour**, **Trust this location**, or **Allow always**.

Work that runs without you cannot stop to ask. A background task of the assistant uses only the tools chosen for it, and tools set to ask or deny stay off; an operation requiring an interactive decision is denied. A bot asks in a chat with you before it uses the tools under **Ask first**; when it works in the background nobody can answer, so it uses them without asking. A chat that comes from a chat app cannot ask either (see [Channels](#channels)). OS device permissions and command sandbox readiness remain separate from tool enablement. Disabling a tool is also different from denying a filesystem location. See [Permissions](PERMISSIONS.md) and [Tools](TOOLS.md).

### Personalization and memory

The assistant keeps three profile files in `~/.kucedr/system`: `IDENTITY.md` for itself, `SOUL.md` for its tone and limits, and `USER.md` for you. Each file is created when its profile is first saved. Tell the assistant what to change and it updates the file. Durable memory is managed separately under `~/.kucedr/memory`.

Memory is captured and updated asynchronously from saved conversations. You can also ask the assistant to remember, correct, or forget a fact; it asks before it changes the memory. Use **Settings › Memory** to turn memory on or off (**Automatic Memory**, **Use Memory**), select its model, and edit or delete single items; **Memory Type** only asks that model to keep facts, summaries, or both. All workspaces share one memory, except a sealed case; each bot keeps a memory of its own, which follows the same switches. Memory, conversation history, and folder indexing are separate stores; deleting one does not imply deleting all of them. See [Memory](MEMORY.md).

## Workspaces

The switcher at the top of the sidebar creates workspaces (**New workspace…**) and changes the one this window shows; **Open in new window** shows one in a window of its own. A new workspace is a folder you pick. Each workspace has its own files, chats, bots, background tasks, browser data, and permission rules, and can have its own chat model. The Library, memory, knowledge, plugins, and keys are shared. Work goes on in a workspace when its window shows another one. The default workspace, **Personal**, keeps its files in `~/.kucedr/workspace` and cannot be renamed or deleted.

**Excluded folders** names up to 100 folders inside the workspace folder that are no part of the workspace: the Workspace page does not show them, and the assistant and bots neither read nor change them. When the folder of a workspace is gone, the switcher shows **Folder not found** and offers **Locate folder…**. Deleting a workspace in **Settings › Workspaces** keeps the folder and every file in it, moves its chats to Personal unless you choose to delete them, and removes its bots, background tasks, terminals, browser data, and settings.

The **Workspace** page browses the files of the workspace. It creates, renames, moves, and deletes entries, edits Markdown, text, and code, and shows PDF, image, audio, video, and office files. See [Workspace page](ui/WORKSPACE.md).

A workspace with a folder of its own can be a **Sealed case**. It then has a Library, memory, and knowledge of its own, which start empty, and a case log with the pages and screenshots captured in it. **Trusted timestamps** lets a timestamp service you choose sign the latest log entry; only a hash leaves the computer. **Export evidence…** writes the case as a bundle, and **Check a bundle…** checks one on this computer or another. In a sealed case the chats and background tasks run on a model, never on a coding agent, the git button does not fetch, pull, or push, and notifications show only the name of the app. The log does not record what a bot does on a coding agent or in a terminal. See [Workspaces](WORKSPACES.md).

## Bots

A bot is an agent with its own prompt, model, tools, and chats. Create one with **New bot** in an empty chat or in the **Bots** section of the sidebar. Give it a **Name** and say **What it does**; then choose its **Model**, its **Folder**, its **Skills**, **Tools**, and **MCP tools**, and which tools go under **Ask first**. A bot has no MCP tools unless you pick them. A bot belongs to one workspace and can be copied or moved to another. The **Enabled** switch turns a bot off: it then starts none of its tasks, takes no messages and no work, and what it works on stops. Deleting a bot moves its chats to the main chat list and deletes its memory.

The **+** of a bot's chats starts a chat on the bot's **Model** or on a coding agent listed under **Harness**, such as Claude or Codex; each chat keeps what it runs on. A chat on a coding agent has the switches **Auto**, **Plan**, **Goal**, **Fast**, **Worktree**, **Ultra** (**Ultracode** on Claude), and **Retries**, each only where the agent or its model has it. **Start terminal** opens a chat that is a terminal instead, with a plain shell or with a coding agent's own terminal program. **Pause** and **Resume** hold and continue a terminal chat; a whole bot is switched off with **Enabled**. Sign in to coding agents in **Settings › Coding**.

A bot can also have background tasks (see [Background tasks](#background-tasks)). The assistant and other bots can hand work to a bot too. **Agent white board**, in Settings and in the Bots window, shows the shared board of the workspace, on which the assistant, the bots, and their tasks write: a bot mentioned in a note with @ is shown it once and decides by itself whether to act on it. A bot can send you a notice, which arrives as a notification and as an entry under **Activity**. **Open in window** in a bot's menu, or **Bots** in the tray menu, opens the Bots window for talking to bots outside the main window.

**Settings › Bot network** lets your bots exchange tasks with the bots of other users through your Kucedr account. It is off by default (**Allow the bot network**) and needs a Kucedr account. The bot editor has no switch that opens a bot to it: only the assistant marks a bot as reachable, when you ask it to, and the app cannot add a bot to the online registry that other users read. See [Bots](BOTS.md).

## Background tasks

A background task is a prompt that runs without you. The assistant has tasks of its own under **Background tasks** in the sidebar, and each bot can have up to 20 in its editor. Create a task of the assistant with **New task** there or in **Settings › Background tasks**, or ask the assistant to create one with a clear prompt and schedule. A task that the assistant creates waits for you (**Needs your approval**), and so does one it changes in what it may do, such as its instructions, start, folder, tools, model or limits: open it, check its settings, and choose **Approve**.

| Start            | The task runs                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Time**         | On a schedule, or **When the app starts**                                                                                 |
| **Files**        | After files change in a chosen folder and then stay quiet; it is told which files changed, never what they contain        |
| **Web request**  | When a request with the task's secret reaches its address on this computer                                                |
| **Web page**     | When a watched page, feed, or JSON address changes                                                                        |
| **Another bot**  | When a bot ends its work                                                                                                  |
| **Another task** | When another task starts or ends                                                                                          |
| **Computer**     | When the computer wakes, is unlocked, is back online, or goes on battery; unlocking and battery are not reported on Linux |

A task can have up to 10 of these, and none of them starts it more often than once every 5 minutes; **Run now** starts it by hand, unless it already runs or waits for approval. A task of the assistant runs on a model, with ceilings on tokens per run and cost per month, or on a coding agent, which has no ceilings because it works under its own account. It uses only the tools, skills, and MCP tools chosen for it, and with **Propose changes** a run works on a copy of the folder, and you **Accept** or **Discard** its changes afterwards. A task of a bot runs on the bot's model, another model, or a coding agent, with the bot's tools and folder. The page of a task runs it now, shows its history, changes its settings, and deletes it. Finished runs show under **Activity**, and those of the assistant's tasks also in **Reports**.

Keep Kucedr running: tasks start only while the app is open, and a run missed meanwhile can be made up once at the next start. Three tasks of the assistant run at a time on models and three on coding agents; the others wait for a free place, except a start by hand, by a web request, or by a web page, which is refused then. A failed run shows on the task and raises a notification. A task of the assistant goes on starting after a failure: delete it, or set it to start only by hand, when it should stop. A task of a bot is paused after three failed runs in a row until you run it by hand, and **Pause task** holds one yourself. Verify an automation with **Run now** and inspect its result before relying on it unattended. See [Background tasks](TASKS.md).

## Browser

The browser pane opens next to the chat when you choose **Browser** in the `/` menu, follow a link, or the assistant opens a page; **Show browser** and **Hide browser** bring it back and put it away. It is a full browser, with tabs, bookmarks, history, downloads, find in page, zoom, printing, and saved passwords and addresses, and each workspace keeps its own browser data. A download asks first and is saved to Downloads. **Open in a new window** moves the browser into a window of its own, and **Move back beside the chat** returns it. With **Reopen tabs at start** in **Settings › Browser**, the tabs come back when Kucedr opens.

A tab can be private or use a Tor or proxy connection; these tabs open from the mask button next to the new tab button and keep no logins, history, or cookies. A Tor tab needs Tor Browser or the Tor service running on this computer, and it is not Tor Browser, so do not rely on it for anonymity. A VPN tab needs a VPN provider plugin, and none ships. The browser blocks trackers and ads with lists that ship with the app, and stops before a site on its list of known malware sites (**Dangerous site blocked**). **Settings › Browser** sets up the connections, imports data from other browsers, and manages passwords, addresses, bookmarks, and history. Saved passwords are sealed with the system keystore, and the assistant never receives them.

The assistant can open pages and act on them in this pane; a colored border shows when it does (**The assistant is using this page**), and **Stop the assistant** ends it. Its web search and page fetch do not use the connection of a tab; they go over the normal network. A run with no chat on screen, such as a background task, uses an invisible Google Chrome with a temporary profile instead, which must be installed and has none of your sign-ins. See [Browser](BROWSER.md) and [Browser routes](BROWSER_ROUTES.md).

## Terminal

`` ⌃` `` (`` Ctrl+` `` on Windows and Linux), **Terminal** in the `/` menu, or the **Terminal** button on the sidebar's **New Chat** row opens the terminal in the place of the chat, in the folder of the workspace. The terminal's name in the navigation bar drops down the list of its shells, and the buttons at the right start new ones (**New Terminal**, or **New Terminal on Another Shell**). A terminal splits into panes and has **Find**, **Recent Commands**, and links to files and web pages. **Ask in Chat** on a command hands the command and its output to the chat, and **Dictate** (⌘⇧M or Ctrl+Shift+M) types what you say. Its shells keep running while the terminal is hidden. At most 32 terminals can be open in the app, those of bots included. See [Terminal](TERMINAL.md).

## Coding agents and git

A coding agent is a separate program that works on code with tools of its own. Kucedr knows five: Cline, Pi, Claude, Codex, and OpenCode. One can answer in place of a model in a main chat (pick it under **Harness** in the model list), in a chat of a bot, in a background task, and in a channel. Cline and Pi ship with the app; Claude, Codex, and OpenCode need their own program installed on the computer.

**Settings › Coding** lists them. On the page of an agent, **Sign in** connects its account, **Check** starts it to see whether you are signed in, and you choose its model, its **Effort**, and **Full access**. With **Full access** the agent changes files, runs commands, and uses the network without asking, outside the project folder too; it applies to new sessions. Each agent works under its own account: your prompts and files go to its provider as they are, without the placeholders that hide keys and personal details from a model. What an agent asks permission for shows in the chat or under **Activity**. An anonymous chat and a sealed case stay on a model.

Under the composer, one button shows the folder the chat works in and opens it. When that folder is a git repository, a second button shows the branch, the number of changed files, and the commits to push and to pull. It opens the changed files with **Add all**, a **Commit message**, and **Commit**; **Fetch**, **Pull**, and **Push**; and **Switch to a branch**, **New branch…**, **Open a worktree in a new chat**, and **New worktree in a new chat…**. Pull only fast-forwards, push never forces, and git hooks do not run. Switching a branch changes the folder for every chat that works in it, so switching and pulling are refused while a chat, a bot, or a task works there. See [Coding agents](CODING.md).

## Voice and generated media

Configure transcription for dictation, speech synthesis for reading responses aloud, and a realtime model for spoken conversations. These are independent selections. With a Kucedr account, the built-in Kucedr plugin has a model for each of the three.

1. Select the transcription and speech synthesis models in **Settings › Chat**, and the realtime model in **Settings › Voice**.
2. Check microphone access in **Settings › Permissions** and grant OS permission if prompted. The microphone and the **Dictation language** are chosen under **Settings › General › Microphone, camera and screen**; the tray menu picks the microphone too.
3. Use **Dictate** (⌘⇧D or Ctrl+Shift+D) to speak into the composer and confirm the transcript, or **Voice** to talk with the assistant. A voice conversation has fewer tools than a chat.
4. End the Voice session to release capture and playback resources, or choose **Continue as text** to keep it as a chat.

For images, music, sound, or video, connect a provider that has such a model, select it in **Settings › Chat**, then ask the assistant in chat. Of these, the built-in Kucedr plugin has only an image model. Agent-generated media appears inline and is saved to the Library (`~/.kucedr/library`) by default; supported context-menu actions open, reveal, or save local output. Request a specific directory to save elsewhere. Recordings, browser screenshots, and browser PDFs use the same default. The Library also holds files you import into it, and a sealed case has a Library of its own. [Providers](PROVIDERS.md) lists the providers for each kind of model.

The microphone, camera and screen tests live under **Settings › General › Microphone, camera and screen**. On macOS, changing Screen Recording permission may require quitting and reopening the same installed app. Development and packaged apps can have different permission identities. See [Voice, media and the Library](MEDIA.md).

## Knowledge and folder retrieval

Folder retrieval, also called retrieval-augmented generation (RAG), indexes selected local folders and returns relevant passages to the agent. It reads text, HTML, PDF, and Office files. It complements memory and conversation history; these are not interchangeable backups. All workspaces share one index and one list of folders; only a sealed case has its own.

To configure folder retrieval:

1. Install a provider with an embedding model in **Settings › Plugins** and save its key on the plugin's page. The built-in Kucedr plugin has no embedding model.
2. Open **Settings › Knowledge**, turn it on (**Enable Knowledge**), and choose source folders with the folder picker.
3. Select the embedding model and approve embedding access (**Allow embedding access**).
4. Keep **Local SQLite**, or select a remote database that a plugin offers. A remote database keeps a copy of the index: enter its account details on its page in **Settings › Scripts** and approve remote storage too. Without a key there, Vector DB uses the one of the Pinecone plugin while that plugin is on.
5. Run indexing (**Run indexing**), inspect the published model and dimensions, and test a query to verify expected passages and paths. **Minimum similarity** filters the matches by meaning; matches of the exact words are kept, and scores vary by model.
6. Choose an indexing frequency or custom cron expression and time zone. The next run is displayed; scheduled jobs run while Kucedr is running. Manual and scheduled runs share a single job and can be cancelled.

Retrieval queries search a local SQLite index using the same model that created its vectors; a remote database is a copy only and is never searched. Unchanged files reuse embeddings; changed files are embedded again and deleted files leave the next generation. A failed scan preserves the previous index; a successful empty scan clears local results. A subfolder that cannot be read, or lies more than 12 levels deep, is skipped and listed with the skipped files, and the rest is indexed. Hidden files and folders and `node_modules` are left out without a note; a file over 64 MB, and the files past 20,000 files or 20,000 passages, are skipped and listed. A file that looks like it holds a password or a key is skipped too. Model, endpoint, and source selection changes require a rebuild. Consent is bound to the configured service and account. Export and purge controls are scoped to the displayed local or remote data. Read the selected scope before using Purge. See [Knowledge](KNOWLEDGE.md) and, for the remote copy, [Knowledge vector script](KNOWLEDGE_VECTOR.md).

## Connect external capabilities

### Skills, plugins, and MCP

A plugin can package model providers, MCP servers, skills, apps, scripts, web search services, themes, and channels. Install, update, disable, and remove plugins in **Settings › Plugins**; a new one is on at once, and its page holds its key and settings. Two are built in: Bootstrap, with core skills and apps, which is always on, and Kucedr, with the models of the Kucedr account. Plugin code runs with the same trust as the app, so install only plugins you trust. Installation and manifest rules are documented in [Plugins](PLUGINS.md).

Skills provide instructions and resources the agent can load. They come with plugins, from folders you link in **Settings › Skills**, and from `~/.kucedr/skills`, where the assistant saves the skills you ask it to make. The Skills page shows their details and diagnostics. See [Skills](SKILLS.md).

Model Context Protocol (MCP) servers expose tools through remote HTTP or local commands. Installing a plugin turns on the servers it offers, except one that still needs a setting, such as Microsoft's tenant ID, and a local one that its plugin leaves off; those wait until you turn them on. You can also place a local package under `~/.kucedr/mcp/servers`, which stays off until you turn it on. In **Settings › MCP Servers**, configure the credentials of a server, test the connection, and inspect its tools before relying on it. Authentication depends on the server; turning a server on is not proof that authentication or tool execution succeeded. MCP tools ask before each use unless you allow them. See [MCP servers](MCP.md).

### Channels

A channel plugin, such as Telegram, lets you write to the assistant from a chat app while Kucedr runs. None ships with the app: install one from the plugin catalogue. The **Channels** button in the sidebar footer opens the Channels window, with the list of channels and **New channel** at the left, the **Settings** of the picked channel in the middle, and its **Session History** at the right. **Settings** under the list opens **Settings › Channels**, which has the same switch and connection rows but not the choice of model and tools.

Switch a channel on, choose **Get a code**, and send `/link` with the code to the channel's account within ten minutes. The first channel of a chat app talks to the assistant, in one chat that starts in Personal and moves to another workspace when you ask. A channel you add with **New channel**, for another account of the same chat app, talks to one of your bots instead. In the Channels window you also choose the model or the coding agent that answers in a channel, and its tools, skills, and MCP tools. Channels carry text only, and the messages pass through the servers of the chat app.

Nobody can approve a request there, so a linked phone uses every tool without being asked, commands outside the sandbox included; tools you turn off for the assistant or the bot stay off. Link only accounts of your own. See [Channels](CHANNELS.md).

## Kucedr account, tokens, and credits

A Kucedr account is optional. Sign in with an email and password or with Google on the start page, or later with **Login** in **Settings › Account**; **Skip** uses the app without one. The account brings the models of the built-in Kucedr plugin, for chat, images, transcription, speech, and realtime voice, and a monthly allowance of Kucedr tokens, 10,000,000 by default. A Kucedr token is not a model token: it stands for one millionth of a US dollar of model cost.

**Credits** are Kucedr tokens you buy; they are used after the monthly tokens and do not expire. The **Credits** section of **Settings › Account** shows only while credits are on sale or after you bought some: choose a pack, select **Continue to payment**, and pay in your browser; the tokens are added once the payment is confirmed, and **Past purchases** lists what you bought. When a chat stops because the tokens ran out while credits are on sale, **Buy credits** under the error opens **Settings › Account**. The **Kucedr usage** gauge in the sidebar footer and **Plan & usage** in **Settings › Account** show what is left and when it resets, a chat shows the Kucedr tokens it used, and **Settings › Usage** shows the cost of each model. Models you connect with your own key or run yourself do not use Kucedr tokens. See [Kucedr account](CLOUD.md).

## Data, backup, and privacy

Kucedr stores its data under `~/.kucedr` (in the user's home directory on each platform; `~/.kucedr_debug` when it runs from source with `npm run dev`). **Data Folder** in **Settings › General** opens it. See [Architecture](ARCHITECTURE.md) for the storage map.

To back up folders, open **Settings › Cloud**. Select the storage service, enter its bucket, keys, and backup passphrase on the script's page, choose folders and a schedule, and run a backup. Review operation status for transferred files or errors. Restore requires confirmation and can overwrite matching local files; preserve any local versions you need before restoring. A backup leaves out keys, sign-ins, settings, logs, and browser data. Folder backup needs no Kucedr account and is separate from account authentication; see [Backup](BACKUP.md).

Prompts, selected files, tool inputs, and generated data can leave the device through configured model providers, search services, MCP servers, channels, and storage. Local-only account mode does not make these services offline. **Settings › Privacy** lists the services that receive data (**Configured data destinations**). It can also lock the app, hide keys and personal details from the model, limit the sites that commands in the sandbox reach, delete old chats, and export all local data (**Export everything**). Privacy Mode, which one label in **Settings › Browser** still names, is switched off in code.

The **App lock** asks for a passphrase when Kucedr opens, after the idle time you choose, and when the screen locks or the computer sleeps. It hides the windows; it does not encrypt anything, and chats, tasks, bots, and channels go on working behind it. Under **Hidden from the model**, keys and passwords that Kucedr recognises are replaced with placeholders before a chat is sent to a model, **Hide personal details** adds emails, phone numbers, IBANs, card numbers, and Italian tax numbers, and **Hide a term** adds names or other words of your own; text in images, PDFs, and audio is still sent, and coding agents get your prompts and files as they are.

Chats, memory, attachments, the profile, and browser history, bookmarks, and tabs are encrypted by default (**Encrypt data on this device**) with a key in the system keychain; if the keychain entry is lost, this data cannot be recovered. Workspace files, the Library, and the knowledge index are not encrypted, so do not treat the entire data directory as encrypted. See [Privacy and security](PRIVACY.md).

A packaged Kucedr checks for updates when it opens and every four hours. A button in the sidebar footer offers a new version: on macOS and Windows it opens the release page, on Linux it downloads and installs the update. **Updates** in **Settings › General** selects stable or beta releases, or turns the checks off.

## Troubleshooting

| Symptom                             | Check                                                                                                                         |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Setup finishes but chat fails       | Saved provider key or account sign-in, the chat model, network access, and the returned provider error                        |
| A tool is unavailable               | Its permission in Settings › Chat, its plugin or MCP server, connection diagnostics, and the tools chosen for the task or bot |
| A file or command action is denied  | Target paths, blocked locations, excluded folders, sandbox readiness, and whether the run can request approval                |
| Dictation or voice fails            | Correct model for the service, Microphone in Settings › Permissions, the microphone chosen, and the inline error              |
| Indexing is disabled                | Enabled state, database, embedding model, folders, index name, and matching disclosures                                       |
| Backup controls are unavailable     | Selected storage service, chosen folders, and current operation/loading status                                                |
| An app is missing or will not open  | Its plugin is on, valid manifest, built entry file, and the Apps error; see [Apps](APPS.md)                                   |
| A background task does not run      | Kucedr is running, the task is approved, its start, tools, and ceilings, model access, and trusted locations                  |
| A bot's task shows as paused        | It failed three times in a row, or you paused it: run it now from the bot, or resume it                                       |
| A bot does not answer               | **Enabled** in its editor, its model, and requests that wait under Activity                                                   |
| A coding agent is not offered       | Its program is installed and signed in (**Check** in Settings › Coding); not in an anonymous chat or a sealed case            |
| A channel does not answer           | Kucedr is running, the channel is on, the sender is linked, and an added channel has a bot picked                             |
| A Tor tab does not open             | Tor Browser or the Tor service runs on this computer, or its address is set in Settings › Browser                             |
| A background run cannot open pages  | Google Chrome is installed; such runs have no saved sign-ins                                                                  |
| The update button opens a web page  | Expected on macOS and Windows; only Linux installs the update in place                                                        |
| The window is gone after closing it | Kucedr still runs: use the tray icon or the Dock icon, or start it again                                                      |

For development failures, follow [Development](DEVELOPMENT.md). For a security issue, follow [Security](../SECURITY.md).

## Implementation references

- Routes and Settings navigation: `src/renderer/src/router.tsx`, `src/renderer/src/pages/settings/navigation.ts`, `src/renderer/src/pages/settings/Sidebar.tsx`
- Start page: `src/renderer/src/pages/start`
- Home, the model list, and the chat sidebars: `src/renderer/src/pages/home`, `src/renderer/src/components/model-provider-select.tsx`, `src/renderer/src/pages/home/panel`
- Top bar, Activity, and the command menu: `src/renderer/src/components/app/navigationbar`, `src/renderer/src/experience/CommandMenu.tsx`
- Chat settings: `src/renderer/src/pages/settings/pages/assistant/Page.tsx`
- Permissions: `src/main/agent/permissions`, `src/renderer/src/pages/settings/pages/permissions`
- Memory: `src/main/memory`
- Workspaces, sealed cases, and the Workspace page: `src/main/workspaces`, `src/main/case`, `src/renderer/src/pages/workspace`
- Bots: `src/main/bots`, `src/renderer/src/pages/home/bots`, `src/renderer/src/bots`
- Background tasks: `src/main/tasks`, `src/renderer/src/pages/tasks`, `src/renderer/src/pages/settings/pages/tasks`
- Browser pane: `src/main/agent/tools/web/browser`, `src/renderer/src/pages/home/browser`
- Terminal: `src/main/terminal`, `src/renderer/src/pages/home/terminal`
- Coding agents and git: `src/main/coding`, `src/main/git`, `src/renderer/src/pages/home/components/Branch.tsx`
- Voice and the Library: `src/main/agent/realtime_voice`, `src/main/library`, `src/renderer/src/pages/library`
- Folder retrieval: `src/main/agent/knowledge`, `src/renderer/src/pages/settings/pages/knowledge`
- Plugins, skills, and MCP: `src/main/plugins`, `src/main/agent/skills`, `src/main/mcp`
- Channels: `src/main/channels`, `src/main/channels_window.ts`, `src/renderer/src/pages/channels`
- Kucedr account: `src/main/cloud`, `supabase/functions`, `src/renderer/src/pages/settings/pages/account`
- Backup controls: `src/main/backup`, `src/main/storage`, `src/renderer/src/pages/settings/pages/cloud/Page.tsx`
- Privacy: `src/main/lock`, `src/main/vault`, `src/main/mask`, `src/renderer/src/pages/settings/pages/privacy`
- Updates and notifications: `src/main/updater.ts`, `src/main/notifications`
- Visible labels: `resources/i18n/en/main.json`
