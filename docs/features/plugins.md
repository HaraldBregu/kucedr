# Plugins, apps, scripts, and themes

## Plugins

Guide: [Plugins](../PLUGINS.md) · [Plugin guide, one page per part](../plugins/README.md)

A plugin is a folder named after its id, with a `manifest.json` and one or more contribution folders. Plugins add model providers, web search services, MCP servers, skills, apps, scripts, themes and a chat channel. **Settings › Plugins** installs plugins from the catalogue, updates and removes them, and shows what each adds. Two plugins ship with the app; every other one comes from the catalogue or is copied in by hand.

### What a plugin is

- **Folder and manifest.** Built-in plugins live in `resources/plugins/<id>/`, installed ones in `~/.kucedr/plugins/<id>/` (`~/.kucedr_debug/plugins` under `npm run dev`). The manifest needs `schemaVersion` 5, an `id` in lowercase kebab-case that equals the folder name, `title`, `version` (semver), `description` and `author`. It is checked strictly: an unknown key, or a plugin without any contribution, fails the whole plugin, and the error shows on the plugin's row and page. See [plugins/manifest.md](../plugins/manifest.md).
- **Optional manifest fields.** `categories`, `website` (https only), `minAppVersion` (an older app does not load the plugin), `icon` and `iconDark` (a png, svg, jpg or webp file in `assets/`, at most 256 KB), `iconFullBleed`, `order`, `capabilities`, `settings.inputSchema`, and the provider fields. An installed plugin may not contain symbolic links.
- **Rules for contributions.** The ids of a kind are the names of its child folders; `README.md` and dot files are skipped, and any other loose file fails the plugin. A plugin has at most one channel. When two plugins offer the same script name or app id, built-in plugins come first, then the order of installation; the later one is left out without a message.
- **Provider plugins.** The properties of `settings.inputSchema` become the provider's settings: one with `"format": "password"` is a secret, and one named `baseUrl` is the editable base address. The only service type is `SEARCH_ENGINE`, used for web search. `"authentication": "account"` (the Kucedr account) is accepted from built-in plugins only. See [Providers](../PROVIDERS.md) and [DYNAMIC_PROVIDERS.md](../DYNAMIC_PROVIDERS.md).
- **Capabilities and asking again.** A manifest can declare what the tools of the plugin's remote MCP servers do: one to four of `read`, `write`, `external` and `spend`. A new install approves the declared list. When an update changes it, the next call of one of those tools asks, and the request shows the old list and the new one; **Allow always** stores the new list. This covers the remote (HTTP) MCP servers of installed plugins only.

| Kind        | In the plugin                                                               | What it adds                                                                               | Guide                                           |
| ----------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| Apps        | `apps/<id>/`                                                                | Small web apps that open in their own window or inside Home                                | [plugins/apps.md](../plugins/apps.md)           |
| MCP servers | `mcp/<id>/`, `mcp/servers.json`                                             | Local and remote tool servers                                                              | [plugins/mcp.md](../plugins/mcp.md)             |
| Provider    | Manifest fields, `models/<id>/manifest.json`, `services/<id>/manifest.json` | Models, web search services, remote MCP servers, vector databases and storage endpoints    | [plugins/providers.md](../plugins/providers.md) |
| Skills      | `skills/<name>/`                                                            | Skills for the assistant, bots and coding agents                                           | [plugins/skills.md](../plugins/skills.md)       |
| Scripts     | `scripts/<name>/`                                                           | Programs that draw in the chat, run the backup, mirror the knowledge index or observe runs | [plugins/scripts.md](../plugins/scripts.md)     |
| Themes      | `themes/<id>/`                                                              | Appearance themes                                                                          | [plugins/themes.md](../plugins/themes.md)       |
| Channel     | `channels/manifest.json`                                                    | One chat app, such as Telegram                                                             | [CHANNELS.md](../CHANNELS.md)                   |

