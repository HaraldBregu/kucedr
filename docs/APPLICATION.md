# Kucedr application guide

Kucedr is a desktop AI assistant for conversations, tools, local work, web research, media, and automation. It also opens separate app windows for games and small tools. This guide covers the current repository implementation; see the [apps guide](APPS.md) for those windows and the [feature reference](FEATURES.md) for detailed capabilities.

## Get started

Use a packaged desktop release, or follow [Development](DEVELOPMENT.md) to run from source. Kucedr needs one chat model. A Kucedr account includes models with a monthly allowance, and more can be bought as credits in **Settings → Account** when they are on sale. Without an account, use your own API key for a provider, or a local model such as Ollama. Using Kucedr without an account does not make it offline: requests still go to the providers you configure.

1. Open Kucedr and select **Get started**.
2. Sign in, create an account, or choose **Skip**.
3. In the Plugins stage, install the model providers you want, or continue with the built-in Kucedr plugin.
4. In the Model stage, use your Kucedr account, save a provider's API key, or start a local model. Typing a key without saving does not complete this step.
5. Select the chat model. Coding agents for bots are optional: **Check** starts one to see whether you are signed in. Voice, transcription, media, and web search are set up later in Settings.
6. Allow what you want Kucedr to use on your computer, such as the microphone, then choose **Finish**. Everything there is optional and stays available in Settings › Permissions.
7. Send a short message in Home and verify that a response arrives.

Setup checks whether a chat provider and model are stored; it does not prove that the credentials work. If the first request fails, check the saved key, model selection, and provider access. [Start page](ui/START.md) explains returning-user and password-recovery behavior.

## Find your way around

Home contains the conversation, the composer, tool activity, and a sidebar with the workspaces, chats, background tasks, terminal sessions, and bots. Settings opens as a dialog over the current page; close it to return. Use the title-bar search to find pages, settings, files, apps, and models.

| Area                              | What to configure or inspect                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Home sidebar                      | Switch workspaces; start, group, pin, and archive chats; open background tasks, terminals, and bots  |
| Workspace                         | Browse the files of the workspace; create, rename, and delete entries; edit Markdown, text, and code |
| Library                           | Collections or list view, upload, preview, move, download, and delete local files                    |
| Activity, in the title bar        | Coding agents, scripts, and tasks at work, and requests that wait for an answer                      |
| Privacy, in the title bar         | The main privacy switches                                                                            |
| Settings: Account, Usage, Privacy | Sign-in and token allowance, model costs, app lock, encryption, and data destinations                |
| Settings: App                     | Language, theme, notifications, updates, device tests, shortcuts, and workspaces                     |
| Settings: Agents                  | Chat, voice, and media models, tools, budgets, the editor, coding agents, tasks, and white board     |
| Settings: Brain                   | Memory, folder retrieval (Knowledge), and backup (Cloud)                                             |
| Settings: Access                  | Permissions, browser data and connections, the bot network, and channels                             |
| Settings: Extensions              | Plugins, models, skills, MCP servers, scripts, web search services, and apps                         |

The [Settings reference](ui/SETTINGS.md) explains save behavior and routes.

## Conversations and tools

Start a new chat or select an existing session in the sidebar. Enter a request and send it; while a run is active, use Stop to cancel, or send another message to queue it as a follow-up. Tool activity shows what the assistant requested, its inputs, output, and errors. Expand a step when you need to inspect an action.

Attach files through the composer, or drop or paste them into it. Queued files remain with the session as drafts and submitted files appear in the conversation. The composer refuses a file that the selected model cannot take or that is too large; a file the model does not take after all, or text that is not UTF-8, stops the message with an error that names the file, and the message returns to the composer. Type `/` for skills, bots, task commands, apps, and files, and `@` to mention a bot or a folder.

Review inline questions and permission requests when they appear.

Chat history persists locally. Rename, clear, compact, export, pin, archive, or delete a session from its sidebar context menu. Clear and compact require confirmation; archive and delete can be undone for six seconds. **Chat history** in Settings → Chat also lists archived chats and offers confirmation-backed deletion. A chat in **Anonymous mode** uses no memory and no profile, and is erased when the app restarts; in a workspace other than Personal it stays until you delete it. See [Home](ui/HOME.md) for exact composer, transcript, and session behavior.

