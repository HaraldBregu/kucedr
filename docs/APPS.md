# Apps

An app is a small local web page (HTML, scripts and styles in one folder) that Kucedr opens in a desktop window of its own or inside the main window in place of the chat. Apps come only with plugins: the built-in Bootstrap plugin ships 17 games and tools, and any other enabled plugin can add more. A user meets apps in **Settings › Apps** (`/settings/apps`), in the slash menu of the prompt and in the command menu. A plugin author meets them as the `apps/<id>/` folder of a plugin.

The Workspace page of the main window is not an app; it is described in [Workspace](ui/WORKSPACE.md).

## What you get

- Seventeen bundled apps: games, a calculator, a clock, a unit converter, a habit tracker and a Markdown notes editor.
- The apps of every enabled plugin, listed and opened from one Settings page.
- Three opening modes: inside the main window, in a window of its own, or both.
- A private key/value store and a private files folder for each app. Kucedr keeps them outside the plugin, so a plugin update does not lose them.
- Model calls for apps in a window: text, pictures, sound, video, speech, transcription and embeddings, through the providers set up in Kucedr.
- Window settings per app that the user can change.

## Where apps come from

An app is the folder `apps/<id>/` of a plugin. The folder name is the app's ID: it starts with a lowercase letter or a digit and continues with lowercase letters, digits, `_` or `-`. The folder holds a `manifest.json` (or a `package.json` with the same facts) and an `.html` entry file. [App contributions](plugins/apps.md) lists every manifest field.

- An app is listed only while its plugin is enabled. Bootstrap cannot be disabled, so its apps are always there.
- Kucedr runs the files as shipped. It never installs dependencies and never builds an app, so the entry and everything it loads must already be in the folder.
- When two plugins ship the same app ID, built-in plugins come first, then the plugin installed first. The later app is not listed. An install from the catalogue refuses such a plugin with "apps/{{id}} is already provided by {{name}}."
- An install from the catalogue checks every app's manifest and entry and fails when one is broken. In a plugin folder copied in by hand, a broken app is left out without a message.
- Disabling or uninstalling a plugin closes the open windows of its apps. The app's data and its window settings stay on disk (see [App data](#app-data)).

How plugins are installed, enabled and removed is in [Plugins](PLUGINS.md) and [Installing plugins](plugins/install.md).

## Opening an app

| Place                                                       | What it does                                                                   |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------ |
| **Settings › Apps**, **Open** on a card                     | Opens the app in its own mode.                                                 |
| The app's page in Settings                                  | **Open**, and **Open in window** for an app with mode `both`.                  |
| Slash menu of the prompt, group **Apps**                    | One entry per app. In the bots window only apps with mode `window` are listed. |
| Command menu, category **Apps**                             | One entry per app, with its icon and description.                              |
| A plugin's page in **Settings › Plugins**, section **Apps** | Links to the app's page.                                                       |

The **Apps** group of the slash menu also lists **Browser** and, outside the bots window, **Terminal**. Those are parts of Kucedr, not apps.

Opening an app whose window is already open brings that window to the front. There is one window per app.

## Opening modes

The optional top-level `mode` of the app's `manifest.json` (or `kucedr.mode` in `package.json`) decides where it opens:

| `mode`                | Opens                                                                             | Window settings      |
| --------------------- | --------------------------------------------------------------------------------- | -------------------- |
| `extension` (default) | Inside the main window, in place of the chat on Home                              | Not used             |
| `window`              | In its own desktop window                                                         | The `window` section |
| `both`                | Inside the main window; **Open in window** on the app's page opens its own window | The `window` section |

```json
{
	"title": "Tetris",
	"description": "Stack falling tetrominoes, clear lines and level up to chiptune music.",
	"mode": "window",
	"metadata": {
		"version": "1.0.0",
		"category": "games",
		"entry": "index.html",
		"image": "icon.svg"
	},
	"window": {
		"width": 420,
		"height": 620,
		"resizable": false,
		"maximizable": false,
		"transparent": false,
		"titleBarStyle": "hidden"
	}
}
```