### Bundled plugins

| Plugin    | Id          | Version | Ships                                                                | Disable                                     | Remove |
| --------- | ----------- | ------- | -------------------------------------------------------------------- | ------------------------------------------- | ------ |
| Bootstrap | `bootstrap` | 1.6.0   | 17 apps, 7 scripts, 4 themes, 32 skills                              | Never: "Kucedr's core plugin is always on." | No     |
| Kucedr    | `kucedr`    | 1.3.0   | 8 models paid from the Kucedr account, and the skill `google-search` | **Disable** in the row menu of the list     | No     |

See [plugins/bundled.md](../plugins/bundled.md) and [BOOTSTRAP_SKILLS.md](../BOOTSTRAP_SKILLS.md).

### Catalogue, install and update

- **Catalogue.** One JSON index on GitHub: `index.json` on the `main` branch of `Kucedr/plugins-registry`. Each entry names a GitHub repository and a release; the app reads the plugin's `manifest.json` at that release and downloads `<id>-<version>.tgz` from its release assets. Built-in ids and entries that need a newer app are not offered. When the catalogue cannot be read, the installed plugins are still listed and the error is shown.
- **Install.** **Install** on a row or on the plugin's catalogue page, the plugin step of the start window, or the assistant's `plugin_tool`. An entry without a checksum is refused. The download is https only, also after redirects; its bytes must match the catalogue's SHA-512 checksum, and the plugin inside must have the id and version the catalogue lists. A new plugin is switched on at once. See [plugins/install.md](../plugins/install.md).
- **Checks before anything is written.** The archive's unpacked size and number of entries are checked first, and it is unpacked in a temporary folder that is always removed; only regular files and folders are kept. Every contribution is validated (app manifest and entry, MCP server, script, channel, theme, skill), and an app id that another plugin already provides is refused.
- **Staging and rollback.** The plugin is copied to a staging folder, checked and swapped in. For an update the plugin's channels and workers are stopped first, the old folder is kept until the new one is in place, and the on or off state and the approved capabilities are kept. Leftovers of an install that was cut short are cleared at the next start, and a replaced plugin that went missing is put back.
- **Update.** A row shows **Update** when the catalogue has a newer version. An update is the same catalogue install over the existing folder.
- **MCP servers of a plugin.** Installing turns on the plugin's remote MCP servers and its folder-based local servers; a remote server whose address still needs a value, and servers listed only in `mcp/servers.json`, wait for the user. An update keeps what the user turned off, moves saved servers to a changed address (the sign-in is kept only on the same origin) and removes servers the new version no longer has. See [MCP servers](../MCP.md).
- **A folder copied by hand.** A folder placed in `~/.kucedr/plugins/<id>` is picked up without a restart and listed switched off until the user chooses **Enable**. The checks of single contributions do not run on this route: a broken contribution is left out without a message. A folder that uses the id of a built-in plugin is skipped. The assistant's file tools and sandboxed commands cannot write there, so the bundled skill `plugin-creator`, which builds a plugin with scripts, apps and themes in the workspace, asks for one approved command outside the sandbox to copy it in.
- **Live reload.** Changes in either plugin folder are noticed while the app runs; models, themes, channels and pages refresh. The same refresh runs after a restore from backup.

| Limit                                                                        | Value     |
| ---------------------------------------------------------------------------- | --------- |
| Download of a plugin archive                                                 | 200 MiB   |
| Unpacked size of an archive                                                  | 256 MiB   |
| Entries in an archive                                                        | 10,000    |
| Icon file                                                                    | 256 KB    |
| Wait for a plugin's channels and workers to stop before an update or removal | 5 seconds |

### On, off and removal

