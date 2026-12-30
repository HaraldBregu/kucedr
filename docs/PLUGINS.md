# Plugins

This page describes the plugin system as it is implemented today. [plugins/](plugins/README.md)
covers each part in more detail. For the full design, including the parts not built yet (the app
bridge with permissions, local model downloads), see [PLUGIN_SYSTEM.md](PLUGIN_SYSTEM.md).

A plugin is one folder that can contribute seven kinds of things:

| Kind | Folder | Loaded by |
| --- | --- | --- |
| **apps** | `apps/<app-id>/` | The apps pipeline (`src/main/apps/`), opened inside Kucedr or in their own window (see [Apps](#apps)) |
| **mcp** | `mcp/<server-id>/mcp.json` or `mcp/servers.json`; `mcp/<server-id>/manifest.json` for a remote server | The local MCP loader; remote servers join the provider catalog (see [plugins/mcp.md](plugins/mcp.md)) |
| **providers** | Provider fields in the plugin's own `manifest.json`, `models/` and `services/` | The provider catalog (`readCatalog()`) |
| **skills** | `skills/<skill-id>/SKILL.md` | The skills loader |
| **scripts** | `scripts/<script-id>/manifest.json` | `pluginScripts()`: views in chats and documents, backups, vector databases and hooks (see [PLUGIN_SCRIPTS.md](PLUGIN_SCRIPTS.md)) |
| **themes** | `themes/<theme-id>/manifest.json` | `listThemes()`, chosen in Settings → General (see [plugins/themes.md](plugins/themes.md)) |
| **channels** | `channels/manifest.json` | `listChannels()`: one chat app that reaches the agent (see [CHANNELS.md](CHANNELS.md)) |

## Where plugins live

| Location | Contents |
| --- | --- |
| `resources/plugins/<id>/` | Built-in plugins, packaged with the app (`bundledPluginsRoot()`): `bootstrap` and `kucedr`. They can't be removed, and an installed plugin can't use their ids. |
| `resources/plugins/bootstrap/` | The core plugin (`CORE_PLUGIN_ID`). It can't be disabled either. |

| `~/.kucedr/plugins/<id>/` | Plugins installed from Settings → Plugins (`pluginsRoot()`). |
| `~/.kucedr/plugins/settings.json` | `pluginsStore`: which plugins are on, and their settings, secrets, approved capabilities and script settings (see [plugins/loading.md](plugins/loading.md#enabled-state)). |

`bootstrap` ships the built-in apps, skills, scripts and themes. `kucedr` is the provider of Kucedr's
own models. [plugins/bundled.md](plugins/bundled.md) lists what they hold. Every other plugin comes
from the catalogue or is a folder copied into `~/.kucedr/plugins`, which starts switched off.

Plugin files are never copied into `~/.kucedr/apps`, `providers`, or `skills`: each loader also scans
the matching folder of every enabled plugin. Only local MCP servers get a copy, in
`~/.kucedr/mcp/servers`, which still runs from the plugin folder. Removing a plugin deletes its folder,
its settings and secrets, and the MCP servers saved from it.

## Layout

`manifest.json`, an `assets/` folder for images, and one folder per kind the plugin contributes. The
whole tree is in [plugins/manifest.md](plugins/manifest.md#folder-layout).

## Manifest (schema version 5)

`src/shared/plugin_manifest.ts` (`pluginManifestSchema`):

```json
{
	"schemaVersion": 5,
	"id": "acme-tools",
	"title": "Acme Tools",
	"version": "1.0.0",
	"description": "Acme models, dashboard, and CRM tools.",
	"categories": ["LLM", "TTS"],
	"author": "Acme",
	"minAppVersion": "1.3.0",
	"icon": "icon.svg",
	"iconDark": "icon-dark.svg"
}
```

- `schemaVersion`, `id`, `title`, `version` (semver), `description`, and `author` are required.
  Unknown keys are rejected.
- `id` is lowercase kebab-case and must equal the folder name.
- `categories` are free-form labels. Settings → Plugins builds its category filter from them.
- `minAppVersion` makes the plugin unavailable on an older Kucedr.
- The manifest doesn't list contributions. `pluginContents()` finds them from the folders, and
  each folder name is the contribution's id.

[plugins/manifest.md](plugins/manifest.md#manifestjson) has every field and its rule.

A plugin is a **provider** when its manifest has provider fields, such as `authentication` or
`web_search`, or when it has `models/`, `services/` or remote `mcp/` entries. The provider id is the
plugin `id` and its name is the plugin `title`. `pluginProvider()` checks the result with
`validateProviderManifest()`. See [plugins/providers.md](plugins/providers.md) and
[PROVIDERS.md](PROVIDERS.md) for the provider format.

## Loading

1. `scanPlugins()` (`plugins_scan.ts`) reads every folder in the built-in root, then the installed
   root, and caches the result. A plugin that fails `readPlugin()` stays in the list as
   **unavailable** with its error; the others keep loading. An installed folder with the id of a
   built-in plugin is skipped.
2. `readPlugin()` parses the manifest, checks the folder name, `minAppVersion`, icons, that an
   installed plugin has no symlinks, and that the plugin has at least one contribution.
3. Loaders get the plugins' folders from `pluginDirs(kind)`, `pluginProviders()` or `pluginApps()`.
   Nothing of a disabled or unavailable plugin is used:

   | Kind | Where plugins are added |
   | --- | --- |
   | apps | `listApps()` and `appDirectory()`, through `pluginApps()` |
   | mcp | `mcpLocalDiscoveryRoots()` |
   | providers | `readCatalog()` in `src/main/models.ts` |
   | skills | `skills_registry.ts` |
   | scripts | `pluginScripts()` |
   | themes | `listThemes()` |
   | channels | `listChannels()` |

4. Entries that come from a plugin carry `plugin: { id, name }` (`PluginSource`), so the UI can
   show where they came from. The user's own entries don't have it.
5. When a user app, skill, MCP server, or provider has the same id as a plugin's, the user's wins.
   Between plugins, see [Conflicts between plugins](plugins/loading.md#conflicts-between-plugins).

`PluginsIpc` (`src/main/ipc/plugins.ts`) calls `changed()` after every install, removal, toggle, or
saved setting: it clears the scan cache, refreshes the provider catalog, and broadcasts
`AppChannels.modelsChanged` and `AppChannels.themesChanged`. `watchPlugins()` watches both roots, so
plugins edited on disk reload too.

## Installing

Settings → Plugins, the first-run setup and the agent's plugin tool install packages from the catalogue. The
`plugins:install-url` channel also accepts a direct HTTPS URL; no screen uses it.

- `downloadPlugin()` accepts HTTPS, caps the download at 200 MiB and verifies SHA-512 for
  catalogue packages.
- `installPluginArchive()` checks the archive before writing files. It rejects more than
  256 MiB of unpacked content or more than 10,000 entries, then extracts files and folders. The
  manifest can be at the archive root or inside one wrapper folder, such as npm's `package/`.
- `installPlugin()` copies the source into `<root>/.install-<uuid>/`, runs `readPlugin()` and
  `validatePluginContents()`, then renames it to `<root>/<id>`. An existing install is moved to a
  backup first and restored if the rename fails. The staging folder is always deleted.

`validatePluginContents()` checks that every contribution is readable by its loader:

- each app has a valid app manifest and its entry file exists;
- every MCP server passes `listLocalMcpServers()`, and no id is both a folder and a
  `servers.json` key;
- each script passes `readPluginScript()`, each theme `readTheme()`, and the channel
  `readChannel()`;
- each skill passes `validateSkill()`.

It also refuses the ids of built-in plugins. A new plugin starts switched on, and its MCP servers are
saved switched on, except entries of `servers.json` and remote ones whose address still has a
placeholder. An update keeps the plugin's state and settings.
[plugins/install.md](plugins/install.md) has every step.

Kucedr never runs `npm install` or lifecycle scripts, so a stdio MCP server must be bundled.

## Enabling, disabling, removing

- `setPluginEnabled()` switches a plugin on or off. The core plugin can't be disabled. A disabled
  plugin's contributions disappear at once, but the MCP servers saved from it stay listed, unused,
  in Settings → MCP Servers.
- `removePlugin()` deletes an installed plugin's folder with its settings and the MCP servers saved
  from it. `uninstallPlugin()`, which Settings and the agent call, also removes its provider key and
  sign-in, switches its channels off, unlinks who wrote through them and closes its app windows. Built-in plugins can't be removed.
- Deleting a plugin's app from Settings → Apps is refused; disable or remove the plugin instead.

## Apps

A plugin's `apps/<app-id>/` folder is a normal app (see [APPS.md](APPS.md)): a `manifest.json`
with `title`, `description`, and `metadata.version`, `metadata.category`, `metadata.entry`, plus
the built entry file.

- Plugin apps appear in Settings → Apps with the other apps, and an app's page names its plugin.
  Their id is the folder name, not namespaced. An installed or debug app with the same id wins.
- They open by their manifest `mode` like any other app: inside Kucedr (`extension`, the
  default), in their own window (`window`), or either (`both`). See
  [APPS.md](APPS.md#opening-modes).
- Their files stay in the plugin folder. App-scoped data still goes to
  `~/.kucedr/apps/<id>/data/`. `appDirectory()` treats an installed folder as the app only when it
  has a manifest, so a data-only folder doesn't hide the plugin app.
- They can't be deleted on their own; disable or remove the plugin.

## IPC

`window.plugins` (`src/preload/plugins.ts`) and `window.scripts` (`src/preload/scripts.ts`), both
limited to trusted renderers, are listed in [plugins/ipc.md](plugins/ipc.md).

## Not implemented yet

- `permissions` and a host bridge (theme, conversation, agent) for apps opened in extension mode,
  which reach only their own key-value store.
- A dialog that lists what a plugin adds before it is installed; its catalogue page shows the kinds.
- A screen to install a plugin from a URL or a folder.
- Local model downloads.