`metadata.image` (avif, jpg, jpeg, png, svg or webp inside the app folder) is the app's icon in Settings › Apps, the command menu and the home sidebar.

### Inside the main window (extension mode)

Home shows the app in place of the chat, under a header with the app's title and a close button. While it is open, the app is also listed in the home sidebar. Opened from a page that shows no chat, Kucedr goes to `/home` first.

The app runs in a frame with `sandbox="allow-scripts allow-downloads"`, loaded from `kucedr-app://<id>/<entry>`. Its files are served with this content policy:

```text
default-src 'none'; script-src kucedr-app:; style-src kucedr-app: 'unsafe-inline'; img-src kucedr-app: data:; font-src kucedr-app: data:; media-src kucedr-app: data:
```

In user terms: the app can run its own script files and show its own pictures, fonts and media, and nothing else. It has no network access and no inline scripts. It gets none of Kucedr's objects (`window.app`, `window.models`), and the frame has no browser storage of its own. The only thing it can keep is its key/value store, through messages to the page around it (see [App data](#app-data)).

None of the bundled apps uses this mode.

### In its own window (window mode)

The app gets a desktop window with the size and frame its manifest asks for. Inside, Kucedr's shell page hosts the app in a sandboxed view with context isolation and no Node access. All app windows share one browser session, `persist:kucedr-apps`, which is separate from the session of the main window.

- The app can move only within its own address, `kucedr-app://<id>/`. A web or `mailto:` link to anywhere else opens in the system browser, unless it carries one of the keys or tokens saved in Kucedr; other links do nothing. The app cannot open windows of its own.
- The no-network rule above applies to apps inside the main window only. An app in its own window may load pages, scripts and data from the internet.
- Developer tools are available only when Kucedr runs from the repository.
- The window appears once both the shell and the app's page have loaded.
- Closing the window lets the page finish its `beforeunload` work first. When Kucedr quits, each app page gets one second to end.
- An app with mode `extension` is refused here: "{{title}} only opens inside Kucedr."

## What an app window may call

An app window loads the same preload script as the main window, so the same objects exist on `window`. The main process checks who is calling and refuses most calls from an app.

| Area                                                                                                                                                  | From an app in its own window                                                                                                                                                                        |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Its own data: `window.app.getAppStoreValue`, `setAppStoreValue`, `deleteAppStoreValue`, `readAppStoreFile`, `writeAppStoreFile`, `deleteAppStoreFile` | Allowed. The app ID comes from the calling window, never from an argument, so an app reaches only its own data.                                                                                      |
| Models: `window.models` (`text`, `embedding`, `image`, `sound`, `video`, `voice`, `transcribe`)                                                       | Allowed: generate and stream text, make embeddings, pictures, sounds, videos and speech, transcribe audio, and read which provider, model and options are selected. Changing a selection is refused. |
| Look: theme and colours, language, font, zoom                                                                                                         | Reading is allowed, and the app is told when the theme changes. Changing is refused.                                                                                                                 |
| Its window: `window.win.setNavigationBarOptions`, `onNavigationBarButtonClick`                                                                        | Allowed (see below).                                                                                                                                                                                 |
| Workspace files: `window.agent.listWorkspaceFiles`, `readWorkspaceFile`, `writeWorkspaceFile` and the other workspace file calls                      | Refused, except for the bundled Notes app.                                                                                                                                                           |
| Settings, chats, bots, tasks, plugins, skills, MCP servers, the terminal, coding agents and the other privileged calls                                | Refused.                                                                                                                                                                                             |

Model calls use the providers and keys set up in Kucedr, so they count as your own use and are billed like any other call to that provider or to your Kucedr account. A generated picture, sound, video or voice file is also saved in the Library of the default workspace, as when the assistant makes one. Text passed to `window.models.voice.synthesize` is cut at 4,096 characters.

Of the permissions a web page can ask for, an app window gets full screen and writing text to the clipboard. The microphone, the camera, screen capture and reading the clipboard are refused.

### Navigation bar