- **Disable and enable.** **Disable** and **Enable** in the row menu of the list and, for downloaded plugins, on the plugin's page. A disabled plugin's contributions are not loaded; its row shows **Disabled** and its page says "This plugin is disabled, so its contents aren't loaded. Enable it to see them." Bootstrap can never be disabled. The built-in Kucedr plugin can be disabled from the row menu only.
- **Uninstall.** **Uninstall {{name}}** in the row menu or **Uninstall** on the page, after the dialog **Uninstall plugin?**. It deletes the folder and what Kucedr saved for the plugin: settings and secrets, the settings of scripts no other plugin provides, its MCP servers, the provider's keys and its search services. Its channels are switched off, their links are cleared, and open windows of its apps are closed. What the plugin keeps outside Kucedr's folder stays, and so does the data its apps saved. Built-in plugins cannot be removed.

### Settings pages

| Route                                                                | Page                                                                                                                                                                                                                                                    |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/settings/plugins`                                                  | **Plugins**, in the group **Extensions**: one searchable list of installed and catalogue plugins, with the filters **Built-in**, **Downloaded** and the plugins' own categories. A plugin that failed to load shows **Unavailable** with its error      |
| `/settings/plugins/marketplace/:pluginId`                            | A catalogue plugin that is not installed or has an update: ID, author, **Requires Kucedr**, **Categories**, **Contents**, **Website**, the version and the install button. For a plugin that is installed and up to date it leads to the installed page |
| `/settings/plugins/:pluginId`                                        | An installed plugin: ID, author, source (**Built-in** or **Downloaded**), status (**Enabled**, **Disabled** or **Unavailable**), **Open folder**, **Configuration**, and one section per kind it contains                                               |
| `/settings/plugins/:kind/:providerId/:entryId`                       | One remote MCP server, vector database or storage entry of a provider plugin (`kind` is `mcp`, `database` or `storage`): provider, type, authentication, endpoint and region                                                                            |
| `/settings/services` and `/settings/services/:providerId/:serviceId` | **Services**: the web search services that plugins provide, each **Configured** or **Not configured**. The service's page holds its **API key**, with **Save** and **Remove API key**                                                                   |

- **Sections of a plugin's page.** **Models** (with **Refresh models**, and a filter above 10 models), **Remote MCP servers**, **Vector databases**, **Services**, **Apps**, **MCP servers**, **Skills**, **Themes** and **Scripts**, each only when the plugin has entries of that kind. A section's title shows the count from 5 rows.
- **Configuration.** The plugin's manifest settings as a form on its page, with **Connect**, **Edit API key** and **Reset**; a plugin with none says "No configuration available." Only keys the plugin declares are accepted. Password fields are encrypted with the operating system's secure storage, and the page never gets a saved secret back. The Kucedr plugin shows a **Kucedr account** row with sign-in, and a plugin that signs in with EU Login shows an **EU Login** row with **Sign in with EU Login**, and **Sign in again** and **Reset** once signed in. Values are kept in `~/.kucedr/plugins/settings.json`. See [plugins/settings.md](../plugins/settings.md).
- **Other ways in.** **Plugins** in the sidebar footer menu, the plugins button of an empty chat, the slash menu and the command menu.
- **Links.** A `kucedr://plugins/<id>` link opens the app on that plugin's catalogue page. A link installs nothing.
- **Declared destinations.** The list **Configured data destinations** on **Settings › Privacy** names the hosts each enabled plugin declares in its manifests: providers, models, MCP servers, vector databases, web search, storage, apps and channels. It is what the plugins declare, not a measurement of traffic.

### The assistant's plugin tool

The assistant's tool `plugin_tool` (shown as **Plugin**) works on the same catalogue as the Settings page. `list` and `catalog` take no ids; the other actions take a list of plugin ids and return one result per id, with the state and tool count of each MCP server the plugin brings.