### Permissions

Review **Settings → Permissions** before asking the assistant to change files or run commands outside its workspace. Locations are trusted or blocked separately for reading, writing, and running commands; blocked locations take precedence. Interactive requests offer **Deny** and, where they apply, **Allow once**, **Allow for 1 hour**, **Trust this location**, or **Allow always**.

Scheduled tasks cannot stop to ask for approval: an operation requiring an interactive decision is denied. OS device permissions and command sandbox readiness remain separate from tool enablement. Disabling a tool is also different from denying a filesystem location.

### Personalization and memory

The assistant keeps three profile files in `~/.kucedr/system`: `IDENTITY.md` for itself, `SOUL.md` for its tone and limits, and `USER.md` for you. Each file is created when its profile is first saved. Tell the assistant what to change and it updates the file. Durable memory is managed separately under `~/.kucedr/memory`.

Memory is captured and updated asynchronously from saved conversations. You can also ask the assistant to remember, correct, or forget a fact; it asks before it changes the memory. Use **Settings → Memory** to turn memory on or off, select its model and type, and edit or delete single items. Memory, conversation history, and folder indexing are separate stores; deleting one does not imply deleting all of them.

## Workspaces

The switcher at the top of the sidebar creates workspaces and changes the one this window shows. A new workspace is a folder you pick. Each workspace has its own files, chats, browser data, scheduled tasks, and trusted locations. The Library, memory, knowledge, plugins, and keys are shared. Work goes on in a workspace when its window shows another one. The default workspace, **Personal**, keeps its files in `~/.kucedr/workspace`.

