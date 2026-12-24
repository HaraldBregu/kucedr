# Plugin system strategy

Status: implemented, except the parts marked planned: the app bridge with permissions (section 9),
local model downloads (section 5.4), some screens (section 8), and the later phases (section 11).
[PLUGINS.md](PLUGINS.md) and [plugins/](plugins/README.md) describe what is built today.

This document is the design of how the Kucedr desktop app installs, loads, and distributes plugins. A
plugin is one package that can contain several kinds of contributions:

| Kind          | What it adds                                                                                                       | Where it runs                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| **apps**      | HTML/JS/CSS apps shown inside Kucedr (extension mode), or in their own window, as the app manifest's `mode` says   | Sandboxed iframe in the host UI, or sandboxed app window |
| **mcp**       | Agent tools served over MCP: local stdio servers or remote http servers                                            | Separate process, or remote                              |
| **providers** | Provider manifests: models, vector databases, web search, storage, and remote MCP services                         | Remote API, or a local server such as Ollama             |
| **skills**    | `SKILL.md` instruction packages for the agent                                                                      | No code                                                  |
| **scripts**   | Node scripts: views in chats and documents, backups, vector databases, and hooks around tool calls and model turns | Separate process; views are shown in a sandboxed iframe  |
| **themes**    | Light and dark theme tokens                                                                                        | No code                                                  |
| **channels**  | One chat app that reaches the main agent                                                                           | Separate process                                         |

Users install plugins from the in-app catalog. The app can also install from an https URL, which no
screen uses yet.

## 1. Goals and non-goals

Goals:

- Browse, install, update, enable, disable, and remove plugins from Settings → Plugins, with no
  restart.
- Support the contribution kinds above.
- Make sure a broken or malicious plugin can't compromise the main process or read other plugins'
  data.

Non-goals for v1:

- Running plugin JavaScript in the main process or in Kucedr's own renderer. See section 9.
- Letting anyone publish without review, paid plugins, or ratings. See section 11.

## 2. Existing pieces it builds on

| Need                      | Existing piece                                                                                                                                                                         |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Remote models             | `readCatalog()` in `src/main/models.ts` reads providers from plugins (`pluginProviders()`) and from `~/.kucedr/providers/<id>/`.                                                       |
| Running unknown providers | `streamProvider()` in `src/main/models/adapters/llm/llm_model.ts` picks the API from the model's `protocol`, and uses OpenAI-compatible chat for a provider that isn't in the catalog. |
| Local models              | The `ollama` plugin of the catalog plus `ModelLocation = 'remote' \| 'local'` in `src/shared/provider_types.ts`.                                                                       |
| Apps                      | `src/main/apps/*` (`appsRoot`, `appDirectory`, `AppRegistry`, `app_manifest_validate`, and `render` in `app_render.ts`).                                                               |
| MCP servers               | Local stdio servers are folders with `mcp.json`, read by `readLocalMcpServer()` and discovered through `mcpLocalDiscoveryRoots()` in `src/main/mcp/mcp_local_root.ts`.                 |
| Skills                    | `src/main/agent/skills/*` (`skillsRoot`, `skills_registry.ts`, `skills_resolve_folder.ts`).                                                                                            |
| Atomic install            | `src/main/agent/skills/skills_import.ts`: copy into a staging folder, validate, then rename.                                                                                           |

## 3. Layout

Plugins load from two folders:

- **Installed:** `path.join(userDataLocation(), 'plugins')`, which is `~/.kucedr/plugins`.
  Settings → Plugins installs here.
- **Built-in:** `resources/plugins/` in the repo, shipped with the rest of `resources/`
  (`bundledPluginsRoot()`). These can't be removed, and their ids are reserved: an installed plugin
  with the same id is refused.
- **Core plugin:** `resources/plugins/bootstrap/` (`CORE_PLUGIN_ID`) ships Kucedr's own apps, skills,
  scripts, and themes. It can't be disabled either.
- **Provider plugins:** each provider is its own plugin. `resources/plugins/kucedr/` is the only
  built-in one; the others come from the catalog.

Each plugin keeps every contribution kind in its own folder:

```text
~/.kucedr/plugins/<plugin-id>/
  manifest.json              plugin info, plus provider fields when it is a provider
  assets/                    images and other data, including the plugin and provider icons
  apps/<app-id>/
    manifest.json            title, description, mode, metadata, window
    index.html
    *.js, *.css, assets/
  mcp/
    servers.json             optional: server configs keyed by server id (stdio or http)
    <server-id>/
      mcp.json               a local server, with its files next to it
      manifest.json          or a remote server
  models/<model-id>/         provider only: manifest.json for one model
  services/<service-id>/     provider only: manifest.json for one service
  skills/<skill-id>/
    SKILL.md
  scripts/<script-id>/       manifest.json, instructions.md, the built entry
  themes/<theme-id>/         manifest.json
  channels/                  manifest.json and its script
```

Rules:

- The folder name must match the manifest `id`. All ids use lowercase kebab-case.
- **Plugins stay in their own folder.** Their files are never copied into `~/.kucedr/apps`,
  `providers`, or `skills`. Only local MCP servers get a copy, which still runs from the plugin folder
  (section 5.3). Uninstalling a plugin deletes its folder, its settings and secrets, and the MCP
  servers saved from it; the data its apps stored stays.
- **Loaders get extra roots.** Each existing loader keeps its logic and also scans the matching
  folder of every enabled plugin. There is no second registry.