| Action      | What it does                                                                   | Asks first |
| ----------- | ------------------------------------------------------------------------------ | ---------- |
| `list`      | Returns the installed plugins                                                  | No         |
| `catalog`   | Returns the catalogue, each plugin marked as installed and as having an update | No         |
| `info`      | Returns the installed state and the catalogue entry of the named plugins       | No         |
| `install`   | Installs from the catalogue, with the checksum rule above                      | Yes        |
| `update`    | Installs the newer catalogue version of an installed plugin                    | Yes        |
| `uninstall` | Removes an installed plugin with its settings; built-in plugins are refused    | Yes        |

### Not connected

- No button installs a plugin from a file, a folder or a web address. The catalogue and a folder copied by hand are the only ways in.
- Plugins are not updated automatically, and nothing checks for updates in the background. **Update** is always a click or a tool call.
- **Settings › Plugins** shows only a spinner during an install. Download progress and a way to cancel exist in the plugin step of the start window only.
- A plugin's declared capabilities (`read`, `write`, `external`, `spend`) are not listed on its page; they show only in an approval request. The kinds shown beside models there, such as **Chat** or **Speech to text**, are model kinds.
- The bundled `plugin-creator` skill covers scripts, apps and themes. It does not cover providers, channels, or `STORAGE` and `VECTOR` scripts.

## Apps

Guide: [Apps](../APPS.md)

An app is a folder of static web files with an HTML entry, shipped by a plugin. It opens in a desktop window of its own or inside Home in place of the chat. The Bootstrap plugin ships 17 apps: a notes editor, small tools and games. **Settings › Apps** lists the apps and opens them. The built-in Workspace page is a route of the main window, not an app.

### Where apps come from and how they open

- **Source.** `apps/<id>/manifest.json` of an enabled plugin, with `title`, `description` and `metadata` (`version`, `category`, an `.html` `entry`, an optional `image`), and the optional fields `handle`, `author`, `mode` and `window`. Without a `manifest.json`, a `package.json` in the folder is read instead. An app with an invalid manifest or a missing entry is left out without a message, and an app is listed only while its plugin is enabled.
- **Opening.** **Open** on **Settings › Apps**, the group **Apps** of the prompt's slash menu, the command menu, and **Apps** in the sidebar footer menu, which leads to the list. In the bots window the slash menu lists window apps only.
- **In its own window.** One window per app; opening an app that is already open brings its window to the front. The page can move only within its own `kucedr-app://<id>/` address, and a link to anywhere else opens in the system browser. Closing lets the page finish its `beforeunload` work, and when Kucedr quits each app page gets one second to end.
- **Inside Home.** The app replaces the chat, under a header with its title and a close button. It can run only its own script files and show its own pictures, fonts and media. Opened from another page, Kucedr goes to `/home` first.

| `mode`                                    | Opens                                                                  | Network                      | What the app can call                                                         |
| ----------------------------------------- | ---------------------------------------------------------------------- | ---------------------------- | ----------------------------------------------------------------------------- |
| `window`                                  | In its own desktop window                                              | Allowed                      | Its own data (values and files), the models, the navigation bar of its window |
| `extension` (also when `mode` is missing) | Inside Home, in place of the chat                                      | None                         | Its own key/value store, through messages to the page around it               |
| `both`                                    | Inside Home; **Open in window** on the app's page opens its own window | As the mode it was opened in | As the mode it was opened in                                                  |

### What an app may use

