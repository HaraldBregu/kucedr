# Installing and removing plugins

Plugins install from one place: the catalogue, an index file in the public [plugins registry](https://github.com/Kucedr/plugins-registry). The app has no screen that installs a plugin from a file, a folder or an address. The two [bundled plugins](bundled.md) come with the app and are updated with it.

## Where an install starts

| Place                                        | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Settings › Plugins** (`/settings/plugins`) | One list holds the installed plugins and the catalogue's; if the catalogue cannot be fetched, the installed plugins are still listed, with the error. A catalogue row has **Install**; an installed row has **Update** when the catalogue has a newer version. A catalogue plugin's own page (`/settings/plugins/marketplace/<id>`) shows its ID, author, **Requires Kucedr**, **Categories**, **Contents** and **Website**, and the same button. One click installs; nothing asks again. |
| First-run setup, step **Install plugins**    | The same catalogue, with the download progress and **Cancel** on each row.                                                                                                                                                                                                                                                                                                                                                                                                                |
| The agent's `plugin_tool`                    | Actions `list`, `catalog`, `info`, `install`, `update` and `uninstall`; the last four take one or more plugin ids. `install`, `update` and `uninstall` ask the user first; in a chat that came from a chat app nobody is there to answer, and the call runs unless the tool is set to deny (see [CHANNELS.md](../CHANNELS.md)). Only the assistant's chats get this tool: a voice conversation, a background task and a bot do not.                                                       |

All three call `installCatalogPlugin(id)`. A `kucedr://plugins/<id>` link opens that plugin's page in **Settings › Plugins** (`plugins_link.ts`); it installs nothing.

A plugin folder copied by hand into `~/.kucedr/plugins/<id>` is read as well, which is how an author tries a plugin while writing it. It starts switched off, and a contribution the app cannot read is left out instead of stopping an install.

## Catalogue

`listCatalog()` (`plugins_catalog.ts`) fetches `https://raw.githubusercontent.com/Kucedr/plugins-registry/main/index.json` and validates it:

```json
{
	"version": 1,
	"plugins": [
		{
			"id": "brave",
			"description": "…",
			"repository": "https://github.com/Kucedr/plugins-registry.git",
			"path": "plugins/brave",
			"ref": "brave-v1.0.3",
			"tags": ["search"],
			"integrity": "sha512-<base64>",
			"contains": ["providers"]
		}
	]
}
```

| Field         | Rule                                                                                                                                    |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `version`     | Literal `1`.                                                                                                                            |
| `id`          | Lowercase kebab-case, as in a plugin manifest.                                                                                          |
| `description` | Text shown for the plugin.                                                                                                              |
| `repository`  | A `https://github.com/<owner>/<repo>` address. An entry on another host is left out.                                                    |
| `path`        | Optional folder of the plugin inside the repository; no `.` or `..` parts.                                                              |
| `ref`         | The release tag.                                                                                                                        |
| `integrity`   | Optional: `sha512-` plus the 88 base64 characters of the release file's SHA-512. An entry without it is listed but cannot be installed. |
| `tags`        | Used as categories when the manifest has none.                                                                                          |
| `contains`    | The contribution kinds in the release file; values the app does not know are dropped.                                                   |

Other keys of an entry are ignored. For each entry the app reads `manifest.json` from `raw.githubusercontent.com` at `ref` (inside `path`) for the title, version, author, website, categories, icons and `minAppVersion`. Icons are the manifest's `assets/` files at `ref`. The download address is the GitHub release file `<id>-<version>.tgz` of that tag. An entry whose manifest cannot be read is left out. The catalogue is fetched on every call and is not kept.

`availablePlugins()` returns the catalogue entries that are not installed (`update: false`) and the installed ones whose catalogue version is newer (`update: true`). It leaves out the ids of bundled plugins and plugins that need a newer Kucedr.

## Download

`installCatalogPlugin(id)` (`plugins_install_catalog.ts`) refuses an id that is not in the catalogue and an entry without a checksum. `downloadPlugin()` (`plugins_download.ts`) then:

1. Accepts only an `https:` address, also after redirects.
2. Fetches the archive into memory and stops when the announced or the received size passes **200 MiB**.
3. Compares the SHA-512 of the bytes with the catalogue's `integrity`.
4. Hands the archive to `installPluginArchive()` with the id and version the catalogue lists.

`cancelInstall` aborts a running download; it then fails with `Download cancelled.`

## Archive

`installPluginArchive()` (`plugins_install_archive.ts`) first counts the entries of the tar archive, before anything is written: at most **10,000** entries and **256 MiB** unpacked (`limits.ts`). It then extracts into a temporary folder with `tar` in strict mode and keeps only regular files and folders; links and device entries are dropped. Then:

- `manifest.json` at the archive root: that folder is installed.
- Otherwise exactly one non-hidden top-level folder that holds `manifest.json`: that folder is installed. The registry's release files wrap the plugin in a folder named after its id.
- Otherwise: `The archive has no manifest.json at its root.`

The temporary folder is always deleted.

## Install

`installPlugin(source)` (`plugins_install.ts`):

1. Copies the source to `~/.kucedr/plugins/.install-<uuid>`.
2. `readPlugin()` runs the manifest checks (see [manifest.md](manifest.md)). The manifest's `id` and `version` must be the ones the catalogue lists.
3. `validatePluginContents()` checks every contribution with the loader that will serve it:
   - the id is not `bootstrap` and not the id of a bundled plugin
   - `apps/<id>`: a valid app manifest, and the `metadata.entry` file exists
   - `mcp/`: `listLocalMcpServers()` on the folder reports no problem
   - `scripts/<id>`: `readPluginScript()` passes
   - `channels/`: `readChannel()` passes
   - `themes/<id>`: `readTheme()` passes
   - `skills/<id>`: `validateSkill()` passes
4. App ids must be valid and not provided by another plugin (`apps/<id> is already provided by <plugin>.`).
5. If `~/.kucedr/plugins/<id>` exists, the channels and local MCP servers that run in it are ended (`plugins_stop.ts`) and the folder is renamed to `.backup-<id>.<uuid>`. Otherwise the plugin is new: it is switched on and the `capabilities` it declares are approved (see [mcp.md](mcp.md#capabilities)).
6. The staging folder is renamed to `<id>`. If that fails, the backup is put back.
7. The scan cache is cleared, the plugin's MCP servers are saved, and each of its local servers that is on is started once to list its tools (see [mcp.md](mcp.md)).
8. The staging and backup folders are deleted, and the plugins are reloaded, which starts the plugin's channels again.

If the app quits during an install, `recoverPluginInstalls()` (`plugins_recover.ts`) puts a backup back whose plugin folder is missing and deletes the other leftovers at the next start.

Kucedr never runs `npm install`, a build or a lifecycle script for a plugin. A local MCP server, a script and a channel must ship ready to run.

## Updates

Nothing updates by itself. The user clicks **Update**, or the agent calls `plugin_tool` with `update`, which refuses a plugin that is not in the catalogue or is already at the catalogue's version. Versions are compared by semver precedence (`plugins_version_compare.ts`).

An update is the same install over the existing folder:

- The plugin keeps its on or off state, its settings and secrets (they are stored by plugin id), and the capabilities approved earlier.
- A saved remote MCP server that still has the address of the replaced version moves to the new address. Its sign-in goes along only when the host stays the same.
- A saved local server gets the new command, arguments and folder, and the environment variables the new version declares; values the user saved are kept. Its tools are listed again if it is on.
- The saved copy of a server that the new version no longer has is deleted, unless the user pointed it elsewhere or another plugin has it too. So is that of a server that turned from remote to local or back; the new kind is saved without the old sign-in and values, and stays off if it was off.
- When the new version declares other `capabilities`, the calls of its tools ask first (see [mcp.md](mcp.md#capabilities)).

Installing an id that is already installed replaces it with the catalogue's version in the same way.

## Remove

**Uninstall** on a downloaded plugin's page, **Uninstall {{name}}** in its row menu, **Uninstall** on the first-run step and the agent's `uninstall` action call `uninstallPlugin(id)` (`uninstall.ts`). Settings asks first, in a dialog titled **Uninstall plugin?**: "Uninstall {{name}} from Kucedr? The settings and sign-ins Kucedr saved for it are removed. What it keeps outside Kucedr’s folder stays on this computer. You can install it again later." The first-run step does not ask.

`removePlugin(id)` (`plugins_remove.ts`) switches the plugin off, ends the channels and local MCP servers that run in its folder and deletes the folder. It also drops:

- the plugin's on or off state, settings and secrets, and those of the channels added from it
- the settings and vector database keys of its scripts, unless another plugin provides a script of the same name
- the MCP servers saved from it, with their sign-ins, unless another plugin provides them too

`uninstallPlugin(id)` then removes the plugin's provider key and sign-in and its search provider, switches its channels off and forgets who wrote through them, and closes its app windows. A bundled plugin cannot be removed (`Built-in plugins can be disabled but not removed.`).

Switching a plugin off without removing it is described in [loading.md](loading.md#enabled-state).

## What the checks cover

- Downloads use https only and have a size cap. The file must match the SHA-512 the catalogue pinned and be the plugin id and version the catalogue lists.
- Archives are limited in entries and unpacked size and cannot carry links or special files. A downloaded plugin's folder is checked for links again on every read.
- Paths in contribution manifests (app entries, script entries and instructions, the channel entry) must be relative, without `..`, `.`, empty parts or backslashes.
- Icons are capped at 256 KB.
- A plugin cannot take the id of a bundled plugin, and only a bundled plugin can use the Kucedr account as its sign-in.
- A plugin's MCP servers are saved switched on at install, and its local servers are started once right away to list their tools. The tools of a local server ask before each call until the user allows them.
- What a `UI` script prints is shown in a sandboxed frame without network access (see [scripts.md](scripts.md#display)).

These checks confirm that a package is the one the catalogue lists and that the app can read it. They do not review what its code does: a plugin's scripts, channel and local MCP servers are programs that run on this computer with the user's rights. Install plugins from authors you trust.

## The registry repository

The catalogue and most plugins live in [Kucedr/plugins-registry](https://github.com/Kucedr/plugins-registry):

```
plugins/<plugin-id>/        one folder per plugin, in the layout of manifest.md
registry/<plugin-id>.json   one entry per plugin: repository, path and release tag
index.json                  the catalogue the app reads: every entry with its checksum and contents
plugin.schema.json          schema of a registry entry
scripts/validate.mjs        checks the plugin folders
scripts/register.mjs        writes the registry entries from the released manifests
scripts/registry.mjs        checks the registry entries and builds index.json
.github/workflows/validate.yml
.github/workflows/release.yml
CONTRIBUTING.md
```

A plugin can also stay in its author's own GitHub repository; then only its `registry/<plugin-id>.json` entry is in the registry.

**Checks.** `validate.yml` runs on every pull request to `main`. `scripts/validate.mjs` applies the rules the app applies when it reads a plugin: the folder name equals the manifest `id`, the manifest passes schema version 5, the icons exist and are at most 256 KB, every contribution is readable (app manifest and entry file, skill frontmatter, script manifest with its files, channel manifest with its entry, model manifests), and the plugin has at least one contribution. It also refuses symbolic links and a `package.json` with an `install`, `preinstall` or `postinstall` script, and a changed plugin must have a higher `version` than on `main`. `scripts/registry.mjs` checks the registry entries: known fields only, an https repository, a relative `path`, and no two entries for the same repository and path. After a plugin is merged, its author is added to `CODEOWNERS` for its folder, so later changes need the author's review.

**Release.** `release.yml` runs on every push to `main`. For each plugin whose version has no release yet, it packs `plugins/<id>/` into `<id>-<version>.tgz`, without hidden files and `node_modules`, and uploads it to a GitHub release tagged `<id>-v<version>`. A release that exists is skipped, never replaced.

**Catalogue.** After the release, a maintainer runs two commands in the registry and pushes the result:

```sh
node scripts/register.mjs registry
node scripts/registry.mjs --check-remote --build
```

The first writes one entry per plugin, pointed at the release tag of the version on `main`. The second checks that each repository and tag can be reached, downloads each release file, and writes `index.json` with the file's SHA-512 as `integrity` and its contribution kinds as `contains`. An entry whose release file cannot be fetched is written without a checksum, and the app does not install it. The app sees a new version once `index.json` is on `main`.

## Source map

| Subject                            | Files                                                                                                            |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Catalogue and updates offered      | `src/main/plugins/plugins_catalog.ts`, `plugins_available.ts`, `plugins_version_compare.ts`                      |
| Download and archive               | `src/main/plugins/plugins_install_catalog.ts`, `plugins_download.ts`, `plugins_install_archive.ts`, `limits.ts`  |
| Install, recovery                  | `src/main/plugins/plugins_install.ts`, `plugins_validate_contents.ts`, `plugins_stop.ts`, `plugins_recover.ts`   |
| Remove                             | `src/main/plugins/plugins_remove.ts`, `uninstall.ts`                                                             |
| MCP servers of an installed plugin | `src/main/mcp/mcp_plugin_enable.ts`, `mcp_plugin_move.ts`, `mcp_plugin_drop.ts`, `mcp_plugin_refresh.ts`         |
| Agent tool                         | `src/main/agent/tools/plugins/`                                                                                  |
| Settings and setup screens         | `src/renderer/src/pages/settings/pages/plugins/`, `src/renderer/src/pages/start/components/SetupPluginsStep.tsx` |
| Link                               | `src/main/plugins/plugins_link.ts`                                                                               |
