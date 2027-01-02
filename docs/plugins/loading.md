# Discovery and loading

## Roots

| Root    | Path                                                                                                                 | `builtIn` |
| ------- | -------------------------------------------------------------------------------------------------------------------- | --------- |
| Bundled | `<resourceRoot>/resources/plugins` (`plugins_bundled_root.ts`)                                                       | `true`    |
| User    | `~/.kucedr/plugins` (`plugins_root.ts`; `~/.kucedr_debug` in development, and `KUCEDR_E2E_DATA_ROOT` overrides both) | `false`   |

Bundled plugins ship inside the app and cannot be removed; all but the core plugin can be disabled. User plugins are installed through the app (see [install.md](install.md)) or by copying a folder into the user root, where they start switched off.

## Scanning

`scanPlugins()` (`src/main/plugins/plugins_scan.ts`):

1. Reads the bundled root, then the user root.
2. Skips non-folders and names starting with `.` (this hides install staging folders `.install-*` and `.backup-*`).
3. Calls `readPlugin(directory, folderName, builtIn)` for each folder.
4. On success stores `{ id, directory, builtIn, manifest }`; on failure stores `{ id, directory, builtIn, error }`. Broken plugins stay in the list so Settings can show the error, but they contribute nothing.
5. Sorts by id and caches the result.

### Bundled vs user with the same id

The ids of bundled plugins are reserved. A user folder with the id of a bundled plugin is skipped, whatever its version, with a console warning; one named `bootstrap` is skipped silently. Install refuses such a plugin as well.

`compareVersions()` (`plugins_version_compare.ts`), used for `minAppVersion` and updates, follows semver precedence: a pre-release is older than its release, and only build metadata is ignored.

## Cache and refresh

The scan result is held in memory. `refreshPlugins()` clears it; the next call rescans.

The cache is cleared:

- after `installPlugin()` and `removePlugin()`
- by the plugins IPC module's `changed()` handler after install, remove, enable/disable, and settings save
- by `watchPlugins()` after files change

`watchPlugins()` (`plugins_watch.ts`) creates the user root when it is missing and sets a recursive `fs.watch` on both roots. It ignores `settings.json`, names starting with `.` and `node_modules`. 100 ms after the last event it clears the cache and runs `changed()`.

`changed()` clears the cache and the provider catalog, broadcasts `AppChannels.modelsChanged` and `AppChannels.themesChanged`, and emits `plugins:changed` in the main process, on which channels are started or stopped. The renderer reloads model lists and `usePluginScripts()` on the first event, and themes and the plugin's settings page on the second. If watching cannot start or stops, only changes made through the app trigger a refresh.

## Enabled state

`pluginsStore` (`plugins_store.ts`) is an `electron-store` file at `~/.kucedr/plugins/settings.json`:

```ts
{
	disabled: string[];
	enabled: string[];
	settings: Record<id, Record<key, string>>;
	secrets: Record<id, Record<key, string>>;
	capabilities: Record<id, string[]>; // approved, see mcp.md
	scriptSettings: Record<script, Record<key, string>>;
}
```

A bundled plugin is on unless its id is in `disabled`. A user plugin is off unless its id is in `enabled`: installing one adds it, copying a folder in by hand does not. `setPluginEnabled(id, enabled)` updates both lists. `CORE_PLUGIN_ID` (`'bootstrap'`) cannot be disabled.

In **Settings › Plugins** the row menu of every plugin but the core one has **Disable** or **Enable**; a downloaded plugin's page has the same button. A plugin with an error cannot be switched.

Disabling hides every contribution but the MCP servers saved from the plugin, which stay listed, unused, with the note "Its plugin is turned off.": `pluginDirs()` and `pluginProviders()` skip disabled ids. The plugin's channels stop and its open app windows close. `listThemes()` still lists a disabled plugin's themes, marked `enabled: false`. The files stay on disk, and so do the plugin's settings.

## Accessors

| Function            | Returns                                                                                                      | Skips                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| `listPlugins()`     | `PluginInfo[]` for every scanned plugin, including broken and disabled ones. Icons are inlined as data URLs. | —                             |
| `pluginDirs(kind)`  | `{ directory: <plugin>/<kind>, plugin, builtIn }` per plugin that has contributions of `kind`                | broken, disabled              |
| `pluginApps()`      | Every plugin app with an `enabled` flag, bundled plugins first (`src/main/apps/app_plugins.ts`)              | broken                        |
| `pluginProviders()` | `{ directory, manifest: ProviderManifest, plugin }`                                                          | broken, disabled, no provider |
| `pluginOwner(path)` | The `PluginSource` whose folder contains `path`                                                              | broken                        |

`PluginInfo` (`src/shared/plugin_types.ts`) has `id`, `name`, `version`, `description`, `categories`, `author`, `website`, `icon`, `iconDark`, `builtIn`, `core`, `enabled`, `error`, `contributes` (ids per kind), and `settings`.

`pluginOwner()` lets other subsystems tell that something came from a plugin. Skills use it to refuse deletion; MCP uses it to keep a plugin's server off until the user's own copy of its config, which installing the plugin saves, turns it on (see [mcp.md](mcp.md)).

## Conflicts between plugins

Each consumer resolves duplicate ids itself:

| Kind             | Rule                                                                                                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Apps             | Bundled plugins first, then user plugins by install date; the first plugin to use an app id keeps it. Install refuses a plugin whose app id another plugin already provides.                            |
| MCP              | First server per id across roots: the user root `~/.kucedr/mcp/servers` first, then bundled plugins, then installed ones. Duplicates inside one root are an error.                                      |
| Skills           | User (`~/.kucedr/skills`) → bundled plugins → installed plugins; later ones are shadowed with a `duplicate-name` warning. Skills of external sources keep an id of their own, so they are not shadowed. |
| Scripts          | Bundled plugins claim script names first, then user plugins in id order; later ones log a warning.                                                                                                      |
| Providers        | `~/.kucedr/providers/*` load after plugin providers, so a user provider overrides a plugin provider with the same `providerId`.                                                                         |
| Themes, channels | Kept per plugin id, so they never clash.                                                                                                                                                                |