- **Contribution ids are folder names.** Each contribution lives in `<kind>/<id>/` and is
  described by its own file (`manifest.json`, `mcp.json`, or `SKILL.md`); a plugin's one channel is
  `channels/manifest.json`. The plugin manifest doesn't list contributions; `pluginContents()` finds
  them from the folders. Ids aren't namespaced. When a user app, skill, or MCP server has the same id
  as a plugin's, the user's wins; between plugins, see
  [Conflicts between plugins](plugins/loading.md#conflicts-between-plugins).
- **No symlinks.** An installed plugin containing a link is rejected.

## 4. Manifest (schema version 5)

Implemented today (`src/shared/plugin_manifest.ts`):

```json
{
	"schemaVersion": 5,
	"id": "acme-tools",
	"title": "Acme Tools",
	"version": "1.0.0",
	"description": "Acme models, dashboard, and CRM tools.",
	"author": "Acme",
	"minAppVersion": "1.3.0",
	"icon": "icon.png"
}
```

An app's `apps/<id>/manifest.json` (see [APPS.md](APPS.md#opening-modes)) sets where it opens:

```json
{
	"title": "Acme CRM",
	"description": "Acme records for the current conversation.",
	"mode": "window",
	"metadata": { "version": "1.0.0", "category": "utility", "entry": "index.html" },
	"window": { "width": 640, "height": 800 }
}
```

Settings are declared under `settings.inputSchema` (see [plugins/settings.md](plugins/settings.md)):

```json
{
	"settings": {
		"inputSchema": {
			"type": "object",
			"properties": {
				"workspace": { "type": "string", "title": "Workspace" },
				"apiKey": { "type": "string", "title": "API key", "format": "password" }
			}
		}
	}
}
```

One addition is still planned:

```json
{
	"permissions": ["network:https://api.acme.test", "agent.prompt"]
}
```

Field rules:

- `schemaVersion`, `id`, `title`, `version`, `description`, and `author` are required. Unknown keys
  are rejected. The plugin must still contain at least one contribution.
- The manifest has no contribution list. Each `<kind>/<id>/` folder is one contribution.
- `settings` is optional. When present, Settings → Plugins shows a field per property, so plugins
  never ship settings UI code. Values with `format: "password"` are encrypted, and no value is ever
  written into the plugin folder. (The idea comes from OpenClaw's `openclaw.plugin.json`.)
- `capabilities` is optional and says what the tools of the plugin's remote MCP servers do.
  Installing the plugin approves them (see [plugins/mcp.md](plugins/mcp.md#capabilities)).
- `icon` is an optional png, svg, jpg, or webp file (256 KB max) in the plugin's `assets/`
  folder, which holds the plugin's images and other data. Settings shows them, and plugins without
  one get a default icon.
- `minAppVersion` blocks installing a plugin built for a newer Kucedr.
- `permissions` (planned) lists what the plugin's apps may do through the bridge in
  section 9. They are shown to the user before install, and anything not listed is denied.
- On install, each contribution must also be readable by its loader (`validatePluginContents()`):
  - an app needs a valid app `manifest.json` and entry file;
  - every `mcp` id needs either a folder `mcp/<id>/` with a valid `mcp.json` or `manifest.json`, or an
    entry in `mcp/servers.json`, but not both;
  - a provider needs valid provider fields; its id is the plugin `id`, and the ids of built-in plugins
    are refused;
  - a skill needs a valid `SKILL.md`;
  - scripts, themes, and a channel need a valid manifest of their own.

## 5. Contribution kinds

### 5.1 Apps

Apps load through the existing apps pipeline: `app_list.ts` and `appDirectory()` also look in
`pluginApps()`, and `AppRegistry` tracks them under their folder name, not namespaced; an
installed or debug app with the same id wins. The app manifest's optional `mode` picks where it
opens:

| `mode`                | Where it opens                                                                       |
| --------------------- | ------------------------------------------------------------------------------------ |
| `extension` (default) | Inside the main window, in place of the chat (`ExtensionPage`)                       |
| `window`              | Its own window, rendered by `render()` in `app_render.ts` with its `window` settings |
| `both`                | Inside the main window; its page in Settings → Apps also opens it in its own window  |

In extension mode the app's entry loads from `kucedr-app://<app-id>/<entry>` in a **sandboxed
iframe** (`sandbox="allow-scripts allow-downloads"`): no preload, no Node, and a CSP that blocks
network access and inline scripts. It reaches its key-value store (the same
`~/.kucedr/apps/<id>/data/store.json` its window uses) by `postMessage` to the host, which calls
`window.apps.getStoreValue` / `setStoreValue` / `deleteStoreValue`.

App JS is never injected straight into Kucedr's renderer. That renderer has the preload API, which
gives full access to the app's IPC, so injected plugin code would control the whole app. VS Code
makes the same choice with its webviews.

### 5.2 Removed: extensions

Plugins used to have a separate `extensions/<id>/` kind with its own manifest (`slot`), the
`kucedr-plugin://` and `kucedr-extension://` protocols, standalone imports into
`~/.kucedr/extensions`, and a Settings → Extensions page. All of it is gone: an app with `mode`
`extension` covers the same use.

### 5.3 MCP servers

A plugin's `mcp/` folder holds its servers in three forms. A server's id is its folder name or its
`servers.json` key; an `mcp.json` may set its own `id`.

- **Server folders:** `mcp/<id>/mcp.json` uses the existing local MCP format (`command`, `args`,
  `cwd`, `env`, `require_approval`), next to the server's own files. Folders support stdio only,
  as they do in `~/.kucedr/mcp/servers`.
- **`mcp/servers.json`:** one file with any number of servers, keyed by server id. Each value
  uses the same fields as `mcp.json`, plus `"type": "http"` with a `url` for remote servers
  (https, or http on loopback). A stdio entry's `cwd` is relative to `mcp/`. Settings cannot switch on a
  stdio entry yet, so give such a server its own folder.

  ```json
  {
  	"acme-search": { "type": "http", "url": "https://mcp.acme.test/mcp", "name": "Acme Search" },
  	"acme-cli": { "command": "node", "args": ["acme-crm/server.mjs", "--cli"] }
  }
  ```

- **Remote servers:** `mcp/<id>/manifest.json` names a server by its `url`. It is part of the
  plugin's provider (section 5.4) and signs in with OAuth or an API key
  (see [plugins/providers.md](plugins/providers.md)).
- The first two are read by `listLocalMcpServers()` (`mcp_servers_file_entries.ts` for `servers.json`),
  which `mcpLocalDiscoveryRoots()` points at `pluginDirs('mcp')`. Plugin servers keep
  `source: 'local'`; stdio ones run as separate processes, as local servers do today.
- Local servers from `mcp/<id>/mcp.json` and remote ones from `mcp/<id>/manifest.json` are saved enabled
  at install (`mcp_plugin_enable.ts`), as the user's own copy, which then takes precedence. Without that
  copy a plugin server is off, whatever its `enabled` says (`mcp_plugin_disabled.ts`).
- The plugin installer copies files exactly as they are and never runs `npm install` or lifecycle
  scripts. A stdio server must be bundled: one `.mjs` file, or its `node_modules` included in the
  archive.
- Plugin servers default to `require_approval: "always"` unless the user changes it.

### 5.4 Providers (models, vector databases, web search, storage, remote MCP)

A plugin is a provider when its own `manifest.json` has provider fields: `authentication`,
`apiKeyUrl`, `icon_dark_url`, `icon_light_url`, `instructions`, and any of `models`,
`vector_databases`, `web_search`, `storage`, and `mcp_servers`; or when it has `models/`,
`services/`, or remote `mcp/` folders, which hold the same entries one per folder. The provider id is
the plugin `id` and its name is the plugin `title`. Icon paths point into `assets/`
(`"/assets/acme-light.svg"`); without them the plugin's `icon` and `iconDark` are used.
`pluginProvider()` checks the fields with `validateProviderManifest()`, and `readCatalog()` reads
`pluginProviders()`, so every catalog API returns plugin entries as well (see section 5.6).

#### Vector databases only

Kucedr uses databases only to store and search embeddings (RAG and knowledge). The manifest key
`databases` is therefore renamed to **`vector_databases`**, for plugins and bundled providers alike:

```json
{
	"vector_databases": [
		{
			"id": "pinecone",
			"name": "Pinecone Vector Database",
			"description": "Store and search vector embeddings in Pinecone.",
			"url": "https://api.pinecone.io",
			"authentication": "api-key"
		}
	]
}
```

- **No `type` field.** Every entry is a vector database, so `DATABASE_TYPES`
  (`'vector' | 'sql' | 'nosql'`) and the per-entry type check in
  `src/shared/providers/validation.ts` are removed.
- **Validation:** `parseProviderManifest()` accepts `vector_databases` and rejects the old
  `databases` key with a clear error ("use vector_databases"). A plugin that ships `databases` is
  shown as unavailable instead of half-loading.
- **Runtime:** Knowledge uses a vector database through a plugin's `VECTOR` script
  (`src/main/database/vector_adapters.ts`, see [plugins/scripts.md](plugins/scripts.md#vector-scripts));
  the bundled `vector-db` script runs Pinecone. A `vector_databases` entry is only listed.
- **Renames:** the manifest key, `ProviderManifestDatabase` → `ProviderManifestVectorDatabase`,
  `loadDatabases()` → `loadVectorDatabases()`, `AppChannels.databases` →
  `AppChannels.vectorDatabases`, and the matching renderer calls (`lib/providers.ts`, Settings →
  Providers, Settings → Knowledge). Bundled manifests that have `"databases": []` change to
  `"vector_databases": []`, or drop the key.
- **Not renamed:** the stored credentials section (`StoredProviderKind 'databases'` in
  `providers_store.ts`) keeps its name. Users' saved API keys keep working with no data migration.

The rest of this section covers models.

**Remote models** (`"location": "remote"`): API models of any type the catalog supports
(see [plugins/providers.md](plugins/providers.md)). The model's `metadata.protocol` picks the adapter.
Credentials come from the provider settings or from the plugin's `format: "password"` settings, such
as `apiKey`. They are never stored in the manifest.

**Local models** (`"location": "local"`): today, models a local server such as Ollama already has.

The rest of this section is planned. A plugin can point to model weights that are downloaded after
install and run locally. In v1 they run through **Ollama**, which the app already supports, so Kucedr
doesn't bundle its own inference runtime. A local model declares a `source`:

```json
{
	"id": "acme-small",
	"name": "Acme Small 3B",
	"type": "large-language-model",
	"location": "local",
	"source": {
		"ollama": "acme/small:3b"
	}
}
```

or, for raw weights:

```json
{
	"source": {
		"url": "https://example.com/acme/small-q4.gguf",
		"sha256": "…",
		"sizeBytes": 2147483648,
		"format": "gguf"
	}
}
```

Install flow for local models:

1. Installing the plugin does **not** download weights. The model shows as "Not downloaded" in
   Settings → Models, with its size.
2. When the user clicks **Download**:
   - an `ollama` source calls Ollama's `/api/pull`;
   - a `url` source downloads to `~/.kucedr/models/<plugin-id>/<model-id>/`, with resume and a
     progress bar, checks `sha256`, and then registers the file with Ollama through `/api/create`.
3. If Ollama isn't running, the model shows "Requires Ollama" with a link, and no error is raised.
4. Removing the plugin offers to delete its downloaded weights, which are often several GB.

Running ONNX models (embeddings, speech) directly in the app without Ollama is deferred. See
section 11.

### 5.5 Skills

`skills_registry.ts` also scans `pluginDirs('skills')`. Each skill must contain `SKILL.md` and pass
the existing `validateSkill()` check.

### 5.5a Channels

A plugin may carry one channel, `channels/manifest.json` with its script: a chat app that reaches the main
agent. `pluginDirs('channels')` finds it. The contract and what the app decides are in [CHANNELS.md](CHANNELS.md).

### 5.6 Listing APIs return plugin contributions

The UI keeps calling the same APIs it calls today. No new "plugin models" or "plugin MCP" endpoints
are added. Each existing list function also reads enabled plugins, so the UI receives bundled,
user, and plugin entries in one list.

| UI API (IPC channel)                                 | Main function                                                 | Plugin source added                                              |
| ---------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------- |
| `AppChannels.models`                                 | `loadModels()` (`src/main/models.ts`)                         | plugin `manifest.json` → `models`                                |
| `AppChannels.vectorDatabases`                        | `loadVectorDatabases()`                                       | plugin `manifest.json` → `vector_databases`                      |
| `ServicesChannels.list`                              | `loadWebSearches()`                                           | plugin `manifest.json` → `web_search`                            |
| `AppChannels.storages`                               | `loadStorages()`                                              | plugin `manifest.json` → `storage`                               |
| `AppChannels.mcps`                                   | `loadMcps()`                                                  | plugin `manifest.json` → `mcp_servers` (remote catalog services) |
| MCP server list (`src/main/ipc/mcp.ts`)              | `listMcpRegistry()` over `mcpServerRoots()`                   | `mcp/*/mcp.json` (stdio) and `mcp/servers.json` (stdio and http) |
| `SkillsChannels.list`                                | `skills.list()` (`skills_list.ts`)                            | `skills/*/SKILL.md`                                              |
| Apps list (`src/main/ipc/apps.ts`)                   | `listApps()`                                                  | `apps/*`                                                         |
| Provider lookups (`ipc/provider.ts`, `ipc/agent.ts`) | `loadProviders()`, `findModel()`, `modelsFor()`, and the rest | Same catalog, so plugin providers resolve everywhere             |

How it works:

1. **One change covers all five catalog APIs.** `loadModels`, `loadVectorDatabases`, `loadWebSearches`,
   `loadStorages`, and `loadMcps` all come from `readCatalog()`, which reads `pluginProviders()` and
   then the folders of `~/.kucedr/providers`. The built-in providers arrive through their own built-in
   plugins like any other plugin's. The user's own providers load last, so user overrides still win.
2. **Local MCP servers:** `mcpLocalDiscoveryRoots()` returns
   `[localRoot, ...pluginDirs('mcp')]`.
3. **Skills and apps** scan `pluginDirs('skills')` and `pluginApps()` after their own roots.
4. **Entries are tagged with their source.** `PublicProvider` (shared by every catalog entry
   through `entry.provider`), `McpServerInfo`, `SkillInfo`, and the app list item get an optional
   field:

   ```ts
   readonly plugin?: { readonly id: string; readonly name: string; readonly version?: string };
   ```

   The field is absent for the user's own entries. The UI can show a "from Acme Tools" badge and
   filter by plugin without another request. Plugin MCP servers keep `source: 'local'` and add
   the `plugin` field.

5. **Disabled or unavailable plugins are left out.** `pluginDirs()` only returns enabled,
   available plugins, so their entries disappear from every list at once.
6. **Ids:** a plugin with the id of a built-in plugin is rejected at install. For
   apps, skills, and MCP servers, user entries win over plugin entries with the same id. Deleting
   a plugin's app or skill from its own settings page is refused; disable or remove the plugin
   instead.
7. **Lists stay fresh.** After an install, removal, or toggle, `PluginsIpc` refreshes the plugin
   scan cache and the provider catalog, then broadcasts `AppChannels.modelsChanged` and
   `AppChannels.themesChanged`. MCP, skill, and app lists are read fresh on each call.
   `watchPlugins()` watches both plugin folders, so plugins edited on disk during development reload
   too.

## 6. Main-process module: `src/main/plugins/`

Following the `src/main/apps/` style, each file holds one function:

| File                                                                       | Responsibility                                                                                                                                                                                                                                                           |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `plugins_root.ts`, `plugins_bundled_root.ts`                               | The installed root, `path.join(userDataLocation(), 'plugins')`, and the built-in one.                                                                                                                                                                                    |
| `plugins_scan.ts`, `plugins_read.ts`, `plugins_list.ts`                    | Read each `<root>/<id>/manifest.json` with the shared schema and list the result. A plugin that fails validation is listed as **unavailable**, with the reason, instead of being skipped. The other plugins keep loading.                                                |
| `plugins_store.ts`, `plugins_disabled.ts`, `plugins_set_enabled.ts`        | Store which plugins are on in electron-store. New installs start enabled.                                                                                                                                                                                                |
| `plugins_dirs.ts`, `plugins_providers.ts`                                  | `pluginDirs(kind)` returns the `<plugin>/<kind>` folders of enabled, available plugins, and `pluginProviders()` their providers.                                                                                                                                         |
| `plugins_install.ts`, `plugins_validate_contents.ts`                       | Take a source folder, copy it to `<root>/.install-<uuid>/`, validate the manifest, entries, `minAppVersion`, and per-kind checks, then rename it to `<root>/<id>`. Re-installing the same id replaces the old version. If anything fails, the staging folder is deleted. |
| `plugins_recover.ts`                                                       | At the next start, puts back or clears what an interrupted install left.                                                                                                                                                                                                 |
| `plugins_download.ts`, `plugins_install_archive.ts`                        | Download an https `.tgz` with `fetch` and a size cap, check `integrity` when one is given, extract it to a temp folder, then install.                                                                                                                                    |
| `plugins_remove.ts`                                                        | Deletes `<root>/<id>`, its enabled entry, its settings, and the MCP servers saved from it.                                                                                                                                                                               |
| `plugins_catalog.ts`, `plugins_available.ts`, `plugins_install_catalog.ts` | Fetch the catalog `index.json` (section 10), compare it with the installed plugins, and install from it.                                                                                                                                                                 |
| `plugins_settings.ts`, `plugins_save_settings.ts`                          | Read and write plugin settings; `password` values are encrypted.                                                                                                                                                                                                         |
| `plugins_watch.ts`                                                         | Rescans when a file in either root changes.                                                                                                                                                                                                                              |
| `themes.ts`, `scripts/`                                                    | Read themes, and list and run scripts (see [PLUGIN_SCRIPTS.md](PLUGIN_SCRIPTS.md)).                                                                                                                                                                                      |

Archives are extracted with `tar`. Extraction leaves out links and rejects entries that escape the
target folder. npm tarballs unpack into `package/`, and install uses that folder when present. The
desktop never shells out to `npm`.

After an install, removal, enable toggle, or saved setting, `PluginsIpc` emits `plugins:changed` on
`src/main/event_bus.ts` and tells the windows (section 5.6). The model, app, MCP, and skill lists then
refresh without a restart.

## 7. IPC and preload

`src/main/ipc/plugins.ts` and `src/preload/plugins.ts` follow the pattern of the other IPC modules.
[plugins/ipc.md](plugins/ipc.md) lists the channels. `models:download` and
`models:download-progress`, which download a local model and stream its progress, are still planned.

## 8. UI (Settings → Plugins)

Use the existing shadcn components and the patterns already on the plugins page:

- **One list:** installed and catalog plugins together, with a search and a category filter. A catalog
  plugin shows its icon, name, author, description, version, and an **Install** or **Update** button.
  An installed one has a menu to enable, disable, or remove it, and shows the reason when it couldn't
  be loaded.
- **Catalog page:** what a catalog plugin is and the kinds it contains.
- **Plugin detail:** the plugin's contributions, and a field per setting from `settings.inputSchema`.
- **Install from URL** and **Upload** buttons (planned).
- **Install confirmation** (planned): before every install, a dialog lists what the plugin adds and the
  permissions it requests.

Apps in extension mode share one host, `ExtensionPage`, on the home page.

## 9. Security model

- **No plugin code in the main process or in Kucedr's renderer, ever.** Code runs only where it's
  isolated:
  - apps in a sandboxed window, or in a sandboxed iframe in extension mode;
  - stdio MCP servers, scripts, and channels in their own process;
  - local models inside Ollama.
- **The bridge is narrow.** Today an app in extension mode reaches only its own key-value store. The
  full bridge is planned: apps call the host with `postMessage({ id, method, params })`, and the host
  checks each call against the plugin's declared `permissions` and rejects anything not listed.
  Initial methods:

  | Method                        | Permission        | Purpose                                                            |
  | ----------------------------- | ----------------- | ------------------------------------------------------------------ |
  | `theme.get`                   | none              | Returns theme tokens; updates are pushed too.                      |
  | `config.get`                  | none              | Returns the plugin's own non-sensitive config.                     |
  | `storage.get` / `storage.set` | none              | Per-plugin key-value storage.                                      |
  | `composer.insert`             | `composer.insert` | Inserts text into the message composer.                            |
  | `agent.prompt`                | `agent.prompt`    | Sends a prompt to the agent; the user sees it in the conversation. |
  | `mcp.call`                    | `mcp.call`        | Calls a tool on one of the plugin's _own_ MCP servers.             |
  | `app.open`                    | none              | Opens one of the plugin's own apps.                                |

- **Network is opt-in.** An app in extension mode gets a CSP without network access. Planned: each
  `network:<origin>` permission adds that origin to `connect-src`. An app in its own window has no CSP
  yet, so it can reach any host.
- **Paths are validated** on install and when serving files: no absolute paths, no `..`, no
  backslashes, no symlinks.
- **Downloads are https only**, size-capped, and checked against `integrity` when given. The catalog
  always gives it.
- **Manifests carry no secrets.** Credentials stay in the existing provider, MCP, and plugin
  credential stores.
- **Users approve each install** after seeing its contributions and permissions (planned, section 8).

## 10. Distribution

Kucedr's plugins and the registry live in one public GitHub repo, `Kucedr/plugins-registry`.
Its source, its packages, and the catalog all come from that repo, so there's no npm account or
second service. Plugins from other developers can stay in their own repositories and only add a
registry entry.

```text
plugins-registry/
  plugins/<plugin-id>/          Kucedr's plugins, the layout in section 3, one folder per plugin
  registry/<plugin-id>.json     one entry per plugin: repository, path, release ref
  index.json                    every entry with its release asset's checksum; the catalog
  .github/workflows/validate.yml
  .github/workflows/release.yml
  CONTRIBUTING.md               how to add or update a plugin
```

- **Contributing:** anyone adds a plugin by opening a pull request that adds
  `plugins/<plugin-id>/`, or updates one by changing its folder and raising `version`. A plugin in
  its own repository adds `registry/<plugin-id>.json` instead. The pull request is the review step.
  `CODEOWNERS` makes the plugin's author a required reviewer of their own folder, and a maintainer
  approves everything else.
- **Validation (`validate.yml`, on every pull request):** runs the same checks as
  `readPlugin()` and `validatePluginContents()`: the folder name matches `id`, the manifest is
  schema v5, there's at least one contribution, there are no symlinks, the icon is 256 KB or less,
  and stdio MCP servers are bundled. A changed plugin must have a higher `version` than the one
  on `main`. It also checks the registry entries. The checks are small Node scripts in the repo,
  so they don't depend on the app.
- **Packages (`release.yml`, on push to `main`):** for each plugin whose `version` has no release
  yet, it packs `plugins/<id>/` into `<id>-<version>.tgz` and uploads it to a GitHub Release tagged
  `<id>-v<version>`. Releases are never overwritten, so every version keeps a fixed URL.
- **Catalog:** after a release, a maintainer runs `node scripts/register.mjs registry` and
  `node scripts/registry.mjs --check-remote --build`, which point the entries at the new tags and
  rebuild `index.json` with each release asset's `sha512` integrity, then pushes. The catalog URL
  is a single constant in `plugins_catalog.ts`.
- **Download:** Settings → Plugins reads `index.json` and each plugin's manifest at its `ref`, and
  installing downloads the release asset through `downloadPlugin()`, checks `integrity`, and
  installs it into `~/.kucedr/plugins/<id>/` with `installPluginArchive()`.
- **Built-in plugins:** `resources/plugins/` holds `bootstrap` and `kucedr`. They ship with the app and
  are updated with it, so the catalog never offers them. Every other plugin lives in
  `plugins-registry` or in its author's repository.

```json
{
	"version": 1,
	"plugins": [
		{
			"id": "acme-tools",
			"name": "Acme Tools",
			"description": "Acme models, dashboard, and CRM tools.",
			"repository": "https://github.com/Kucedr/plugins-registry.git",
			"path": "plugins/acme-tools",
			"ref": "acme-tools-v1.0.0",
			"author": { "name": "Acme" },
			"integrity": "sha512-…",
			"contains": ["apps", "mcp", "providers", "skills"]
		}
	]
}
```

- **Updates:** an update is available when the catalog `version` is newer than the installed one.
  Updating reinstalls through the same atomic path, and the plugin's config is kept.
- **Private or development plugins:** copy the folder into `~/.kucedr/plugins/<id>/` and switch it on
  in Settings → Plugins. The `plugins:install-url` channel installs from an https URL, but no screen
  uses it yet.

## 11. Later phases

Build each of these only when a real plugin needs it.

1. **A built-in local runtime.** Run ONNX or GGUF models directly (for example with
   `onnxruntime-node` or `node-llama-cpp` in a `utilityProcess`), so local embeddings and speech
   work without Ollama.
2. **Background code.** Plugin JS that runs without UI (custom provider adapters), in one
   `utilityProcess` per plugin with the same permission-checked bridge. Until then, MCP servers
   cover tools, and scripts and channels cover hooks, backups, vector databases, and chat apps.
3. **Self-serve publishing.** A Supabase `plugins` table plus a storage bucket, with download
   counts and moderation, once outside authors outgrow pull requests.
4. **Signing.** Signed packages and a publisher identity for third-party plugins at scale.

## 12. Implementation order

1. ✅ Add the schema v5 manifest in `src/shared/plugin_manifest.ts`.
2. ✅ Add the `src/main/plugins/` core (root, list, enabled, dirs, install, download, remove) and the
   IPC handlers.
3. ✅ Rename `databases` to `vector_databases` (section 5.4) in the manifest key, validation, types,
   `loadVectorDatabases()`, `AppChannels.vectorDatabases`, bundled manifests, and the renderer.
   Verify with `npm run typecheck`, and confirm Pinecone still connects in Settings → Knowledge.
4. ✅ Connect the listing APIs (section 5.6): `readCatalog()` (models, vector databases, web search,
   storage, and remote MCP), `mcpLocalDiscoveryRoots()`, skills, and apps. Add the `plugin` source
   tag and refresh on `plugins:changed`.
5. ✅ Build the Settings → Plugins list (enable, disable, remove). Upload, Install from URL, and the
   install confirmation dialog listing contributions are still to do.
6. ✅ Add the settings fields generated from `settings.inputSchema`.
7. Add the full postMessage bridge for apps. Done so far: the app manifest `mode`
   (`extension` by default, `window`, or `both`); extension-mode apps open from the command menu
   or Settings → Apps in place of the chat (`ExtensionPage`), loaded from `kucedr-app://` in a
   sandboxed iframe with a CSP that blocks network access; and a `postMessage` store bridge that
   shares the app's window store. The separate extensions kind was removed.
8. Add local model downloads (Ollama pull, then URL plus `sha256`).
9. ✅ Create the `plugins-registry` repo with `validate.yml`, `release.yml`, `CODEOWNERS`, and
   `CONTRIBUTING.md` (section 10). Then add the catalog: `plugins_catalog.ts`, the catalog plugins in
   Settings → Plugins, the `integrity` check in `downloadPlugin()`, and updates.
10. ✅ Update [PLUGINS.md](PLUGINS.md) to describe schema v5 and the desktop flow, and
    [PROVIDERS.md](PROVIDERS.md) to use `vector_databases`.

## 13. Verification

- `npm run typecheck && npm run lint`.
- Build a sample `acme-tools` plugin containing one `both`-mode app, one stdio MCP
  server, a provider with one remote model and one vector database, and one skill. Then:
  1. **Copy it into `~/.kucedr_debug/plugins/` and switch it on:**
     - the app opens inside Kucedr by default and in its own window from **Open in window** on its page
       in Settings → Apps, sharing one store;
     - the MCP server appears, switched off, in Settings → MCP Servers, and its tools reach the agent
       once it is switched on;
     - the model comes back from `AppChannels.models` and appears in Settings → Models with the plugin's
       name;
     - the vector database comes back from `AppChannels.vectorDatabases`;
     - a plugin manifest that uses the old `databases` key is shown as unavailable;
     - disabling the plugin removes them from both responses without a restart;
     - the skill appears in Skills.
  2. **Download the local model** (once section 5.4 is built): progress is shown, and the model then
     answers a chat through Ollama. With Ollama stopped, it shows "Requires Ollama" instead of an
     error.
  3. **Test the bridge** (once section 9 is built): a `composer.insert` call from the app works when
     declared and is rejected when the permission is removed. `fetch` to an undeclared origin is
     blocked by CSP.
  4. **Install from the catalog:** after publishing a test `index.json`, Install and then Update
     both work. Changing `integrity` makes the install fail.
  5. **Disable and remove:** disabling removes every contribution but the MCP servers
     saved from the plugin, which stay listed, and closes the plugin's app windows. Removing also
     deletes the folder, its settings, and its provider key and sign-in.
  6. **Reject bad packages:** a malformed manifest, a `../` entry, or a newer `minAppVersion` is
     rejected, a symlink in the archive is left out, and nothing else is left in `~/.kucedr/plugins`.
- Run `npm run dev` and check the whole flow end to end.
