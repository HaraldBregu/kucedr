# IPC and UI

## `window.plugins` (`src/preload/plugins.ts` → `src/main/ipc/plugins.ts`)

Every handler calls `TrustedRenderer.assert(event)` first. It only accepts the main frame of a known Kucedr window, so iframes and app/extension views are rejected.

| Method                         | Channel                   | Main side                                                                                                             | Then                                                     |
| ------------------------------ | ------------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `list()`                       | `plugins:list`            | `listPlugins()`                                                                                                       | —                                                        |
| `available()`                  | `plugins:available`       | `availablePlugins()` (fetches the catalogue)                                                                          | —                                                        |
| `installCatalog(id)`           | `plugins:install-catalog` | `installCatalogPlugin(id)`; a second call for the same id aborts the first                                            | `changed()`                                              |
| `cancelInstall(id)`            | `plugins:cancel-install`  | aborts a running `installCatalog(id)`, which then fails with `Download cancelled.`                                    | —                                                        |
| `remove(id)`                   | `plugins:remove`          | `uninstallPlugin(id)`                                                                                                 | `changed()`                                              |
| `setEnabled(id, enabled)`      | `plugins:set-enabled`     | `setPluginEnabled()`                                                                                                  | `changed()`, and the windows of apps that are gone close |
| `open(id)`                     | `plugins:open`            | `openPlugin(id)` opens the plugin folder in the system's file manager                                                 | —                                                        |
| `getSettings(id)`              | `plugins:get-settings`    | `configuredPluginSettings(id)`: each saved key with a hint, the last characters of a secret or dots for a plain value | —                                                        |
| `saveSettings(id, key, value)` | `plugins:save-settings`   | `savePluginSettings()` with one key; `null` clears it. `id` is a plugin id or a channel id                            | `changed()`                                              |
| `traffic()`                    | `plugins:traffic`         | `pluginTraffic()`: the hosts each enabled plugin declares                                                             | —                                                        |

`onInstallProgress(callback)` listens on `plugins:install-progress` and gets `{ id, received, total? }` while a catalogue install downloads, at most every 100 ms.

`changed()` clears the plugin and provider caches, broadcasts `AppChannels.modelsChanged` and `AppChannels.themesChanged`, and emits `plugins:changed` in the main process. The same callback runs from the file watcher, which is also how a change made by the agent's plugin tool reaches the renderer.

## `window.scripts` (`src/preload/scripts.ts` → `src/main/ipc/scripts.ts`)

| Method                                            | Channel                                         | Returns                                                                                                                                     |
| ------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `list()`                                          | `scripts:list`                                  | `PluginScriptInfo[]` for all types: name, title, description, type, author, version, category, inputSchema, settings, fence, height, plugin |
| `render(name, input, theme)`                      | `scripts:render`                                | HTML string from `renderPluginScript()`; any theme other than `dark` is treated as `light`                                                  |
| `frame(html)`                                     | `scripts:frame`                                 | The address a rendered document is shown from (see [scripts.md](scripts.md#display))                                                        |
| `getSettings(name)`, `saveSettings(name, values)` | `scripts:get-settings`, `scripts:save-settings` | The script's settings; `values` replaces all of them (see [scripts.md](scripts.md#script-settings))                                         |

The `runs`, `runLog`, `stopRun` and `onRunsChanged` members of `window.scripts` are about the agent's background commands, not plugin scripts.

## Renderer surfaces

| Where                                                                                                                                                                    | File(s)                                                                            | Uses                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| **Settings › Plugins** (`/settings/plugins`): one list of installed and catalogue plugins                                                                                | `pages/settings/pages/plugins/{Page,Installed,Available}.tsx`                      | list, available, installCatalog, setEnabled, remove                                   |
| A catalogue plugin's page (`/settings/plugins/marketplace/:pluginId`)                                                                                                    | `pages/settings/pages/plugins/Marketplace.tsx`                                     | installCatalog                                                                        |
| An installed plugin's page (`/settings/plugins/:pluginId`) and the pages of its remote MCP servers and vector databases (`/settings/plugins/:kind/:providerId/:entryId`) | `pages/settings/pages/plugins/{Plugin,Detail,Meta}.tsx`                            | list, getSettings, saveSettings, setEnabled, remove, open; `window.scripts.list`      |
| First-run setup, step **Install plugins**                                                                                                                                | `pages/start/components/SetupPluginsStep.tsx`                                      | list, available, installCatalog, onInstallProgress, cancelInstall, remove, setEnabled |
| **Settings › Privacy**, section **Configured data destinations**                                                                                                         | `pages/settings/pages/privacy/Destinations.tsx`                                    | traffic                                                                               |
| Channel settings                                                                                                                                                         | `pages/channels/Rows.tsx`                                                          | saveSettings with a channel id                                                        |
| **Settings › Scripts**                                                                                                                                                   | `pages/settings/pages/scripts/`                                                    | `window.scripts.list`, `getSettings`, `saveSettings`                                  |
| **Settings › Apps**, **Skills**, **MCP Servers**, **Models**, **Services**                                                                                               | `pages/settings/pages/*`                                                           | show the owning `plugin` for each item                                                |
| Chat                                                                                                                                                                     | `pages/home/components/PluginScriptCard.tsx`, `components/plugin-script/Frame.tsx` | script frames: `window.scripts.render`, `frame`                                       |
| Documents                                                                                                                                                                | `pages/workspace/CodeBlock.tsx`, `Properties.tsx`                                  | script fences                                                                         |

An installed plugin's page has the sections **Configuration**, **Models**, **Remote MCP servers**, **Vector databases**, **Services**, **Apps**, **MCP servers**, **Skills**, **Themes** and **Scripts**; apart from **Configuration**, a section is shown only when the plugin has such items. A disabled plugin shows "This plugin is disabled, so its contents aren't loaded. Enable it to see them." and keeps only **Configuration** and **Themes**.

Renderer caches (`usePluginScripts`, model lists) are cleared on `window.app.onModelsChanged`; themes reload on `window.app.onThemesChanged`.
