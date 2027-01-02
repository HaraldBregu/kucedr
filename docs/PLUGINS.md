# Plugins

This page describes the plugin system as it is built. [plugins/](plugins/README.md) covers each part
in more detail. The parts that are not built, such as permissions and a host bridge for plugin apps
and local model downloads, are named in [roadmap/PLUGINS.md](roadmap/PLUGINS.md) and
[roadmap/LOCAL.md](roadmap/LOCAL.md).

A plugin is one folder that can contribute seven kinds of things (`PLUGIN_KINDS` in
`src/shared/plugin_types.ts`):

| Kind          | Folder                                                                                                | Loaded by                                                                                                                                              |
| ------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **apps**      | `apps/<app-id>/`                                                                                      | The apps pipeline (`src/main/apps/`), opened inside Kucedr or in their own window (see [Apps](#apps))                                                  |
| **mcp**       | `mcp/<server-id>/mcp.json` or `mcp/servers.json`; `mcp/<server-id>/manifest.json` for a remote server | The local MCP loader; remote servers join the provider catalog (see [plugins/mcp.md](plugins/mcp.md))                                                  |
| **providers** | Provider fields in the plugin's own `manifest.json`, `models/` and `services/`                        | The provider catalog (`readCatalog()`)                                                                                                                 |
| **skills**    | `skills/<skill-id>/SKILL.md`                                                                          | The skills loader                                                                                                                                      |
| **scripts**   | `scripts/<script-id>/manifest.json`                                                                   | `pluginScripts()`: views in chats and documents, backups, vector databases and hooks (see [PLUGIN_SCRIPTS.md](PLUGIN_SCRIPTS.md))                      |
| **themes**    | `themes/<theme-id>/manifest.json`                                                                     | `listThemes()`, chosen in **Settings › General** (see [plugins/themes.md](plugins/themes.md))                                                          |
| **channels**  | `channels/manifest.json`                                                                              | `listChannels()`: one chat app. Its own channel reaches the main agent, and each channel added to it talks to one bot (see [CHANNELS.md](CHANNELS.md)) |

## Where plugins live

| Location                          | Contents                                                                                                                                                                   |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resources/plugins/<id>/`         | Built-in plugins, packaged with the app (`bundledPluginsRoot()`): `bootstrap` and `kucedr`. They can't be removed, and an installed plugin can't use their ids.            |
| `resources/plugins/bootstrap/`    | The core plugin (`CORE_PLUGIN_ID`). It can't be disabled either.                                                                                                           |
| `~/.kucedr/plugins/<id>/`         | Plugins installed from the catalogue (`pluginsRoot()`).                                                                                                                    |
| `~/.kucedr/plugins/settings.json` | `pluginsStore`: which plugins are on, and their settings, secrets, approved capabilities and script settings (see [plugins/loading.md](plugins/loading.md#enabled-state)). |

The data folder is `~/.kucedr`; a development run uses `~/.kucedr_debug`.

`bootstrap` ships the built-in apps, skills, scripts and themes. `kucedr` is the provider of the
models that come with a Kucedr account, and adds one skill. [plugins/bundled.md](plugins/bundled.md)
lists what they hold. Every other plugin comes from the catalogue. A folder copied by hand into
`~/.kucedr/plugins` is read too and starts switched off.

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
  `schemaVersion` must be `5`. Unknown keys are rejected.
- `id` is lowercase kebab-case and must equal the folder name.
- `categories` are free-form labels. **Settings › Plugins** builds its category filter from them.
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
   **Unavailable** with its error; the others keep loading. An installed folder with the id of a
   built-in plugin is skipped.
2. `readPlugin()` parses the manifest, checks the folder name, `minAppVersion`, icons, that an
   installed plugin has no symlinks, and that the plugin has at least one contribution.
3. Loaders get the plugins' folders from `pluginDirs(kind)`, `pluginProviders()` or `pluginApps()`.
   Nothing of a disabled or unavailable plugin is used:

   | Kind      | Where plugins are added                                   |
   | --------- | --------------------------------------------------------- |
   | apps      | `listApps()` and `appDirectory()`, through `pluginApps()` |
   | mcp       | `mcpLocalDiscoveryRoots()`                                |
   | providers | `readCatalog()` in `src/main/models.ts`                   |
   | skills    | `skills_registry.ts`                                      |
   | scripts   | `pluginScripts()`                                         |
   | themes    | `listThemes()`                                            |
   | channels  | `listChannels()`                                          |

4. Entries that come from a plugin carry `plugin: { id, name }` (`PluginSource`), so the UI can
   show where they came from. The user's own entries don't have it.
5. When the user's own skill, MCP server, or provider has the same id as a plugin's, the user's
   wins. Between plugins, see
   [Conflicts between plugins](plugins/loading.md#conflicts-between-plugins).

`PluginsIpc` (`src/main/ipc/plugins.ts`) calls `changed()` after every install, removal, toggle, or
saved setting: it clears the scan cache, refreshes the provider catalog, and broadcasts
`AppChannels.modelsChanged` and `AppChannels.themesChanged`. `watchPlugins()` watches both roots, so
plugins edited on disk reload too.

## Installing

Plugins install from the catalogue only. **Settings › Plugins**, the **Install plugins** step of the
first-run setup and the agent's `plugin_tool` all install by catalogue id. No screen installs a
plugin from a file, a folder or an address.

- `listCatalog()` reads the catalogue from the public plugins registry. An entry without a checksum
  cannot be installed.
- `downloadPlugin()` accepts HTTPS, caps the download at 200 MiB and verifies the SHA-512 the
  catalogue lists.
- `installPluginArchive()` checks the archive before writing files. It rejects more than
  256 MiB of unpacked content or more than 10,000 entries, then extracts files and folders only. The
  manifest can be at the archive root or inside one wrapper folder.
- `installPlugin()` copies the source into `<root>/.install-<uuid>/`, runs `readPlugin()` and
  `validatePluginContents()`, then renames it to `<root>/<id>`. The plugin must have the id and
  version the catalogue lists. An existing install is moved to a backup first and restored if the
  rename fails. The staging folder is always deleted.

`validatePluginContents()` checks that every contribution is readable by its loader:

- each app has a valid app manifest and its entry file exists;
- every MCP server passes `listLocalMcpServers()`, and no id is both a folder and a
  `servers.json` key;
- each script passes `readPluginScript()`, each theme `readTheme()`, and the channel
  `readChannel()`;
- each skill passes `validateSkill()`.

It also refuses the ids of built-in plugins. A new plugin starts switched on, and its MCP servers are
saved switched on, except entries of `servers.json` and remote ones whose address still has a
placeholder.

Nothing updates by itself: the user clicks **Update**, or the agent calls `plugin_tool` with
`update`, when the catalogue has a newer version. An update is the same install over the existing
folder and keeps the plugin's state, settings and approved capabilities.
[plugins/install.md](plugins/install.md) has every step, and describes the registry repository and
how a plugin gets into the catalogue.

Kucedr never runs `npm install` or lifecycle scripts, so a stdio MCP server must be bundled.

## Capabilities

`capabilities` in the manifest holds one to four of `read`, `write`, `external` and `spend`. They
say what the tools of the plugin's remote MCP servers do, and are added to the effects of each of
those tools, so the permission the user set for that kind of effect applies. They do not apply to
the plugin's apps, scripts, skills, channel or local MCP servers.

Installing a plugin approves the capabilities it declares. When an update declares others, the calls
of those tools ask first and show the change until the user allows it always. See
[plugins/mcp.md](plugins/mcp.md#capabilities).

## Enabling, disabling, removing

- `setPluginEnabled()` switches a plugin on or off (**Disable** and **Enable** in
  **Settings › Plugins**). The core plugin can't be disabled. A disabled plugin's contributions
  disappear at once, but the MCP servers saved from it stay listed, unused, in
  **Settings › MCP Servers**.
- `removePlugin()` deletes an installed plugin's folder with its settings and the MCP servers saved
  from it. `uninstallPlugin()`, which Settings and the agent call, also removes its provider key and
  sign-in, switches its channels off, unlinks who wrote through them and closes its app windows.
  Built-in plugins can't be removed.
- Deleting a plugin's app or skill on its own is refused; disable or remove the plugin instead.

## Apps

A plugin's `apps/<app-id>/` folder is a normal app (see [APPS.md](APPS.md)): a `manifest.json`
with `title`, `description`, and `metadata.version`, `metadata.category`, `metadata.entry`, plus
the built entry file.

- Plugin apps appear in **Settings › Apps**, and an app's page names its plugin. Their id is the
  folder name, not namespaced. When two plugins ship the same app id, the built-in plugin's wins,
  then the plugin installed first.
- They open by their manifest `mode`: inside Kucedr (`extension`, the default), in their own window
  (`window`), or either (`both`).
- Their files stay in the plugin folder. App-scoped data goes to `~/.kucedr/apps/<id>/data/`.
- They can't be deleted on their own; disable or remove the plugin.

## IPC

`window.plugins` (`src/preload/plugins.ts`) and `window.scripts` (`src/preload/scripts.ts`), both
limited to the app's own windows, are listed in [plugins/ipc.md](plugins/ipc.md).

## Implementation reference

| Subject                              | Files                                                                                                                                                                                                         |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Manifest schema, kinds, shared types | `src/shared/plugin_manifest.ts`, `src/shared/plugin_types.ts`                                                                                                                                                 |
| Scan, read, contributions, state     | `src/main/plugins/plugins_scan.ts`, `plugins_read.ts`, `plugins_contents.ts`, `plugins_store.ts`, `plugins_disabled.ts`, `plugins_set_enabled.ts`, `plugins_watch.ts`                                         |
| Catalogue, download, install, remove | `src/main/plugins/plugins_catalog.ts`, `plugins_available.ts`, `plugins_download.ts`, `plugins_install_archive.ts`, `plugins_install.ts`, `plugins_validate_contents.ts`, `plugins_remove.ts`, `uninstall.ts` |
| Capabilities                         | `src/main/plugins/plugins_capabilities.ts`, `src/main/agent/permissions/plugin.ts`                                                                                                                            |
| Providers, settings                  | `src/main/plugins/plugins_provider.ts`, `plugins_settings.ts`, `plugins_save_settings.ts`                                                                                                                     |
| Scripts, themes                      | `src/main/plugins/scripts/`, `src/main/plugins/themes.ts`                                                                                                                                                     |
| Agent tool                           | `src/main/agent/tools/plugins/`                                                                                                                                                                               |
| IPC and Settings pages               | `src/main/ipc/plugins.ts`, `src/main/ipc/scripts.ts`, `src/renderer/src/pages/settings/pages/plugins/`                                                                                                        |