- **Its own data.** A private key/value store (`~/.kucedr/apps/<id>/data/store.json`, JSON values) and a private files folder (`~/.kucedr/apps/<id>/data/files/`). The app's id is taken from the calling window, so an app reaches only its own data. The code sets no size limit. The data stays when the plugin is disabled or uninstalled, and a backup of the app data folder takes each app's `data` folder and nothing else of `apps/`.
- **Models.** An app in its own window can call the models set up in Kucedr: text, embeddings, pictures, sound, video, speech and transcription. It does not ask first, and the calls are billed like the user's own. It can read which provider and model are selected, but not change them.
- **Workspace files.** Only the bundled Notes app may list, read and write workspace files. Settings, chats, bots, tasks, plugins, skills, MCP servers, the terminal and coding agents are closed to every app.
- **Web permissions.** An app window gets full screen and writing to the clipboard. The microphone, the camera, screen capture and reading the clipboard are refused.
- **Navigation bar.** A window app can ask its window to draw a bar with a title and buttons above the page, and it receives the clicks. Seven icons exist: `panel-left`, `panel-right`, `plus`, `settings`, `search`, `refresh` and `more-horizontal`. No bundled app uses the bar.
- **Window settings.** The manifest's `window` section sets size, frame and behaviour. Defaults: 820×640, at least 620×480, resizable, maximizable, system frame, transparent background, not always on top, type **Normal**, title bar **Default**. The user's own values for a plugin app are kept in `~/.kucedr/apps/<id>/window.json` and survive a plugin update.

### Settings › Apps