A workspace can be a **Sealed case**. It then has a Library, memory, and knowledge of its own, and a case log with the pages and screenshots captured in it, which can be exported as evidence. The log does not record what a bot does on a coding agent or in a terminal. See [Workspaces in Settings](ui/SETTINGS.md#workspaces).

## Bots

A bot is an agent with its own prompt, model, tools, and chats. Create one with **New bot** in an empty chat or in the **Bots** section of the sidebar. Give it a name and say what it does; then choose its model, its folder, its skills and tools, and which tools ask you first. In place of the bot's model, a coding agent such as Claude or Codex can answer in a chat of the bot, or work there in its own terminal program. Sign in to coding agents in **Settings → Coding**.

A bot can also have background tasks. A task runs when you start it, on a schedule, when files or a web page change, when the app starts, on a web request, when another bot ends its work, when another task of the same bot or of another bot starts or ends, or when the computer wakes, is unlocked, comes online, or switches to battery. The assistant and other bots can hand work to a bot too. Deleting a bot moves its chats to the main chat list and deletes its memory.

**Settings → Bot network** lets your bots exchange tasks with the bots of other users. It is off by default and needs a Kucedr account, and no bot is listed there yet. See [Bots](FEATURES.md#bots).

## Browser and terminal

The browser pane opens next to the chat, with tabs, bookmarks, history, downloads, and saved passwords. A tab can be private or use a Tor or proxy connection, or a VPN when a plugin provides one; none does yet. **Settings → Browser** sets up those connections and imports data from other browsers. The assistant can open pages and act on them in this pane; a colored border shows when it does, and Stop ends it.

`` Ctrl+` `` opens the terminal in the place of the chat, in the folder of the workspace; **Terminal sessions** in the sidebar lists its shells. Its shells keep running while it is closed.

## Voice and generated media

Configure transcription for dictation, speech synthesis for reading responses aloud, and a realtime model for spoken conversations. These are independent selections.

1. Select the transcription and speech synthesis models in **Settings → Chat**, and the realtime model in **Settings → Voice**.
2. Check microphone access in **Settings → General** and grant OS permission if prompted.
3. Use **Dictate** to speak into the composer and confirm the transcript, or **Voice** to talk with the assistant.
4. End the Voice session to release capture and playback resources, or choose **Continue as text** to keep it as a chat.

For images, music, sound, or video, connect a provider that has such a model, select it in **Settings → Chat**, then ask the assistant in chat. Of these, the built-in Kucedr plugin has only an image model. Agent-generated media appears inline and is saved to the Library (`~/.kucedr/library`) by default; supported context-menu actions open, reveal, or save local output. Request a specific directory to save elsewhere. Recordings, browser screenshots, and browser PDFs use the same default. The Library also holds files you import into it. [Providers](PROVIDERS.md) lists the providers for each kind of model.

The microphone, camera and screen tests live under **Settings → General → Microphone, camera and screen**. On macOS, changing Screen Recording permission may require quitting and reopening the same installed app. Development and packaged apps can have different permission identities.

## Scheduled tasks

Create a task under **Background tasks** in the sidebar or in **Settings → Background tasks**, or ask the assistant to create one with a clear prompt and schedule. A task that the assistant creates waits for you, and so does one it changes in what it may do, such as its instructions, start, folder, tools, model or limits: open it, check its settings, and choose **Approve**. A task can start on a schedule, when files or a web page change, when the app starts, on a webhook, when a bot ends its work, when another task starts or ends, or when the computer wakes, is unlocked, comes online, or switches to battery. It runs on a model, with limits on tokens and cost, or on a coding agent. Its page runs it now, shows its history, changes its settings, and deletes it. Finished runs leave their results in **Reports**.

Keep Kucedr running: tasks start only while the app is open, and a run missed meanwhile can be made up at the next start. A failed run shows on the task and raises a notification, and the task goes on starting: delete it, or set it to start only by hand, when it should stop. Verify an automation with **Run now** and inspect its result before relying on it unattended.

## Knowledge and folder retrieval

Folder retrieval, also called retrieval-augmented generation (RAG), indexes selected local folders and returns relevant passages to the agent. It reads text, HTML, PDF, and Office files. It complements memory and conversation history; these are not interchangeable backups.

To configure folder retrieval:

1. Install a provider with an embedding model in **Settings → Plugins** and save its key on the plugin's page.
2. Open **Settings → Knowledge**, turn it on, and choose source folders with the folder picker.
3. Select the embedding model and approve embedding access.
4. Keep Local SQLite, or select a remote database that a plugin offers. A remote database keeps a copy of the index: enter its account details on its page in **Settings → Scripts** and approve remote storage too. Without a key there, Vector DB uses the one of the Pinecone plugin while that plugin is on.
5. Run indexing, inspect the published model and dimensions, and test a query to verify expected passages and paths. Minimum similarity filters results; scores vary by model.
6. Choose an indexing frequency or custom cron expression and time zone. The next run is displayed; scheduled jobs run while Kucedr is running. Manual and scheduled runs share a single job and can be cancelled.

Retrieval queries search a local SQLite index using the same model that created its vectors. Unchanged files reuse embeddings; changed files are embedded again and deleted files leave the next generation. A failed scan preserves the previous index; a successful empty scan clears local results. A subfolder that cannot be read, or lies more than 12 levels deep, is skipped and listed with the skipped files, and the rest is indexed. Model, endpoint, and source selection changes require a rebuild. Consent is bound to the configured service and account. Export and purge controls are scoped to the displayed local or remote data. Read the selected scope before using Purge.

## Connect external capabilities

### Skills, plugins, and MCP

A plugin can package model providers, MCP servers, skills, apps, scripts, web search services, themes, and channels. Install, update, disable, and remove plugins in **Settings → Plugins**; a new one is on at once, and its page holds its key and settings. Two are built in: Bootstrap, with core skills and apps, which is always on, and Kucedr, with the models of the Kucedr account. Plugin code runs with the same trust as the app, so install only plugins you trust. Installation and manifest rules are documented in [Plugins](PLUGINS.md).

Skills provide instructions and resources the agent can load. They come with plugins, from folders you link in **Settings → Skills**, and from `~/.kucedr/skills`, where the assistant saves the skills you ask it to make. The Skills page shows their details and diagnostics.

Model Context Protocol (MCP) servers expose tools through remote HTTP or local commands. Installing a plugin turns on the servers it offers, except one that still needs a setting, such as Microsoft's tenant ID. You can also place a local package under `~/.kucedr/mcp/servers`, which stays off until you turn it on. In **Settings → MCP Servers**, configure the credentials of a server, test the connection, and inspect its tools before relying on it. Authentication depends on the server; turning a server on is not proof that authentication or tool execution succeeded. MCP tools ask before each use unless you allow them.

### Channels

A channel plugin, such as Telegram, lets you write to the assistant from a chat app while Kucedr runs. Switch it on in **Settings → Channels**, choose **Get a code**, and send `/link` with the code to the channel's account. A channel you add there for a second account talks to one of your bots instead. Nobody can approve a request there, so in these chats the assistant or the bot does without asking what it would ask about in Home. Link only accounts of your own. See [Channels](CHANNELS.md).

## Data, backup, and privacy

Kucedr stores its data under `~/.kucedr` (in the user's home directory on each platform). **Settings → General** can open the data folders. See [Architecture](ARCHITECTURE.md) for the storage map.

To back up folders, open **Settings → Cloud**. Select the storage service, enter its bucket, keys, and backup passphrase on the script's page, choose folders and a schedule, and run a backup. Review operation status for transferred files or errors. Restore requires confirmation and can overwrite matching local files; preserve any local versions you need before restoring. Folder backup is separate from account authentication; see [Backup](BACKUP.md) and [Cloud architecture](CLOUD.md).

Prompts, selected files, tool inputs, and generated data can leave the device through configured model providers, search services, MCP servers, channels, and storage. Local-only account mode does not make these services offline. **Settings → Privacy** lists the services that receive data. It can also lock the app, hide keys and personal details from the model, and limit the sites that commands reach.

Chats, memory, attachments, the profile, and browser history, bookmarks, and tabs are encrypted by default with a key in the system keychain. Workspace files, the Library, and the knowledge index are not, so do not treat the entire data directory as encrypted.

Kucedr checks for updates when it opens and every four hours. A button in the sidebar offers a new version: on macOS it opens the release page, on Windows and Linux it installs the update. **Settings → General** selects stable or beta releases, or turns the checks off.

## Troubleshooting

| Symptom                            | Check                                                                                                                         |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Setup finishes but chat fails      | Saved provider key or account sign-in, the chat model, network access, and the returned provider error                        |
| A tool is unavailable              | Its permission in Settings → Chat, its plugin or MCP server, connection diagnostics, and the tools chosen for the task or bot |
| A file or command action is denied | Target paths, blocked locations, sandbox readiness, and whether the run can request approval                                  |
| Dictation or voice fails           | Correct model for the service, Microphone in Settings › Permissions, and the inline error                                     |
| Indexing is disabled               | Enabled state, database, embedding model, folders, index name, and matching disclosures                                       |
| Backup controls are unavailable    | Selected storage service, chosen folders, and current operation/loading status                                                |
| An app is missing or will not open | Its plugin is on, valid manifest, built entry file, and the Apps error; see [Apps](APPS.md)                                   |
| Scheduled work does not run        | Kucedr is running, the task is approved, its tools, schedule, and ceilings, model access, and trusted locations               |
| A channel does not answer          | Kucedr is running, the channel is on, and the sender is linked                                                                |

For development failures, follow [Development](DEVELOPMENT.md). For a security issue, follow [Security](../SECURITY.md).

## Implementation references

- [Routes](../src/renderer/src/router.tsx) and [Settings navigation](../src/renderer/src/pages/settings/navigation.ts)
- [Assistant settings](../src/renderer/src/pages/settings/pages/assistant/Page.tsx)
- [Workspace folders and stores](../src/main/workspaces/build.ts)
- [Bots](../src/renderer/src/pages/home/bots/)
- [Browser pane](../src/renderer/src/pages/home/browser/)
- [Task settings](../src/renderer/src/pages/settings/pages/tasks/Page.tsx)
- [Folder retrieval settings](../src/renderer/src/pages/settings/pages/knowledge/Page.tsx)
- [Backup controls](../src/renderer/src/pages/settings/pages/cloud/Page.tsx)
- [Agent knowledge implementation](../src/main/agent/knowledge/)
