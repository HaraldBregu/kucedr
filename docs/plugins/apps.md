# App contributions (`apps/`)

Each `apps/<app-id>/` folder is one HTML app. The folder name is the app id: lowercase letters, digits, `-` and `_`, starting with a letter or digit. [../APPS.md](../APPS.md) describes apps from the user's side; this page is the plugin side.

## Manifest

`apps/<id>/manifest.json`, validated by `isAppManifest()` (`src/main/apps/app_manifest_validate.ts`):

| Field               | Required | Notes                                                                                                                                                                                                                                                          |
| ------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`             | yes      | Non-empty.                                                                                                                                                                                                                                                     |
| `description`       | yes      | Non-empty.                                                                                                                                                                                                                                                     |
| `handle`            | no       | `@name` (letters, digits, `.`, `_`, `-`).                                                                                                                                                                                                                      |
| `author`            | no       | Non-empty string.                                                                                                                                                                                                                                              |
| `mode`              | no       | One of `APP_MODES` (`src/shared/installed_app_types.ts`): `extension` (inside Kucedr, the default), `window` (its own window) or `both`.                                                                                                                       |
| `metadata.version`  | yes      | Non-empty.                                                                                                                                                                                                                                                     |
| `metadata.category` | yes      | Non-empty, e.g. `games`, `productivity`.                                                                                                                                                                                                                       |
| `metadata.entry`    | yes      | Relative path to the `.html` entry.                                                                                                                                                                                                                            |
| `metadata.image`    | no       | Relative path to the app icon: `avif`, `jpg`, `jpeg`, `png`, `svg` or `webp`.                                                                                                                                                                                  |
| `window`            | no       | Window options checked by `isAppWindowSettings()`: `width`, `height`, `minWidth`, `minHeight`, `resizable`, `maximizable`, `frame`, `transparent`, `alwaysOnTop`, `type` (`normal`, `panel`, `toolbar`), `titleBarStyle` (`hidden`, `hiddenInset`, `default`). |

Without `window`, an app opens 820×640 with a minimum of 620×480 (`APP_WINDOW_DEFAULTS` in `src/shared/app_window_settings.ts`).

Instead of `manifest.json`, an app folder can have a `package.json`. `name`, `description`, `version`, the first `keywords` entry (category, default `utility`), `main` or `exports` (entry), and `kucedr.window` / `kucedr.mode` are mapped to the same shape.

Example (`bootstrap/apps/notes/manifest.json`):

```json
{
	"title": "Notes",
	"description": "…",
	"mode": "window",
	"metadata": {
		"version": "1.0.0",
		"category": "productivity",
		"entry": "index.html",
		"image": "icon.svg"
	},
	"window": {
		"width": 820,
		"height": 560,
		"resizable": true,
		"frame": true,
		"transparent": false,
		"titleBarStyle": "hidden"
	}
}
```

## Opening

An `extension` app opens inside the main window in place of the chat; a `window` app opens in a window of its own; a `both` app can do either. Asking for a window of an `extension` app is refused (`<title> only opens inside Kucedr.`). All 17 bundled apps use `window`.

The bundled `notes` app may also use the workspace file API (`window.agent.*Workspace*`); `assertWorkspace()` (`src/main/ipc/core/agent_renderer.ts`) refuses it to every other app. What else an app may call, and how a window app differs from one inside Kucedr, is in [APPS.md](../APPS.md#what-an-app-window-may-call).

## Loading

`listApps()` (`src/main/apps/app_list.ts`) adds the apps of enabled plugins from `pluginApps()` (`src/main/apps/app_plugins.ts`), each tagged with its `plugin`. Bundled plugins come first, then user plugins in the order they were installed. The first plugin to use an app id keeps it; a later one is logged as `[plugins] App "<id>" from <plugin> is already provided.`

An app is skipped if its manifest is invalid or its entry file is missing. Icons are served as `kucedr-app://<id>/<image>`.

## Files and data

An app's files stay in the plugin folder: `appDirectory(id)` (`src/main/apps/app_directory.ts`) resolves to it, and the `kucedr-app://` protocol (`src/main/protocol.ts`) serves the app from there. What belongs to the user is kept outside the plugin, so it outlives a plugin update:

| Path                              | Holds                                                                         |
| --------------------------------- | ----------------------------------------------------------------------------- |
| `~/.kucedr/apps/<id>/data/`       | The app's own key-value store (`store.json`) and files (`files/`)             |
| `~/.kucedr/apps/<id>/window.json` | The window settings the user changed on the app's page in **Settings › Apps** |

## Install and removal

At install, `validatePluginContents()` requires every `apps/<id>` to have a valid manifest and an existing entry file, and `installPlugin()` refuses an app id that another plugin already provides. At runtime, broken apps are skipped without an error.

A plugin app cannot be deleted on its own (`This app comes from the <plugin> plugin. Disable or remove the plugin instead.`). Disabling or removing the plugin closes the app's open window.