| Route                   | Page                                                                                                                                                                                                                         |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/settings/apps`        | **Apps**: "Manage and open your installed apps." One card per app, with its plugin and **Open**. Without apps: **No apps installed**                                                                                         |
| `/settings/apps/:appId` | One app: ID, version, category, author and plugin; **Open**, and **Open in window** for mode `both`; a **Configuration** section that says "No configuration available."; and **App settings** for modes `window` and `both` |

- **App settings.** **Default** uses Kucedr's window values, **Custom** sets width, height, minimum size, resizing, maximizing, system frame, transparent background, always on top, window type and the macOS title bar style. Sizes are whole numbers from 1 to 32768, and a minimum may not exceed its size. The form saves 300 ms after a change: "Changes apply the next time you close and reopen this app."

### Bundled apps

All 17 open in their own window. Each sets its own window size.

| App                                                              | Kind         | What it is                                                                                   |
| ---------------------------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------- |
| Notes                                                            | Productivity | Markdown notes in a workspace folder the user picks, with a sidebar and a rich text editor   |
| Habits                                                           | Productivity | Daily habits on a seven-day grid, with streaks                                               |
| Calc                                                             | Utility      | A pocket calculator with keyboard input and a tape of recent results                         |
| Clock                                                            | Utility      | Stopwatch, countdown timer, pomodoro timer and world clock                                   |
| Convert                                                          | Utility      | Length, mass, temperature, data and time units, and colours between hex, RGB and HSL         |
| Kids                                                             | Kids         | Six games for ages 5 to 7, spoken in Italian or English                                      |
| Arcade                                                           | Games        | Seven classics: Space Invaders, Breakout, Asteroids, Lunar Lander, Galaga, Pac-Man and Snake |
| Retro                                                            | Games        | Seventeen games from htmlgames.com, played online                                            |
| Bubbles, Merge, Mines, Reversi, Solitaire, Sudoku, Tetris, Tiles | Games        | One game each                                                                                |
| Homeward (folder `triangle`)                                     | Games        | A small cave platformer                                                                      |

- **Notes.** The editor works on the `.md` files of the chosen folder and saves 500 ms after an edit. A file with formatting the editor would lose opens read-only. When the file changed on disk meanwhile, the edits are saved as a second file, "<name> (edited)". `Cmd/Ctrl+N` makes a new note.
- **Retro** loads its games from the internet and needs a connection. No other bundled app names an outside host.

### Not connected

- **Deleting an app.** An app cannot be deleted on its own. A plugin's app goes when its plugin is disabled or uninstalled.
- **Trying an app folder.** The bundled `plugin-creator` skill names a debug section of **Settings › Apps** for this; that section does not exist. To try an app, copy its plugin into the plugins folder.
- **Inside Home.** The mode works, but none of the bundled apps uses it.
- **Google Drive.** Once the Google Drive MCP server is signed in, **Settings › Privacy** lists a destination **Google Drive** for plugin apps. No app can reach Drive through Kucedr: app windows are refused that access, and no page of the app uses it.

## Scripts, hooks, and themes

Guide: [Plugin scripts](../PLUGIN_SCRIPTS.md) · [Plugin script hooks](../PLUGIN_SCRIPT_HOOKS.md)

A script is a small program in a plugin that Kucedr runs with its own built-in Node runtime, so the user needs no Node installed. A script draws in the chat and in Markdown files, runs the backup, mirrors the knowledge index, or is told about tool calls and model calls. A theme is a set of colours and fonts from a plugin. The app never installs a script's dependencies and never builds it.

### Script types

| Type                                | What it does                                                                         | How it runs                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `UI` (the default)                  | Draws a view, such as a chart, in a chat reply or a Markdown file                    | One process per drawing: JSON in, one HTML page out                             |
| `PRE_TOOL_USE`, `POST_TOOL_USE`     | Told about every tool call, before and after                                         | One process per event                                                           |
| `PRE_MODEL_TURN`, `POST_MODEL_TURN` | Told about every model call, before and after                                        | One process per event                                                           |
| `STORAGE`                           | Backs up and restores folders; chosen as **Storage service** on **Settings › Cloud** | A helper process that gets one message and answers with one, with no time limit |
| `VECTOR`                            | Mirrors the knowledge index to a remote vector database                              | The same                                                                        |

- **Manifest.** `scripts/<name>/manifest.json` with `title`, `description` (at most 1,024 characters), `type`, `metadata` (`version`, `category`, `entry`, and an `instructions` Markdown file, required for all but the four hook types), and the optional `inputSchema`, `settings.inputSchema` (text and yes/no properties), `fence` and `height`. The manifest is strict. See [plugins/scripts.md](../plugins/scripts.md).
- **What a script may do.** A script is a program with the rights of the user's account. Only the page a `UI` script prints is locked in a frame. A hook sees the full input and output of each tool call and the text of each reply, and a storage script gets the bucket's keys and the backup passphrase. Install and enable only plugins you trust.

### Scripts that draw

- **In a chat.** The assistant's `application` tool lists the `UI` scripts (`script_list`), reads a script's instructions (`script_load`) and runs it (`script_run`). The result shows as a card in the reply and is drawn again from the stored input in the current theme. A bad input comes back as the script's error text, so the model can correct it.
- **In Markdown files.** In the Workspace editor a code block whose language equals a script's `fence`, for example `chart`, is drawn as the script's view. **Edit** and **Done** switch to a form built from the script's `inputSchema`, and the view is drawn again 400 ms after a change. **Insert script** in the toolbar adds a block with the script's first example.
- **The frame.** The printed page loads in a frame that allows scripts and nothing else: no network, and everything must be inline. The app passes in the theme's colours, the page sets its own height, and a frame loads only when it is near the view.
- **Chart (bundled).** Ten chart types (bar, horizontal bar, stacked bar, line, area, stacked area, pie, doughnut, scatter and radar) from 1 to 200 rows and up to 6 series, with an optional title. Its fence is `chart`.

### Hooks

- **What a hook gets.** The tool hooks get the tool, its input and, afterwards, its output, error flag and duration. The model hooks get the model and the size of what is sent and, afterwards, usage, timings, the reply text and the tool calls.
- **Hooks only observe.** A hook cannot change, block or fail a call. A hook that fails or runs out of time leaves one line in the app's console log, and the run goes on.
- **Timing.** The two `PRE` types are waited for, so a slow hook delays each call by up to 10 seconds. The two `POST` types are not waited for.
- **When a hook runs.** Every enabled hook of a type runs for every event; there is no filter by tool, model or chat. A hook is skipped while one of its required settings is empty or off, and no hook runs in a sealed case or in an anonymous chat. [PLUGIN_SCRIPT_HOOKS.md](../PLUGIN_SCRIPT_HOOKS.md) lists which kinds of run send events.
- **Log hooks (bundled).** **Pre-tool log**, **Post-tool log**, **Pre-model log** and **Post-model log**, each with the settings **Enabled** (off by default) and **Directory**, both required. Each appends one JSON line per event to a daily `.jsonl` file in the chosen folder. Kucedr never rotates or deletes these files, and they hold full inputs, outputs and reply texts as plain text.

### Storage and vector scripts

- **Backup S3 (bundled, `backup-s3`).** The `STORAGE` script behind backup and restore; its page holds the storage connection. Another plugin can provide its own storage script, which then shows in the **Storage service** list. See Backup below and [BACKUP.md](../BACKUP.md).
- **Vector DB (bundled, `vector-db`).** Every `VECTOR` script is offered to Knowledge as a remote vector database. The bundled one mirrors the index to Pinecone: it creates a serverless index (AWS `us-east-1`, cosine) when none exists, refuses an index with another dimension, metric or location, and uploads at most 64 records per request. Search itself stays on the local index. Its **API key** is saved on the script's page ("Stored encrypted and sent only to this script."); with none saved, it uses the key of an installed, enabled Pinecone plugin. See [KNOWLEDGE_VECTOR.md](../KNOWLEDGE_VECTOR.md) and [Knowledge](../KNOWLEDGE.md).

### Settings › Scripts

| Route                           | Page                                                                                                                                                                                                                 |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/settings/scripts`             | **Scripts**: "Browse the scripts provided by your plugins." One card per script of the enabled plugins, with type, category, version, author and plugin. A `UI` script has nothing to set, so its card does not open |
| `/settings/scripts/:scriptName` | One script: version, category, author, **Code fence** and plugin, then what its type needs                                                                                                                           |

