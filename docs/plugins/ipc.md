# IPC and UI

## `window.plugins` (`src/preload/plugins.ts` → `src/main/ipc/plugins.ts`)

Every handler calls `TrustedRenderer.assert(event)` first. It only accepts the main frame of a known Kucedr window, so iframes and app/extension views are rejected.

| Method | Channel | Main side | Then |
|---|---|---|---|
| `list()` | `PluginsChannels.list` | `listPlugins()` | — |
| `available()` | `PluginsChannels.available` | `availablePlugins()` (fetches catalog) | — |
| `installCatalog(id)` | `PluginsChannels.installCatalog` | `installCatalogPlugin(id)` | `changed()` |
| `installUrl(url)` | `PluginsChannels.installUrl` | `downloadPlugin(url)` (no checksum) | `changed()` |
| `remove(id)` | `PluginsChannels.remove` | `uninstallPlugin(id)` | `changed()` |
| `setEnabled(id, enabled)` | `PluginsChannels.setEnabled` | `setPluginEnabled()` | `changed()` |
| `cancelInstall(id)` | `PluginsChannels.cancelInstall` | aborts a running `installCatalog(id)`, which then fails with `Download cancelled.` | — |
| `open(id)` | `PluginsChannels.open` | `openPlugin(id)` opens the plugin folder | — |
| `getSettings(id)` | `PluginsChannels.getSettings` | `configuredPluginSettings(id)`: each saved key with a hint, the last characters of a secret or dots for a plain value | — |
| `saveSettings(id, key, value)` | `PluginsChannels.saveSettings` | `savePluginSettings()` with one key; `null` clears it | `changed()` |
| `traffic()` | `PluginsChannels.traffic` | `pluginTraffic()`: the hosts each enabled plugin declares | — |

`onInstallProgress(callback)` gets `{ id, received, total? }` while a catalog install downloads, at most every 100 ms.

`changed()` clears the plugin and provider caches, broadcasts `AppChannels.modelsChanged` and `AppChannels.themesChanged`, and emits `plugins:changed` in the main process. The same callback runs from the file watcher.

## `window.scripts` (`src/main/ipc/scripts.ts`)

| Method | Returns |
|---|---|
| `list()` | `PluginScriptInfo[]` for all types: name, title, description, type, author, version, category, inputSchema, settings, fence, height, plugin |
| `render(name, input, theme)` | HTML string from `renderPluginScript()`; any theme other than `dark` is treated as `light` |
| `frame(html)` | The address a rendered document is shown from (see [scripts.md](scripts.md#display)) |
| `getSettings(name)`, `saveSettings(name, values)` | The script's settings; `values` replaces all of them (see [scripts.md](scripts.md#script-settings)) |

The `runs`, `runLog`, `stopRun` and `onRunsChanged` members of `window.scripts` are about the agent's background commands, not plugin scripts.

## Renderer surfaces

| Where | File(s) | Uses |
|---|---|---|
| Settings → Plugins (Installed, Available, Marketplace) | `pages/settings/pages/plugins/{Page,Installed,Available,Marketplace}.tsx` | list, available, installCatalog, setEnabled, remove |
| Plugin detail | `pages/settings/pages/plugins/{Plugin,Detail,Meta}.tsx` | settings fields from `inputSchema`, enable, remove, open folder, contributions |
| Onboarding | `pages/start/components/SetupPluginsStep.tsx` | list, available, installCatalog, cancelInstall, remove, setEnabled |
| Settings → Privacy | `pages/settings/pages/privacy/Destinations.tsx` | traffic |
| Settings → Apps / Skills / MCP Servers / Scripts / Models / Services | `pages/settings/pages/*` | show the owning `plugin` for each item |
| Chat | `pages/home/components/PluginScriptCard.tsx`, `AssistantMessage.tsx` | script frames |
| Documents | `pages/workspace/CodeBlock.tsx`, `Properties.tsx` | script fences |

Renderer caches (`usePluginScripts`, model lists) are cleared on `window.app.onModelsChanged`; themes reload on `window.app.onThemesChanged`.