A window app can ask its window to draw a bar above the page: `window.win.setNavigationBarOptions({ leftButtons, rightButtons })` shows it, `null` removes it, and `window.win.onNavigationBarButtonClick(callback)` receives the ID of a clicked button. The bar is 48 px high. Each side takes at most 6 buttons. A button has a unique `id`, a `label`, an `icon` and the optional switches `disabled`, `expanded` and `pressed`; text is at most 120 characters. Seven icons exist: `panel-left`, `panel-right`, `plus`, `settings`, `search`, `refresh` and `more-horizontal`. Options that break one of these rules are ignored. On Windows and Linux the bar also holds the application menu button and the window controls. No bundled app uses the bar.

## App data

Every app has a private store and a private files folder that Kucedr keeps in its data folder, not in the plugin:

| Location                              | Contents                                                                   |
| ------------------------------------- | -------------------------------------------------------------------------- |
| `~/.kucedr/apps/<id>/data/store.json` | The app's key/value store                                                  |
| `~/.kucedr/apps/<id>/data/files/`     | The app's files                                                            |
| `~/.kucedr/apps/<id>/window.json`     | Window settings the user changed (see [Window settings](#window-settings)) |

Kucedr run from the repository uses `~/.kucedr_debug` instead of `~/.kucedr`.

- **Values.** A key is a non-empty string other than the reserved names `__proto__`, `constructor`, `prototype` and `__internal__`. A value is JSON: null, a boolean, a finite number, a string, or arrays and plain objects of those.
- **Files.** A path is relative, with `/` between its parts, and stays inside the app's `files` folder; `.` and `..` parts, backslashes and absolute paths are refused, and so is a path that leads through a link. Content is bytes (`Uint8Array`). A file is written to a temporary name first and then moved into place.
- **Size.** The code sets no limit on the size of a value, of a file or of the folder.
- **From a window.** All six `window.app` calls above.
- **From inside the main window.** Values only. The app posts `{ kucedrStore: <number>, op: 'get' | 'set' | 'delete', key, value }` to `window.parent`, and the host answers with `{ kucedrStore, value }` or `{ kucedrStore, error }`. The `store.js` that fourteen of the bundled apps share is a small wrapper that picks the right way.
- **Protection.** `store.json` and the files are written with owner-only file permissions. They are plain files: Kucedr's encryption of its own data does not cover them (see [Privacy](PRIVACY.md)).
- **Backup.** A backup that includes Kucedr's data folder takes each app's `data` folder and nothing else from `apps/`, so `window.json` is not in it (see [Backup](BACKUP.md)).
- **Removal.** Disabling or uninstalling the plugin leaves `~/.kucedr/apps/<id>/` in place. The data is there again when the plugin comes back. To remove it, delete the folder.

## Window settings

A `window` or `both` app opens with the values of its manifest's `window` section. What the manifest leaves out comes from Kucedr's defaults:

| Manifest key    | Label in Settings           | Default   | Allowed                                               |
| --------------- | --------------------------- | --------- | ----------------------------------------------------- |
| `width`         | **Default width (px)**      | 820       | Whole number from 1 to 32768                          |
| `height`        | **Default height (px)**     | 640       | Whole number from 1 to 32768                          |
| `minWidth`      | **Minimum width (px)**      | 620       | Whole number from 1 to 32768, not above the width     |
| `minHeight`     | **Minimum height (px)**     | 480       | Whole number from 1 to 32768, not above the height    |
| `resizable`     | **Allow resizing**          | on        | on, off                                               |
| `maximizable`   | **Allow maximizing**        | on        | on, off                                               |
| `frame`         | **Show system frame**       | on        | on, off                                               |
| `transparent`   | **Transparent background**  | on        | on, off                                               |
| `alwaysOnTop`   | **Always on top**           | off       | on, off                                               |
| `type`          | **Window type**             | `normal`  | `normal`, `panel` (macOS), `toolbar` (Windows, Linux) |
| `titleBarStyle` | **Title bar style (macOS)** | `default` | `hidden`, `hiddenInset`, `default`                    |

A manifest that gives a size smaller than the default minimum, and no minimum of its own, gets its size as the minimum. On macOS, a title bar style other than `default` puts the window buttons 16 px from the left and 17 px from the top, over the app's page.

The user changes these on the app's page, section **App settings** ("Changes apply the next time you close and reopen this app."):

- **Window values** is **Default** ("Use Kucedr's default window values.") or **Custom** ("Set window values for this app."). The form starts on **Custom** whenever a value differs from Kucedr's defaults, which is the case for every bundled app.
- With **Custom**, each change is saved by itself 300 ms later ("Saving...", then "Window settings saved."). While a number is not valid, nothing is saved and the form says "Enter whole numbers from 1 to 32768. Minimum dimensions cannot exceed default dimensions."
- The values go to `~/.kucedr/apps/<id>/window.json`, never into the plugin, so a plugin update keeps them. Once that file exists, it replaces the manifest's `window` section as a whole.
- **Default** therefore means Kucedr's values from the table, not the ones the app's author chose. To get the author's values back, delete `window.json`.

## The bundled apps

All seventeen are in `resources/plugins/bootstrap/apps/` and have mode `window`, version 1.0.0 and a hidden title bar. Fourteen keep their state in the app store. Arcade's games use the browser storage of the app session instead, and Retro and Tetris use neither.

| App       | ID          | Category     | Window             | What it is                                                                                   |
| --------- | ----------- | ------------ | ------------------ | -------------------------------------------------------------------------------------------- |
| Arcade    | `arcade`    | games        | 640×800, resizable | Seven classics: Space Invaders, Breakout, Asteroids, Lunar Lander, Galaga, Pac-Man and Snake |
| Bubbles   | `bubbles`   | games        | 400×640            | Aim, bounce and pop groups of three or more matching bubbles                                 |
| Calc      | `calc`      | utility      | 300×540            | Pocket calculator with keyboard input and a tape of recent results                           |
| Clock     | `clock`     | utility      | 340×520            | Stopwatch, countdown timer, pomodoro timer and world clock                                   |
| Convert   | `convert`   | utility      | 340×400            | Length, mass, temperature, data and time units; colours between hex, RGB and HSL             |
| Habits    | `habits`    | productivity | 400×460            | Daily habits on a seven-day grid, with streaks                                               |
| Kids      | `kids`      | kids         | 600×520            | Six games for ages 5 to 7: counting, letters, pairs, shapes, painting and patterns           |
| Merge     | `merge`     | games        | 400×560            | Slide numbered tiles and merge matching pairs                                                |
| Mines     | `mines`     | games        | 680×520            | Clear a hidden minefield using the numbers as clues                                          |
| Notes     | `notes`     | productivity | 820×560, resizable | Markdown notes in a folder of the workspace                                                  |
| Retro     | `retro`     | games        | 820×540, resizable | Seventeen retro games from htmlgames.com, played online                                      |
| Reversi   | `reversi`   | games        | 440×610            | Reversi against the computer on an eight-by-eight board                                      |
| Solitaire | `solitaire` | games        | 720×640            | Klondike patience                                                                            |
| Sudoku    | `sudoku`    | games        | 420×620            | The nine-by-nine number grid                                                                 |
| Tetris    | `tetris`    | games        | 420×620            | Falling blocks with chiptune music                                                           |
| Tiles     | `tiles`     | games        | 600×500            | Clear a layered stack by matching pairs of free tiles                                        |
| Homeward  | `triangle`  | games        | 960×600, resizable | A small cave platformer                                                                      |

**Notes** is the only app that may use workspace files. It works on the `.md` files of one folder of the default workspace, which the user picks on first use, and keeps that folder, the open note and the state of its sidebar in its store. An edit is saved 500 ms after the last change. A note with formatting the editor would lose opens read-only. When a note changed on disk while it was being edited, the edits are saved as a new note named "`<name>` (edited)". `Cmd/Ctrl+N` makes a new note.

**Retro** loads its games and their pictures from `cdn.htmlgames.com`. It needs the internet, and that site sees the requests. The other bundled apps load nothing from the internet.

## Settings › Apps

`/settings/apps` has the title **Apps** and the description "Manage and open your installed apps.". It has a search field and category filters, and lists the apps by ID. A card shows the icon, title, description, version and author, and an **Open** button. The author is the manifest's `author` or, without one, the plugin's author. With no app at all the page says "No apps installed".

A click on a card opens the app's page, `/settings/apps/<id>` (the old address `/settings/apps/appdetails/<id>` leads there too). It shows:

- the icon, title and description, and the rows **ID**, **Version**, **Category**, **Author** (only from a top-level `author` in the manifest) and **Plugin**, plus one row, titled with its key, for any further key the manifest's `metadata` holds (the bundled apps show their author this way, as `author`);
- **Open**, and **Open in window** for an app with mode `both`;
- **Configuration**, which always says "No configuration available.": apps have no settings of their own on this page;
- **App settings**, the window form, for apps with mode `window` or `both`.

An app of a plugin has no delete button: disable or uninstall its plugin instead. Failures on these pages read "Unable to load apps." and "Unable to open the app.".

## Texts that do not match the interface

- An app page for an unknown ID says "Add an app folder that contains a manifest.json and entry file.". No button, menu or page adds an app folder; the way to add an app is a plugin.
- The bundled `plugin-creator` skill mentions a debug section of **Settings › Apps**. That section does not exist.

To try an app while writing it, put it in a plugin folder and enable that plugin (see [Installing plugins](plugins/install.md)).

## Troubleshooting

- **App not listed:** check that its plugin is enabled, that the folder name is a valid ID, that the manifest is valid and that the entry file exists. Then open **Settings › Apps** again; the list is read when the page opens.
- **Missing entry:** build the app before packaging the plugin. Kucedr never runs `npm install`, so everything the app needs must be in its folder.
- **Edits do not appear:** an app runs the files in its plugin's folder. Update the plugin, then close the app's window and open it again.
- **A model call fails:** check the provider and model chosen in Kucedr and read the error. A plain browser preview of the app has no `window.models`.
- **Window settings seem unchanged:** close the app's window and open it again. Opening an app that is already open only brings its window to the front.

## Implementation reference

| Path                                                                                                                                          | Role                                                                                                   |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `src/main/apps/`                                                                                                                              | App list, manifest reading, IDs, window creation and closing, store and files, window settings         |
| `src/main/apps/app_list.ts`, `app_plugins.ts`, `app_directory.ts`                                                                             | Where apps are read from and which one wins an ID                                                      |
| `src/main/apps/app_render.ts`, `app_load.ts`, `app_destroy_all.ts`                                                                            | The app window: one per app, show, close, quit                                                         |
| `src/main/apps/app_values.ts`, `app_files.ts`, `app_registry.ts`                                                                              | The store, the files folder, and which window belongs to which app                                     |
| `src/main/window_factory.ts`, `src/main/protocol.ts`                                                                                          | The sandboxed view, navigation limits, the `kucedr-app://` scheme, content policy, permission requests |
| `src/main/ipc/apps.ts`, `src/main/ipc/app_store.ts`                                                                                           | IPC for the list, opening, window settings and the store                                               |
| `src/main/ipc/core/trusted.ts`, `core/model.ts`, `core/agent_renderer.ts`, `src/main/ipc/models.ts`                                           | Who may call what: privileged calls, model calls, workspace file calls                                 |
| `src/shared/installed_app_types.ts`, `app_window_settings.ts`, `app_window_validate.ts`, `app_window_resolve.ts`, `navigationbar_validate.ts` | Modes, window defaults, validation                                                                     |
| `src/renderer/src/hooks/app.ts`, `src/renderer/src/pages/home/components/ExtensionPage.tsx`                                                   | Opening by mode; the host of an app inside the main window                                             |
| `src/renderer/src/AppWindow.tsx`, `src/renderer/src/components/app/navigationbar/AppShell.tsx`                                                | The shell page of an app window                                                                        |
| `src/renderer/src/pages/settings/pages/apps/`                                                                                                 | **Settings › Apps** and the app's page                                                                 |
| `resources/plugins/bootstrap/apps/`                                                                                                           | The bundled apps                                                                                       |

For repository setup and checks, see [Development](DEVELOPMENT.md). For the whole feature list, see [Features](FEATURES.md).
