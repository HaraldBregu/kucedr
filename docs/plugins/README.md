# Plugins

A plugin is a folder with a `manifest.json` and one or more **contribution folders**. It can add AI providers (models, search services, remote MCP servers), apps, local MCP servers, agent skills, scripts, themes, and a chat channel. The app has no separate extension API: each contribution kind is read by the subsystem that already handles that kind (the app list, the MCP registry, the skills registry, and so on), and that subsystem simply gets the enabled plugins' folders added to the roots it searches.

This folder describes how plugins work in the current code. [../PLUGINS.md](../PLUGINS.md) is the one-page overview.

| Doc                           | Covers                                                                                                            |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| [manifest.md](manifest.md)    | Folder layout, the `manifest.json` schema, contribution kinds                                                     |
| [loading.md](loading.md)      | Discovery, bundled vs user plugins, precedence, caching, file watching, enable/disable                            |
| [install.md](install.md)      | The catalogue, download, archive, install steps, updates, removal, what the checks cover, the registry repository |
| [settings.md](settings.md)    | Per-plugin settings and encrypted secrets                                                                         |
| [providers.md](providers.md)  | `models/`, `services/`, `mcp/<id>/manifest.json` and the provider catalog                                         |
| [apps.md](apps.md)            | `apps/`: apps that open in their own window or inside Kucedr                                                      |
| [mcp.md](mcp.md)              | `mcp/`: local stdio servers, `servers.json`, and the capabilities of remote servers                               |
| [skills.md](skills.md)        | `skills/`: agent skills                                                                                           |
| [scripts.md](scripts.md)      | `scripts/`: render, backup, vector database and hook scripts                                                      |
| [themes.md](themes.md)        | `themes/`: selectable light and dark themes                                                                       |
| [CHANNELS.md](../CHANNELS.md) | `channels/`: one chat app per plugin, its channels and who they talk to                                           |
| [ipc.md](ipc.md)              | Main ↔ renderer API and the Settings UI                                                                           |
| [bundled.md](bundled.md)      | The two plugins that ship in `resources/plugins/` and everything in them                                          |

## How it fits together

```
resources/plugins/<id>/     (bundled, read-only, ship with the app)
~/.kucedr/plugins/<id>/     (installed from the catalogue)
        │
        ▼
scanPlugins()  ── readPlugin() per folder: manifest schema, icons, links,
        │         models/services/mcp → provider, contribution ids
        ▼
cached ScannedPlugin[]  (reset by refreshPlugins(); fs.watch on both roots)
        │
        ├─ listPlugins()        → Settings › Plugins (PluginInfo)
        ├─ pluginProviders()    → provider catalog (src/main/models.ts)
        ├─ listThemes()         → Settings › General, theme picker
        ├─ pluginApps()         → src/main/apps/app_list.ts, app_plugin_directory.ts
        └─ pluginDirs(kind)     → <plugin>/<kind> folders of enabled plugins
                 ├─ mcp     → src/main/mcp/mcp_local_root.ts, mcp_server_roots.ts
                 ├─ skills  → src/main/agent/skills/skills_registry.ts
                 ├─ scripts → src/main/plugins/scripts/plugin_script_list.ts
                 └─ channels → src/main/channels/list.ts
```

Code lives in:

- `src/shared/plugin_manifest.ts`, `src/shared/plugin_types.ts` — schema and shared types
- `src/main/plugins/` — scanning, reading, install, remove, enable, settings, scripts, themes
- `src/main/agent/tools/plugins/` — the agent's plugin tool
- `src/main/ipc/plugins.ts`, `src/main/ipc/scripts.ts`, `src/preload/plugins.ts`, `src/preload/scripts.ts` — IPC
- `src/renderer/src/pages/settings/pages/plugins/` — Settings UI