- **By type.** A `STORAGE` script shows the storage connection form, and a warning while no backup passphrase is saved. A `VECTOR` script shows the **API key** field. A script with settings shows one row per setting: a switch, or a text field with **Save**, and **Choose folder** for a folder setting.
- **Required settings.** While one is missing, the page says "Fill in the required settings below. The script doesn't run until they are saved."
- **Storage.** Script settings are kept in `~/.kucedr/plugins/settings.json`. They are deleted with the plugin, unless another plugin provides a script of the same name.

### Themes

- **Format.** `themes/<id>/manifest.json` with `id` (the folder name), `title`, and the two maps `light` and `dark` of CSS tokens. A token left out keeps the app's built-in value. Token names are lowercase and written without `--`; a value may not contain `;`, `{`, `}` or `<`. A theme cannot ship fonts or any other file. See [plugins/themes.md](../plugins/themes.md).
- **Choosing.** **Settings › General**, row **Appearance theme**: **Default** or a theme, listed as `<title> · <plugin name>`. The prompt's slash menu has a **Theme** group that previews a theme while the selection moves through it. Light, dark or system mode decides which of the theme's two maps applies.
- **Availability.** A theme applies only while its plugin is enabled; otherwise the app falls back to its built-in look. An invalid theme fails a catalogue install and is left out of a plugin copied by hand.
- **Bundled themes.** AstroVista, Brutal, High Contrast and Lara. AstroVista, Brutal and Lara set 54 to 56 tokens per mode: colours, chart colours, the sidebar, fonts, radius and shadows. High Contrast sets colours only, 32 tokens in light and 33 in dark.

### Limits

| Limit                                     | Value                                             |
| ----------------------------------------- | ------------------------------------------------- |
| Time for one run of a `UI` or hook script | 10 seconds, then the process is killed            |
| Output of one run                         | 2 MB                                              |
| `UI` scripts drawing at the same time     | 3; more wait                                      |
| Drawings kept in the cache                | 32                                                |
| Height of a script's view                 | 80 to 2000 px; 320 px when the manifest sets none |
| One printed page                          | 5,000,000 characters                              |
| Printed pages kept in memory              | 40,000,000 characters in all                      |
| Chart input                               | 1 to 200 rows, up to 6 series                     |
