# Installing and removing plugins

## Sources

| Entry point | Function | Used by |
|---|---|---|
| Remote catalog by id | `installCatalogPlugin(id)` | Settings → Plugins (Available, Marketplace), onboarding plugins step, the agent's plugin tool (`install`, `update`) |
| Any https URL | `downloadPlugin(url)` | `window.plugins.installUrl` (IPC exists; no renderer UI calls it today) |
| Local folder | `installPlugin(folder)` | Internal, called by the two above |
| Manual | Copy a folder into `~/.kucedr/plugins/<id>` | Picked up by the watcher; starts switched off |

A `kucedr://plugins/<id>` link opens that plugin's page in Settings → Plugins (`plugins_link.ts`); it installs nothing. The agent's plugin tool (`src/main/agent/tools/plugins/`) lists, installs, updates and uninstalls catalog plugins, and each change asks the user first, except in a chat that came from a chat app, where nothing asks (see [CHANNELS.md](../CHANNELS.md)).

## Catalog

`listCatalog()` (`plugins_catalog.ts`) fetches `https://raw.githubusercontent.com/Kucedr/plugins-registry/main/index.json` and validates it:

```json
{
	"version": 1,
	"plugins": [
		{
			"id": "brave",
			"name": "Brave",
			"description": "…",
			"repository": "https://github.com/Kucedr/plugins-registry.git",
			"path": "plugins/brave",
			"ref": "brave-v1.0.2",
			"tags": ["search"],
			"integrity": "sha512-<base64>",
			"contains": ["providers"]
		}
	]
}
```

The description, tags, `contains` and checksum come from the entry. For each entry it reads `manifest.json` from `raw.githubusercontent.com` at `ref` (inside `path`) for the title, version, author, website, categories (the tags when missing), icons and `minAppVersion`, and sets `url` to the GitHub release asset `<id>-<version>.tgz` of that tag. An entry whose manifest cannot be read is left out. The catalog is fetched on every call.

- Only GitHub repositories are listed; other hosts are skipped.
- `integrity` must be `sha512-` plus 88 base64 characters; installs refuse an entry without it.
- Icons are the manifest's `assets/` files at `ref`.
- Unknown values in `contains` are dropped.

`availablePlugins()` returns catalog entries that are not installed (`update: false`), plus installed ones whose catalog version is newer (`update: true`). It leaves out the ids of bundled plugins, which are updated with the app, and plugins that need a newer app.

## Download

`downloadPlugin(url, integrity?)` (`plugins_download.ts`):

1. The URL must parse and use `https:`, also after redirects.
2. Fetches the archive into memory. Rejects if `content-length` or the streamed size goes over **200 MiB**.
3. If `integrity` is given (always, for catalog installs), checks `sha512-` + base64 SHA-512 of the bytes.
4. Calls `installPluginArchive()`. A catalog install also passes the id and version it expects.

## Archive

`installPluginArchive(archive)` (`plugins_install_archive.ts`) first counts the entries of the tar/tgz, before anything is written: at most **10,000** entries and **256 MiB** unpacked (`limits.ts`). It then extracts into a temp folder with `tar` in strict mode, **keeping only regular files and directories**. Links and devices are dropped. Then:

- `manifest.json` at the archive root → install that folder.
- Otherwise exactly one non-hidden top-level folder that contains `manifest.json` → install that folder. This covers npm tarballs (`package/`) and GitHub-style wrappers.
- Otherwise: `The archive has no manifest.json at its root.`

## Install

`installPlugin(source)` (`plugins_install.ts`):

1. Copies the source to `~/.kucedr/plugins/.install-<uuid>` (symlinks copied verbatim so the next step can catch them).
2. `readPlugin(staging, expected?.id ?? null)` runs the full manifest checks (see [manifest.md](manifest.md)). The id comes from the manifest, not the folder name; a catalog install must have the id and version the catalog lists.
3. `validatePluginContents()` checks every contribution with the loader that will serve it:
   - id must not be the id of a bundled plugin (reserved)
   - `apps/<id>`: valid app manifest, and the `metadata.entry` file exists
   - `mcp/`: `listLocalMcpServers()` on the folder reports no diagnostics
   - `scripts/<id>`: `readPluginScript()` passes
   - `channels/`: `readChannel()` passes
   - `themes/<id>`: `readTheme()` passes
   - `skills/<id>`: `validateSkill()` passes
4. App ids must be valid and not provided by another plugin.
5. If `~/.kucedr/plugins/<id>` exists, ends the channels and local MCP servers that run in it (`plugins_stop.ts`) and renames it to `.backup-<id>.<uuid>`. Otherwise the plugin is new: it is switched on and its `capabilities` are approved (see [mcp.md](mcp.md)).
6. Renames staging to `<id>`. If that fails, the backup is restored; if that fails too, it stays for the next start.
7. A new plugin starts enabled; an update keeps its on or off state.
7. Clears the scan cache and saves the plugin's MCP servers (see [mcp.md](mcp.md)), then returns the new `PluginInfo`. A saved remote server that still has the address of the replaced version moves to the new one; its sign-in goes along only when the host stays the same. The saved copy of a server that the new version no longer has is deleted, as removing the plugin does, unless the user pointed it elsewhere or another plugin has it too. So is that of a server that turned from remote to local or back; the new kind is saved without its sign-in and values, and stays off if it was off.
8. Always deletes staging and backup folders.

Installing the same id again is an in-place upgrade or downgrade. It keeps the on or off state, and settings and secrets are keyed by id, so they carry over. If the app quits during an install, `recoverPluginInstalls()` puts the backup back or clears the leftovers at the next start.

## Remove

`removePlugin(id)` (`plugins_remove.ts`) switches the plugin off, ends the channels and local MCP servers that run in its folder, deletes the folder and clears the cache. Bundled plugins can't be removed (`Built-in plugins can be disabled but not removed.`). It also drops the plugin's on or off state, its settings and secrets, the settings and vector keys of its scripts, and the MCP servers saved from it, unless another plugin provides them too. `uninstallPlugin(id)` (`uninstall.ts`), which Settings and the agent call, does this, then removes the plugin's provider key and sign-in, switches off and unlinks its channels, and closes its app windows.

## Safety summary

- Downloads over https only, with a size cap, and a SHA-512, id and version check for catalog installs.
- Archives are limited in entries and unpacked size, and can't carry links or special files; user plugin folders are re-checked for links on every read.
- Paths in contribution manifests (app entries, script entries and instructions) must be relative, with no `..`, `.`, empty segments, or backslashes.
- Icons are capped at 256 KB.
- Plugins can't claim the id of a bundled plugin.
- A plugin's MCP servers, local (`mcp/<id>/mcp.json`) and remote (`mcp/<id>/manifest.json`), are saved enabled when the plugin is installed or updated, so installing a plugin runs its local servers. Their tools ask before each call unless the user allows them.
- Script output is shown in a sandboxed iframe with a CSP that blocks network access (see [scripts.md](scripts.md)).

Plugin code (script entries, local MCP commands, app pages) runs with the same trust as the app. Nothing sandboxes a script's Node process itself.
