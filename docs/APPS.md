# Apps

Kucedr runs small local HTML applications inside the main window or in their own desktop windows, as each app's manifest allows. Apps come with plugins. The built-in Bootstrap plugin ships 17 games and tools (`resources/plugins/bootstrap/apps`), such as Tetris, Solitaire, Sudoku, Calc, Clock, Habits, and Notes. Manage apps in **Settings → Apps**.

The Workspace file browser is a page of the main Kucedr window, not an app. See [Workspace](#workspace).

## Install, open, and remove an app

1. Install a plugin that contains the app from **Settings → Plugins**. Its apps appear in **Settings → Apps** while the plugin is on.
2. Use **Open** on the app card to open it in its default mode. Apps also open from the command menu and from the `/` menu of the composer. Click the card for its details: ID, version, category, author, plugin, and window settings.
3. To remove an app that came with a plugin, disable or remove the plugin. Bootstrap is always on, so its apps stay. An app folder you placed in `~/.kucedr/apps/` has a delete button on its details page. Confirming deletion permanently removes the folder and the app's stored data.

An app's folder name is its ID. It must begin with a lowercase letter or a digit, followed only by lowercase letters, digits, underscores, or hyphens. Each card shows the app's version and author; the author comes from the app manifest's optional `author`, or from the plugin that provides the app.

The page has a search field and a category filter, and lists apps by ID. Opening an already open app focuses its existing window.

Sources: [Settings Apps](../src/renderer/src/pages/settings/pages/apps/Page.tsx), [app details](../src/renderer/src/pages/settings/pages/apps/details/Page.tsx), [IPC actions and delete confirmation](../src/main/ipc/apps.ts), [window lifecycle](../src/main/apps/app_render.ts).

## Opening modes

The optional top-level `mode` in an app's `manifest.json` (or `kucedr.mode` in `package.json`) decides where it opens:

| `mode` | Opens | Window settings |
| --- | --- | --- |
| `extension` (default) | Inside the main window, in place of the chat on the home page | Not used |
| `window` | Its own desktop window | `window` section |
| `both` | Inside the main window; **Open in window** on the details page opens its own window | `window` section |

```json
{
	"title": "Tetris",
	"description": "Stack falling tetrominoes, clear lines and level up to chiptune music.",
	"mode": "window",
	"metadata": { "version": "1.0.0", "category": "games", "entry": "index.html", "image": "icon.svg" },
	"window": { "width": 420, "height": 620, "resizable": false, "maximizable": false, "transparent": false, "titleBarStyle": "hidden" }
}
```

`metadata.image` (avif, jpg, jpeg, png, svg, or webp inside the app folder) is the app's icon in Settings → Apps, the command menu, and the home sidebar. [App contributions](plugins/apps.md) lists every manifest field.

`apps:open` refuses an `extension`-only app. Apps without `mode` open inside Kucedr.

**Extension mode.** The home page shows the app in an iframe with `sandbox="allow-scripts allow-downloads"`, loaded from `kucedr-app://<id>/<entry>`, with a header holding its title and a close button; the open app is also listed in the home sidebar. The frame has no preload and no `window.app` SDK. Main-window responses carry the CSP `default-src 'none'; script-src kucedr-app:; style-src kucedr-app: 'unsafe-inline'; img-src kucedr-app: data:; font-src kucedr-app: data:; media-src kucedr-app: data:`, so there is no network access and no inline script. App windows (separate session) are unaffected.

**Window mode.** An app window can call the parts of the preload SDK meant for apps: its own storage in `window.app`, the model calls in `window.models` (text, image, sound, video, speech, transcription, embeddings), and its window and navigation bar in `window.win`. Model calls use the providers and keys set up in Kucedr, so they count as your own use. Privileged calls, such as those for settings, chats, files, and plugins, are refused; only the bundled Notes app may also use the Workspace files.

**Shared storage.** Every mode uses the same `~/.kucedr/apps/<id>/data/store.json`. In a window, use `window.app.getAppStoreValue` / `setAppStoreValue`. In extension mode, post `{ kucedrStore: <request id>, op: 'get' | 'set' | 'delete', key, value }` to `window.parent`; the host answers with `{ kucedrStore, value }` (or `error`). The `store.js` of the bundled `triangle` app shows a shim that picks the right path. App files (`readAppStoreFile`, …) are window-only.

Sources: [mode type](../src/shared/installed_app_types.ts), [manifest validation](../src/main/apps/app_manifest_validate.ts), [open hook](../src/renderer/src/hooks/app.ts), [in-app host](../src/renderer/src/pages/home/components/ExtensionPage.tsx), [extension store IPC](../src/main/ipc/apps.ts), [window store IPC](../src/main/ipc/app_store.ts), [model access](../src/main/ipc/core/model.ts), [refused calls](../src/main/ipc/core/trusted.ts), [CSP](../src/main/protocol.ts).

## Debug an external app folder

Kucedr can run an app from a folder of yours without copying its files into managed storage. Settings has no control for this. In a development build, open **Developer → Show Console** in the Kucedr window and run `await window.apps.addDebug('/absolute/path/to/app')`. Build the entry first; registering source code does not start a development server.

The folder needs a valid ID as its name, a valid manifest, and an existing entry file contained within that folder. Its ID cannot be the ID of an installed app; registering another folder with the same name replaces the first. A symlink used as the folder is rejected, and an entry resolving outside the folder is rejected.

Debug apps are listed in Settings → Apps, with a **Debug** badge in development builds. **Remove** on the details page unregisters one and closes its window without deleting the source folder. App-scoped SDK data still lives under `~/.kucedr/apps/<id>/data`, rather than the external source folder; unregistering the debug app does not remove that data. Window-setting changes write to the app's manifest, including the external manifest for a debug app; those of an app from a plugin are kept outside the plugin (see below).

Sources: [debug registration](../src/main/apps/app_debug_add.ts), [debug removal](../src/main/apps/app_debug_remove.ts), [directory resolution](../src/main/apps/app_directory.ts), [window settings persistence](../src/main/apps/app_write.ts).

## Apps from plugins

A plugin can ship apps in its `apps/<app-id>/` folder. They are listed in Settings → Apps together with installed and debug apps, and open by the same `mode` rules. Their files stay inside the plugin folder; their app-scoped data still goes to `~/.kucedr/apps/<id>/data`, and window settings changed in Settings go to `~/.kucedr/apps/<id>/window.json`, so a plugin update keeps them. An installed or debug app with the same ID wins; among plugins, a built-in one wins, then the one installed first. A plugin app can't be deleted on its own: disable or remove its plugin in Settings → Plugins. See [Plugins](PLUGINS.md).

Sources: [plugin app lookup](../src/main/apps/app_plugins.ts), [app list](../src/main/apps/app_list.ts), [delete guard](../src/main/apps/app_delete.ts).

## Workspace

Open Workspace with its button next to **New Chat** in the home sidebar, or at `/workspace`. It shows the files of the current [workspace](WORKSPACES.md) in a tree beside a viewer.

- The **Create** button adds files and folders and imports them from the computer; files can also be dropped onto the tree. The search field filters by name.
- Entries can be selected together, dragged to another folder, and handled with the keyboard. The context menu creates, renames, and deletes entries, moves or copies them to another workspace, shows them in the file manager, and exports a ZIP. Deletion asks first and is permanent.
- Markdown opens in **Text** and **Raw** views; other text and code open in a code editor. Changes are saved automatically. A Markdown file with HTML comments can be edited only in **Raw**.
- Images, audio, video, PDFs, Word documents (`.docx`), and sheets (`.csv`, `.tsv`, `.xls`, `.xlsx`) open in viewers that do not change the file. Other binary files show a message instead, such as "This file cannot be previewed."
- The viewer finds text in Markdown, text, code, and sheets, and replaces it in Markdown. The Markdown toolbar formats text, inserts media from the computer, the Library, or a URL, and edits or generates content with AI. A Markdown file can be exported as Markdown, HTML, or PDF.

Files added or removed outside the page refresh the tree.

Sources: [Workspace page](../src/renderer/src/pages/workspace/Page.tsx), [file actions](../src/renderer/src/pages/workspace/Sidebar.tsx), [file tree](../src/renderer/src/pages/workspace/Tree.tsx), [viewer](../src/renderer/src/pages/workspace/Viewer.tsx), [file types](../src/shared/workspace.ts), [saving](../src/main/ipc/write.ts).

## Storage and window reference

| Location                              | Contents                            |
| ------------------------------------- | ----------------------------------- |
| `~/.kucedr/apps/<id>/`                | Installed app files                 |
| `~/.kucedr/apps/<id>/data/store.json` | App-scoped key/value data           |
| `~/.kucedr/apps/<id>/data/files/`     | App-scoped files                    |
| `~/.kucedr/apps/<id>/window.json`     | Window settings of a plugin app     |
| `~/.kucedr/apps/debug.json`           | Registered external app paths       |
| External debug folder                 | Debug app source/build and manifest |

Kucedr run from the repository uses `~/.kucedr_debug` instead of `~/.kucedr`. The data root can be overridden by `KUCEDR_E2E_DATA_ROOT` for tests. App-scoped file and value APIs validate IDs and reject invalid storage paths or symlink storage directories.

**App settings** on the details page (shown for `window` and `both` apps) controls width, height, minimum dimensions, resizability, maximization, system frame, transparency, always-on-top, window type (`normal`, `panel` on macOS, `toolbar` on Windows and Linux), and the macOS title bar style. Changes are saved to the app's manifest as you make them and apply on the next opening of the app window. Host defaults are 820×640 with a 620×480 minimum, resizable and maximizable, with a system frame, transparent, not always on top, a normal window type, and the default title bar. Setting **Window values** to **Default** removes the custom window section from the manifest, or empties `window.json` for a plugin app.

Sources: [data root](../src/main/shared/user_data_location.ts), [value storage](../src/main/apps/app_values.ts), [file storage](../src/main/apps/app_files.ts), [debug registry](../src/main/apps/app_debug_store.ts), [window settings UI](../src/renderer/src/pages/settings/pages/apps/details/Window.tsx), [window defaults](../src/shared/app_window_settings.ts).

## Troubleshooting

- **App not listed:** ensure its plugin is on, its folder name is a valid ID, its manifest validates, and its built entry exists; then reopen Settings → Apps.
- **Missing entry:** build the app before packaging or registering it. Kucedr never runs `npm install`, so runtime dependencies must be included in the generated frontend bundle.
- **Source edits do not appear:** an installed app runs its packaged files. Publish a new plugin version, or register an external debug folder after resolving any ID collision.
- **Debug ID already in use:** an installed app has the same ID. Use a distinct valid folder name, or remove the installed app after preserving any data you need.
- **Model action fails:** inspect the relevant host provider/model configuration and the reported error. A browser preview has no host SDK runtime.
- **Window settings seem unchanged:** close the existing window and reopen it; opening an already open app only focuses that window.

For repository setup and checks, see [Development](DEVELOPMENT.md). For broader product capabilities, see [Features](FEATURES.md).
