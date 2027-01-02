# Script contributions (`scripts/`)

A script is a small Node program a plugin ships. Its `type` (`PLUGIN_SCRIPT_TYPES`) says when it runs:

| Type                                                                 | Runs                                                            | Purpose                                                                                                      |
| -------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `UI` (default)                                                       | `child_process.spawn` with Electron as Node, one run per render | Turns JSON input into a self-contained HTML document shown in chats and documents                            |
| `STORAGE`                                                            | `utilityProcess.fork`, one run per operation, no time limit     | Backs up and restores folders to cloud storage                                                               |
| `VECTOR`                                                             | `utilityProcess.fork`, one run per operation, no time limit     | Mirrors the Knowledge index to a vector database                                                             |
| `PRE_TOOL_USE`, `POST_TOOL_USE`, `PRE_MODEL_TURN`, `POST_MODEL_TURN` | `child_process.spawn` with Electron as Node, one run per event  | Hooks around the agent's tool calls and model turns. See [PLUGIN_SCRIPT_HOOKS.md](../PLUGIN_SCRIPT_HOOKS.md) |

Every script runs with the script folder as its working directory and a reduced environment: only basic variables of the app's own environment are passed on, such as the path, the home folder, the user, the language and the temporary folder. A script is a normal program on this computer and runs with the user's rights; only the HTML a `UI` script prints is shown in a sandbox (see [Display](#display)).

## Folder

```
scripts/<name>/
  manifest.json
  instructions.md      loaded by the agent through script_load; optional for hooks
  dist/index.mjs       the entry (any relative path)
  src/, package.json   build sources; not read by the app
```

The folder name is the script `name` and must be kebab-case. Ship the **built** entry: the app runs it as-is and never installs dependencies or builds anything.

## Manifest

`readPluginScript()` (`src/main/plugins/scripts/plugin_script_read.ts`), strict schema:

| Field                   | Required                    | Rule                                                                                                                                          |
| ----------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`                 | yes                         | Non-empty.                                                                                                                                    |
| `description`           | yes                         | 1–1024 chars. For `UI` scripts, `script_list` shows it to the agent.                                                                          |
| `author`                | no                          |                                                                                                                                               |
| `type`                  | no                          | One of the types above. Default `UI`.                                                                                                         |
| `metadata.version`      | yes                         | Non-empty. Stored in the script ref.                                                                                                          |
| `metadata.category`     | yes                         | Non-empty, e.g. `data`, `sync`.                                                                                                               |
| `metadata.entry`        | yes                         | Relative path; file must exist.                                                                                                               |
| `metadata.instructions` | yes, but optional for hooks | Relative path to a `.md` file; must exist.                                                                                                    |
| `inputSchema`           | no                          | `{ type: "object", … }`, any extra JSON Schema keys. Used by the document script form.                                                        |
| `settings`              | no                          | `{ inputSchema: { type: "object", properties, required? } }` with `string` and `boolean` properties. See [Script settings](#script-settings). |
| `fence`                 | no                          | Kebab-case code-fence language that renders this script in markdown.                                                                          |
| `height`                | no                          | Initial frame height, 80–2000, default 320.                                                                                                   |

Example (`bootstrap/scripts/chart/manifest.json`, abridged):

```json
{
	"title": "Chart",
	"description": "Render bar, line, pie, … charts from data, with an optional title.",
	"type": "UI",
	"metadata": {
		"version": "1.0.0",
		"category": "data",
		"entry": "dist/index.mjs",
		"instructions": "instructions.md"
	},
	"inputSchema": {
		"type": "object",
		"required": ["type", "xKey", "series", "data"],
		"properties": { "…": {} }
	},
	"fence": "chart",
	"height": 320
}
```

`pluginScripts(type)` (`plugin_script_list.ts`) lists the scripts of enabled plugins. Bundled plugins claim names first, then user plugins in id order; later claims and scripts that fail to read are skipped with a console warning.

### Script settings

**Settings › Scripts** (`/settings/scripts`) lists the scripts of all types; a script's page (`/settings/scripts/<name>`) builds a form from `settings.inputSchema`: a switch for `boolean`, a text field for `string`, with a folder picker for `format: "directory"`. The values are stored as strings, unencrypted, under `scriptSettings[<name>]` in `~/.kucedr/plugins/settings.json`. A save replaces all values of the script; a key the manifest does not declare is refused, and a `boolean` must be `true` or `false`.

Hook scripts get the values with each event, and a hook does not run while one of its `required` settings is empty or `false`. The other types do not read these values: a `STORAGE` script gets the backup settings and a `VECTOR` script its API key (below).

## UI scripts

### Render contract

`renderPluginScript(name, input, theme)` (`plugin_script_render.ts`):

- runs `process.execPath <entry>` with `ELECTRON_RUN_AS_NODE=1`, cwd set to the script folder
- writes `{"input": …, "theme": "light" | "dark"}` to **stdin**
- expects a complete HTML document on **stdout** and exit code 0
- on a non-zero exit, rejects with stderr (or `exited with code N`). Scripts validate their input and write a clear message to stderr; the agent sees it and can fix the input.
- 10 s timeout, 2 MB output cap
- at most 3 renders run at once; further ones wait their turn
- the last 32 results are cached in memory by `(directory, plugin version, script version, name, input, theme)`. Failures are not cached.

Minimal entry:

```js
import fs from 'node:fs';
const { input, theme } = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
if (!input?.text) {
	process.stderr.write('text is required');
	process.exit(1);
}
process.stdout.write(`<!doctype html><html><body>${input.text}</body></html>`);
```

### Display

`PluginScriptFrame` (`src/renderer/src/components/plugin-script/Frame.tsx`):

- calls `window.scripts.render(name, input, theme)` and re-renders when the app theme changes
- `pluginScriptDocument()` (`document.ts`) adds, right after `<head>` (or at the top if there is no head):
  - a CSP: `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:`
  - `:root { color-scheme; --<token>: <value>; … }` with the app's theme colors as CSS variables (`--background`, `--foreground`, `--ring`, …)
- hands the document to `window.scripts.frame(html)`, which keeps it in memory and returns a `kucedr-script://frame/<id>` address that serves it with the same CSP as a header (`src/main/frames/`). One document may have at most 5,000,000 characters. The most recent documents are kept, up to 40,000,000 characters in total; an older frame is rendered again when it is shown.
- shows it in `<iframe sandbox="allow-scripts">`. There is no same-origin access and no network. All JS and CSS must be inlined, and images and fonts must be data URLs.
- resizes the frame when the page posts `{ type: 'kucedr:script-height', height }` to its parent (clamped to 80–2000)

### Agent use

Three actions of the `application` tool (`src/main/agent/tools/application/`) reach the UI scripts. A bot gets each as a tool of its own with the same name:

- `script_list` → `{ name, title, description }` of each script
- `script_load { name }` → `instructions.md`
- `script_run { name, input }` → renders once (light theme) to validate, then returns `{ ok, shown, script: PluginScriptRef }`

The chat shows a `script_run` call as a `PluginScriptCard`, which renders the frame from the call's `name` and `input`.

### In markdown and documents

A fenced block whose language is a script's `fence` renders that script (`src/renderer/src/pages/workspace/CodeBlock.tsx`):

````markdown
```chart
{"script": {"name": "chart", "version": "1.0.0", "plugin": "bootstrap", "pluginVersion": "1.6.0", "createdAt": "…"}, "input": { … }}
```
````

`script` is a `PluginScriptRef` (`src/shared/plugin_script_ref.ts`): which script and plugin version produced the block, kept so stored content can be migrated when scripts change. A block that holds only the input is rendered too, and the editor adds the ref. The document toolbar's **Insert script** menu lists the scripts with a `fence`, and a script with an `inputSchema` gets a form (`Properties.tsx`).

## STORAGE scripts

`forkSync(operation)` (`src/main/backup/fork.ts`) runs the `STORAGE` script the user picked in the backup settings (`serviceId`) with `utilityProcess.fork`. Contract:

- parent → child, one message: `{ operation: 'backup' | 'restore', provider, roots: [{ path, prefix, prune }], protectedRoot, held?, vaultKey?, maxFileMb?, excludePatterns? }`
- child → parent, one message on `process.parentPort`: `{ result }` or `{ error: string }`
- the parent kills the child after the reply; an exit with no reply rejects

`protectedRoot` is the Kucedr data folder. The script must never read or write its protected subfolders, such as `settings`, `providers`, `storage` and the browser profiles; the bundled script's `instructions.md` lists them all. `prune` is true only when no other folder can store under the prefix, and `maxFileMb` and `excludePatterns` say which files to skip. `vaultKey` opens files of the encrypted data folder for a backup with a passphrase; it is given only to a script of the core plugin.

On a restore, `held` is `{ path, folders }`: the script creates `held.path` and writes the files that belong in `folders` (plugins, connector servers and skills) of the data folder there, and Kucedr asks the user before it uses them. For a script that does not create `held.path`, Kucedr swaps changed folders back after the restore. Bundled implementation: `bootstrap/scripts/backup-s3`, see [BACKUP.md](../BACKUP.md).

## VECTOR scripts

Each enabled `VECTOR` script is a vector database to pick in the Knowledge settings; its API key is saved on the script's page, encrypted, in `~/.kucedr/providers/vector.json`. The bundled `vector-db` script uses the `apiKey` of the `pinecone` plugin when no key is saved on its page and that plugin is enabled.

`forkVectorScript()` (`src/main/database/fork.ts`) runs the script with the same message and reply contract as a `STORAGE` script: one message `{ operation: 'upload' | 'discard' | 'purge', provider: { apiKey }, indexName, generation, … }`, one reply `{ result }` or `{ error }`. `upload` also gets `dimensions` and `records: [{ id, path, text, vector }]`; `purge` replies with `{ deleted }`. Bundled implementation: `bootstrap/scripts/vector-db`, see [KNOWLEDGE_VECTOR.md](../KNOWLEDGE_VECTOR.md).

## Bundled scripts

`bootstrap` ships seven scripts: `chart`, `backup-s3`, `vector-db` and four log hooks. [bundled.md](bundled.md) lists them.

## Source map

| Subject                 | Files                                                                                                                            |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Manifest, list          | `src/main/plugins/scripts/plugin_script_read.ts`, `plugin_script_list.ts`                                                        |
| Run and cache           | `src/main/plugins/scripts/plugin_script_spawn.ts`, `plugin_script_render.ts`                                                     |
| Hooks, settings         | `src/main/plugins/scripts/plugin_script_hooks.ts`, `plugin_script_settings.ts`, `plugin_script_save_settings.ts`                 |
| Frames                  | `src/main/frames/`, `src/renderer/src/components/plugin-script/`                                                                 |
| Agent actions           | `src/main/agent/tools/application/`                                                                                              |
| Storage and vector runs | `src/main/backup/fork.ts`, `src/main/database/fork.ts`, `src/main/database/vector_script.ts`, `src/main/database/vector_keys.ts` |
| Settings pages          | `src/renderer/src/pages/settings/pages/scripts/`                                                                                 |
