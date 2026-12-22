# Script contributions (`scripts/`)

A script is a small Node program a plugin ships. It has one of two types (`PLUGIN_SCRIPT_TYPES`):

| Type | Runs | Purpose |
|---|---|---|
| `UI` (default) | `child_process.spawn` with Electron as Node, one run per render | Turns JSON input into a self-contained HTML document shown in chats and documents |
| `STORAGE` | `utilityProcess.fork`, one run per operation | Backs up and restores folders to cloud storage |

## Folder

```
scripts/<name>/
  manifest.json
  instructions.md      loaded by the agent through application (action script_load)
  dist/index.mjs       the entry (any relative path)
  src/, package.json   build sources; not read by the app
```

The folder name is the script `name` and must be kebab-case. Ship the **built** entry: the app runs it as-is and never installs dependencies or builds anything.

## Manifest

`readPluginScript()` (`src/main/plugins/scripts/plugin_script_read.ts`), strict schema:

| Field | Required | Rule |
|---|---|---|
| `title` | yes | Non-empty. |
| `description` | yes | 1–1024 chars. Shown to the agent by the action `script_list`. |
| `author` | no | |
| `type` | no | `UI` (default) or `STORAGE`. |
| `metadata.version` | yes | Non-empty. Stored in the script ref. |
| `metadata.category` | yes | Non-empty, e.g. `data`, `sync`. |
| `metadata.entry` | yes | Relative path; file must exist. |
| `metadata.instructions` | yes | Relative path to a `.md` file; must exist. |
| `inputSchema` | no | `{ type: "object", … }`, any extra JSON Schema keys. Used by Settings and the document script form. |
| `fence` | no | Kebab-case code-fence language that renders this script in markdown. |
| `height` | no | Initial frame height, 80–2000, default 320. |

Example (`bootstrap/scripts/chart/manifest.json`, abridged):

```json
{
	"title": "Chart",
	"description": "Render bar, line, pie, … charts from data, with an optional title.",
	"type": "UI",
	"metadata": { "version": "1.0.0", "category": "data", "entry": "dist/index.mjs", "instructions": "instructions.md" },
	"inputSchema": { "type": "object", "required": ["type", "xKey", "series", "data"], "properties": { "…": {} } },
	"fence": "chart",
	"height": 320
}
```

`pluginScripts(type)` (`plugin_script_list.ts`) lists the scripts of enabled plugins. The first plugin to claim a name wins, and scripts that fail to read are skipped with a console warning.

## UI scripts

### Render contract

`renderPluginScript(name, input, theme)` (`plugin_script_render.ts`):

- runs `process.execPath <entry>` with `ELECTRON_RUN_AS_NODE=1`, cwd set to the script folder
- writes `{"input": …, "theme": "light" | "dark"}` to **stdin**
- expects a complete HTML document on **stdout** and exit code 0
- on a non-zero exit, rejects with stderr (or `exited with code N`). Scripts validate their input and write a clear message to stderr; the agent sees it and can fix the input.
- 10 s timeout, 2 MB output cap
- results are cached in memory by `(directory, name, input, theme)`. Failures are not cached.

Minimal entry:

```js
import fs from 'node:fs';
const { input, theme } = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
if (!input?.text) { process.stderr.write('text is required'); process.exit(1); }
process.stdout.write(`<!doctype html><html><body>${input.text}</body></html>`);
```

### Display

`PluginScriptFrame` (`src/renderer/src/components/plugin-script/Frame.tsx`):

- calls `window.scripts.render(name, input, theme)` and re-renders when the app theme changes
- `pluginScriptDocument()` (`document.ts`) adds, right after `<head>` (or at the top if there is no head):
  - a CSP: `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: https://tile.openstreetmap.org; font-src data:`
  - `:root { color-scheme; --<token>: <value>; … }` with the app's theme colors as CSS variables (`--background`, `--foreground`, `--ring`, …)
- shows the result in `<iframe sandbox="allow-scripts" srcdoc>`. There is no same-origin access and no network apart from OpenStreetMap tiles. All JS and CSS must be inlined.
- resizes the frame when the page posts `{ type: 'kucedr:script-height', height }` to its parent (clamped to 80–2000)

### Agent use

The agent reaches UI scripts through the `application` tool (`src/main/agent/tools/application/`). The system prompt doesn't list them.

- action `script_list` returns each enabled script's name, title and description
- action `script_load { name }` returns `instructions.md`
- action `script_run { name, input }` renders once (light theme) to validate, then returns `{ ok, shown, script: PluginScriptRef }`

A bot gets the same three actions as tools of their own, `script_list`, `script_load` and `script_run`.

The chat shows a `script_run` result as a `PluginScriptCard`, which renders the frame from the tool call's `name` and `input`.

### In markdown and documents

A fenced block whose language is a script's `fence` renders that script (`src/renderer/src/pages/workspace/CodeBlock.tsx`):

````markdown
```chart
{"script": {"name": "chart", "version": "1.0.0", "plugin": "bootstrap", "pluginVersion": "1.4.0"}, "input": { … }}
```
````

`script` is a `PluginScriptRef` (`src/shared/plugin_script_ref.ts`): which script and plugin version produced the block, kept so stored content can be migrated when scripts change.

## STORAGE scripts

`forkSync(operation)` (`src/main/storage/fork.ts`) takes the **first** `STORAGE` script (`pluginScripts('STORAGE')[0]`) and runs it with `utilityProcess.fork`. Contract:

- parent → child, one message: `{ operation: 'backup' | 'restore', provider, roots: [{ path, prefix }], protectedRoot, held? }`
- child → parent, one message on `process.parentPort`: `{ result }` or `{ error: string }`
- the parent kills the child after the reply; an exit with no reply rejects

`protectedRoot` is the Kucedr data folder. The script must never read or write its settings, providers, or storage subfolders. On a restore, `held` is `{ path, folders }`: the script creates `held.path` and writes the files that belong in `folders` (plugins, connector servers and skills) of the data folder there, and Kucedr asks the user before it uses them. For a script that does not create `held.path`, Kucedr swaps changed folders back after the restore. Bundled implementation: `bootstrap/scripts/backup-s3`.

## Bundled scripts

`bootstrap/scripts`: `chart` (Recharts, `UI`), `backup-s3` (`STORAGE`), `vector-db` (`VECTOR`), and four logging hooks (see [../PLUGIN_SCRIPT_HOOKS.md](../PLUGIN_SCRIPT_HOOKS.md)).
