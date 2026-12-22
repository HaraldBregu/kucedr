# Installing and removing plugins

## Sources

| Entry point | Function | Used by |
|---|---|---|
| Remote catalog by id | `installCatalogPlugin(id)` | Settings → Plugins (Available, Marketplace), onboarding plugins step |
| Any https URL | `downloadPlugin(url)` | `window.plugins.installUrl` (IPC exists; no renderer UI calls it today) |
| Local folder | `installPlugin(folder)` | Internal, called by the two above |
| Manual | Copy a folder into `~/.kucedr/plugins/<id>` | Picked up by the watcher; starts off, and is turned on in Settings → Plugins |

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

For each entry it reads `manifest.json` from `raw.githubusercontent.com` at `ref` (inside `path`) for the title, version, author, icons and `minAppVersion`, and sets `url` to the GitHub release asset `<id>-<version>.tgz` of that tag.

- Only GitHub repositories are listed; other hosts are skipped.
- `integrity` must be `sha512-` plus 88 base64 characters; installs refuse an entry without it.
- Icons are the manifest's `assets/` files at `ref`.
- Unknown values in `contains` are dropped.

`availablePlugins()` returns catalog entries that are not installed (`update: false`), plus installed ones whose catalog version is newer (`update: true`). Bundled plugins are left out: they update with the app, and a user copy of one is not loaded (see [loading.md](loading.md)).

## Download

`downloadPlugin(url, integrity?)` (`plugins_download.ts`):

1. The URL must parse and use `https:`.
2. Fetches the archive. Rejects if `content-length` or the streamed size goes over **200 MB**.
3. If `integrity` is given (always, for catalog installs), checks `sha512-` + base64 SHA-512 of the bytes.
4. Writes the bytes to a temp folder as `plugin.tgz` and calls `installPluginArchive()`.

## Archive

`installPluginArchive(file)` (`plugins_install_archive.ts`) extracts a tar/tgz into a temp folder with `tar` in strict mode, **keeping only regular files and directories**. Links and devices are dropped. Then:

- `manifest.json` at the archive root → install that folder.
- Otherwise exactly one non-hidden top-level folder that contains `manifest.json` → install that folder. This covers npm tarballs (`package/`) and GitHub-style wrappers.
- Otherwise: `The archive has no manifest.json at its root.`

## Install

`installPlugin(source)` (`plugins_install.ts`):

1. Copies the source to `~/.kucedr/plugins/.install-<uuid>` (symlinks copied verbatim so the next step can catch them).
2. `readPlugin(staging, null)` runs the full manifest checks (see [manifest.md](manifest.md)). The id comes from the manifest, not the folder name.
3. `validatePluginContents()` checks every contribution with the loader that will serve it:
   - id must not be that of a bundled plugin (`bootstrap`, `kucedr`)
   - `apps/<id>`: valid app manifest, and the `metadata.entry` file exists
   - `mcp/`: `listLocalMcpServers()` on the folder reports no diagnostics
   - `scripts/<id>`: `readPluginScript()` passes
   - `skills/<id>`: `validateSkill()` passes
4. If `~/.kucedr/plugins/<id>` exists, renames it to `.backup-<uuid>`.
5. Renames staging to `<id>`. If that fails, the backup is restored.
6. A new plugin starts enabled; an update keeps its on or off state.
7. Clears the scan cache and returns the new `PluginInfo`.
8. Always deletes staging and backup folders.

Installing the same id again is an in-place upgrade or downgrade. Settings and secrets are keyed by id, so they carry over.

## Remove

`removePlugin(id)` (`plugins_remove.ts`) deletes the plugin folder and clears the cache. Bundled plugins can't be removed (`Built-in plugins can be disabled but not removed.`). The plugin's settings, secrets and on or off state go with it, as do the settings of its scripts that no other plugin has and the MCP servers it added. `uninstallPlugin(id)` (`uninstall.ts`), which Settings and the agent call, does this, then removes the plugin's provider key and sign-in and closes its app windows.

## Safety summary

- Downloads over https only, with a size cap and SHA-512 check for catalog installs.
- Archives can't carry links or special files; user plugin folders are re-checked for links on every read.
- Paths in contribution manifests (app entries, script entries and instructions) must be relative, with no `..`, `.`, empty segments, or backslashes.
- Icons are capped at 256 KB.
- Plugins can't claim the id of a bundled plugin.
- A plugin's MCP servers, local (`mcp/<id>/mcp.json`) and remote (`mcp/<id>/manifest.json`), are saved enabled when the plugin is installed or updated, so installing a plugin runs its local servers. Their tools ask before each call unless the user allows them.
- Script output is shown in a sandboxed iframe with a CSP that blocks network access (see [scripts.md](scripts.md)).

Plugin code (script entries, local MCP commands, app pages) runs with the same trust as the app. Nothing sandboxes a script's Node process itself.
